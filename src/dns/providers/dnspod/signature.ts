const encoder = new TextEncoder();

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');

const sha256Hex = async (message: string): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', encoder.encode(message)));

const hmacSha256 = async (
  message: string,
  secret: ArrayBuffer
): Promise<ArrayBuffer> => {
  const key = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', key, encoder.encode(message));
};

const utcDate = (timestamp: number): string => {
  const date = new Date(timestamp * 1000);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${day}`;
};

export interface TC3SignParams {
  endpoint: string;
  service: string;
  region: string;
  action: string;
  version: string;
}

/** 腾讯云 TC3-HMAC-SHA256 签名，纯函数，凭证由调用方显式传入 */
export const getTC3Authorization = async (
  params: TC3SignParams,
  timestamp: number,
  payload: string,
  secretId: string,
  secretKey: string
): Promise<string> => {
  const date = utcDate(timestamp);
  const signedHeaders = 'content-type;host';
  const canonicalHeaders =
    `content-type:application/json; charset=utf-8\nhost:${params.endpoint}\n`;
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    await sha256Hex(payload)
  ].join('\n');

  const credentialScope = `${date}/${params.service}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    await sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = await hmacSha256(
    date,
    encoder.encode(`TC3${secretKey}`).buffer as ArrayBuffer
  );
  const kService = await hmacSha256(params.service, kDate);
  const kSigning = await hmacSha256('tc3_request', kService);
  const signature = toHex(await hmacSha256(stringToSign, kSigning));

  return `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
};
