import { describe, expect, it } from 'vitest';
import {
  emptyRecordData,
  normalizeRecordName,
  recordDataFromForm,
  recordDataFromText,
  recordDataToForm,
  recordDataToText,
  recordFieldsForType,
  relativeRecordName
} from '../record-data';
import type { RecordType } from '../types';

describe('record-data 领域工具', () => {
  it('各类记录值文本序列化与反序列化可逆', () => {
    const cases: [RecordType, string][] = [
      ['A', '1.2.3.4'],
      ['TXT', 'v=spf1 ~all'],
      ['MX', '10 mail.example.com'],
      ['CAA', '0 issue "letsencrypt.org"'],
      ['SRV', '10 20 5060 sip.example.com'],
      ['HTTPS', '1 example.com alpn="h2"']
    ];
    for (const [type, text] of cases) {
      expect(recordDataToText(recordDataFromText(type, text))).toBe(text);
    }
  });

  it('表单字段与结构化 RecordData 双向转换', () => {
    for (const type of ['A', 'MX', 'CAA', 'SRV', 'HTTPS'] as RecordType[]) {
      const data = emptyRecordData(type);
      if (data.kind === 'single') data.value = '1.2.3.4';
      if (data.kind === 'mail') data.exchange = 'mx.example.com';
      if (data.kind === 'caa') data.value = 'ca.example.com';
      if (data.kind === 'srv') data.target = 'srv.example.com';
      if (data.kind === 'svc') data.target = 'svc.example.com';
      const form = recordDataToForm(data);
      for (const field of recordFieldsForType(type)) {
        expect(form[field.key]).toBeDefined();
      }
      expect(recordDataFromForm(type, form)).toEqual(data);
    }
  });

  it('主机名在 FQDN 与相对名之间正确转换', () => {
    expect(normalizeRecordName('@', 'example.com')).toBe('example.com');
    expect(normalizeRecordName('www', 'example.com')).toBe('www.example.com');
    expect(normalizeRecordName('a.b.example.com.', 'example.com')).toBe(
      'a.b.example.com'
    );
    expect(relativeRecordName('example.com', 'example.com')).toBe('@');
    expect(relativeRecordName('www.example.com', 'example.com')).toBe('www');
    expect(relativeRecordName('a.b.example.com', 'example.com')).toBe('a.b');
  });
});
