import type { DNSError } from '$dns/result';
import { GlobalMessage } from './message';

/** 按错误语义向用户展示提示；鉴权失效时引导重新配置账户 */
export const reportProviderError = (error: DNSError, action: string): void => {
  switch (error.kind) {
    case 'auth':
      GlobalMessage.error(
        `${action}失败：凭证无效或权限不足（${error.message}），请到「账户设置」重新配置`
      );
      return;
    case 'rate_limit':
      GlobalMessage.error(
        `${action}失败：触发供应商频率限制，请稍后重试（${error.message}）`
      );
      return;
    case 'network':
      GlobalMessage.error(`${action}失败：网络异常（${error.message}）`);
      return;
    default:
      GlobalMessage.error(`${action}失败: ${error.message}`);
  }
};
