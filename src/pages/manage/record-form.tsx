import React, { useState } from 'react';
import type { CSSProperties } from 'react';
import cx from 'classnames';
import {
  Field,
  Input,
  InputNumber,
  Modal,
  Select,
  SmoothHeight,
  Switch
} from '$components/ui';
import type { ProviderCapabilities } from '$dns/capabilities';
import {
  emptyRecordData,
  normalizeRecordName,
  recordDataFromForm,
  recordDataToForm,
  recordFieldsForType,
  relativeRecordName
} from '$dns/record-data';
import type { CreateRecordInput, DNSRecord, RecordType } from '$dns/types';
import { validateRecordInput } from '$dns/validation';
import { GlobalMessage } from '$utils/message';
import styles from './record-form.module.scss';

interface FormValues {
  host: string;
  recordType: RecordType;
  line: string;
  ttl: number | '';
  autoTTL: boolean;
  proxied: boolean;
  [key: string]: string | number | boolean | undefined;
}

interface Props {
  visible: boolean;
  title: string;
  loading: boolean;
  zoneName: string;
  capabilities: ProviderCapabilities;
  initialRecord?: DNSRecord;
  initialHost?: string;
  defaultTTL?: number;
  onCancel: () => void;
  onSubmit: (input: CreateRecordInput) => Promise<void>;
}

const LONG_FIELD_KEYS = new Set([
  'value',
  'target',
  'exchange',
  'params',
  'digest',
  'certificate',
  'fingerprint'
]);

const RecordFormModal: React.FC<Props> = ({
  visible,
  title,
  loading,
  zoneName,
  capabilities,
  initialRecord,
  initialHost,
  defaultTTL,
  onCancel,
  onSubmit
}) => {
  const ttlRange = capabilities.ttlRange;
  const ttlMin = ttlRange?.min ?? 1;
  const ttlMax = ttlRange?.max ?? 604800;
  const allowAutoTTL = Boolean(ttlRange?.allowAuto);
  const proxiableTypes = capabilities.proxiableTypes ?? [];
  const suggestedTTL =
    defaultTTL !== undefined && defaultTTL >= ttlMin && defaultTTL <= ttlMax
      ? defaultTTL
      : ttlMin;

  const buildInitialValues = (): FormValues => {
    if (initialRecord) {
      const isAuto = allowAutoTTL && initialRecord.ttl === 0;
      return {
        host: relativeRecordName(initialRecord.name, zoneName),
        recordType: initialRecord.type,
        line: initialRecord.line || '默认',
        ttl: initialRecord.ttl,
        autoTTL: isAuto,
        proxied: initialRecord.proxied ?? false,
        ...recordDataToForm(initialRecord.data)
      };
    }
    return {
      host: initialHost || '@',
      recordType: 'A',
      line: '默认',
      ttl: suggestedTTL,
      autoTTL: false,
      proxied: false,
      ...recordDataToForm(emptyRecordData('A'))
    };
  };

  const [values, setValues] = useState<FormValues>(buildInitialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const recordType = values.recordType ?? 'A';
  const autoTTL = Boolean(values.autoTTL);
  const fields = recordFieldsForType(recordType);
  const showProxy = capabilities.canToggleProxied && proxiableTypes.includes(recordType);
  const showOptions =
    capabilities.supportsRecordLine || allowAutoTTL || showProxy;

  const hostText = String(values.host ?? '').trim();
  const hostPreview = hostText
    ? `最终解析记录：${normalizeRecordName(hostText, zoneName)}`
    : undefined;

  const setField = (
    key: string,
    value: string | number | boolean | undefined
  ) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleTypeChange = (nextType: string) => {
    const type = nextType as RecordType;
    setValues((prev) => ({
      ...prev,
      recordType: type,
      ...recordDataToForm(emptyRecordData(type))
    }));
    setErrors({});
  };

  const handleAutoTTLChange = (checked: boolean) => {
    setValues((prev) => ({
      ...prev,
      autoTTL: checked,
      ttl: checked ? 0 : suggestedTTL
    }));
    setErrors((prev) => {
      if (!prev.ttl) return prev;
      const next = { ...prev };
      delete next.ttl;
      return next;
    });
  };

  const handleSubmit = async () => {
    if (loading) return;

    const nextErrors: Record<string, string> = {};
    const host = String(values.host ?? '').trim();
    if (!host) nextErrors.host = '请输入主机记录';

    if (capabilities.supportsRecordLine) {
      if (!String(values.line ?? '').trim()) nextErrors.line = '请输入线路';
    }

    for (const field of fields) {
      const raw = values[field.key];
      const text = raw === undefined || raw === null ? '' : String(raw).trim();
      if (field.required && text === '') {
        nextErrors[field.key] = `请输入${field.label}`;
      } else if (field.isNumber && text !== '' && !Number.isFinite(Number(text))) {
        nextErrors[field.key] = `${field.label}必须是数字`;
      }
    }

    if (!autoTTL) {
      const ttl = Number(values.ttl);
      if (!Number.isFinite(ttl) || ttl < ttlMin || ttl > ttlMax) {
        nextErrors.ttl = `TTL 需在 ${ttlMin} - ${ttlMax} 之间`;
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const input: CreateRecordInput = {
      name: normalizeRecordName(host, zoneName),
      type: recordType,
      ttl: autoTTL ? 0 : Number(values.ttl),
      data: recordDataFromForm(recordType, values),
      ...(capabilities.supportsRecordLine
        ? { line: String(values.line || '默认').trim() || '默认' }
        : {}),
      ...(showProxy ? { proxied: Boolean(values.proxied) } : {})
    };
    const checked = validateRecordInput(input, capabilities, 'panel');
    if (!checked.ok) {
      GlobalMessage.error(checked.error.message);
      return;
    }
    await onSubmit(input);
  };

  return (
    <Modal
      title={title}
      visible={visible}
      onOk={handleSubmit}
      confirmLoading={loading}
      onCancel={onCancel}
      maskClosable={false}
      width={560}
      className={styles.formModal}
      bodyClassName={styles.formBody}
    >
      <SmoothHeight>
        <section className={styles.section}>
          <div className={styles.sectionTitle}>基本设置</div>
          <div className={styles.twoCol}>
            <Field
              label='主机记录'
              required
              layout='vertical'
              error={errors.host}
              help={hostPreview}
              className={styles.gridField}
            >
              <Input
                placeholder='如 www、@ 或 a.b'
                value={String(values.host ?? '')}
                suffix={<span className={styles.zoneSuffix}>.{zoneName}</span>}
                disabled={loading}
                invalid={Boolean(errors.host)}
                onValueChange={(value) => setField('host', value)}
              />
            </Field>
            <Field
              label='记录类型'
              required
              layout='vertical'
              error={errors.recordType}
              className={styles.gridField}
            >
              <Select
                value={recordType}
                disabled={loading}
                options={capabilities.supportedRecordTypes.map((type) => ({
                  label: type,
                  value: type
                }))}
                onChange={handleTypeChange}
              />
            </Field>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>记录内容</div>
          <div
            className={cx(
              styles.fieldGrid,
              fields.length > 1 && styles.fieldGridMulti
            )}
          >
            {fields.map((field, index) => {
              const isLastOdd =
                fields.length > 1 &&
                index === fields.length - 1 &&
                fields.length % 2 === 1 &&
                LONG_FIELD_KEYS.has(field.key);
              return (
                <div
                  key={field.key}
                  className={cx(styles.fieldItem, isLastOdd && styles.fieldWide)}
                  style={
                    { '--np-enter-index': Math.min(index, 6) } as CSSProperties
                  }
                >
                  <Field
                    label={field.label}
                    required={field.required}
                    layout='vertical'
                    error={errors[field.key]}
                    className={styles.gridField}
                  >
                    {field.isNumber ? (
                      <InputNumber
                        value={
                          typeof values[field.key] === 'number'
                            ? (values[field.key] as number)
                            : null
                        }
                        disabled={loading}
                        invalid={Boolean(errors[field.key])}
                        onValueChange={(value) =>
                          setField(field.key, value === null ? '' : value)
                        }
                      />
                    ) : (
                      <Input
                        placeholder={field.placeholder || ''}
                        value={String(values[field.key] ?? '')}
                        disabled={loading}
                        invalid={Boolean(errors[field.key])}
                        onValueChange={(value) => setField(field.key, value)}
                      />
                    )}
                  </Field>
                </div>
              );
            })}
          </div>
        </section>

        {showOptions && (
          <section className={styles.section}>
            <div className={styles.sectionTitle}>解析选项</div>
            <div className={styles.options}>
              {capabilities.supportsRecordLine && (
                <Field
                  label='线路'
                  required
                  layout='vertical'
                  error={errors.line}
                  className={cx(styles.gridField, autoTTL && styles.fieldWide)}
                >
                  <Select
                    value={String(values.line ?? '默认')}
                    disabled={loading}
                    allowCreate
                    options={(capabilities.recordLines ?? ['默认']).map((line) => ({
                      label: line,
                      value: line
                    }))}
                    onChange={(value) => setField('line', value)}
                  />
                </Field>
              )}
              {!autoTTL && (
                <Field
                  label='TTL'
                  required
                  layout='vertical'
                  error={errors.ttl}
                  help={`取值范围 ${ttlMin} - ${ttlMax} 秒`}
                  className={cx(
                    styles.gridField,
                    !capabilities.supportsRecordLine && styles.fieldWide
                  )}
                >
                  <InputNumber
                    value={
                      typeof values.ttl === 'number' ? values.ttl : null
                    }
                    min={ttlMin}
                    max={ttlMax}
                    suffix='秒'
                    disabled={loading}
                    invalid={Boolean(errors.ttl)}
                    onValueChange={(value) => setField('ttl', value ?? '')}
                  />
                </Field>
              )}
              {allowAutoTTL && (
                <div className={styles.switchRow}>
                  <div className={styles.switchText}>
                    <div className={styles.switchLabel}>自动 TTL</div>
                    <div className={styles.switchDesc}>
                      由供应商自动选择最优缓存时间
                    </div>
                  </div>
                  <Switch
                    checked={autoTTL}
                    disabled={loading}
                    onChange={handleAutoTTLChange}
                  />
                </div>
              )}
              {showProxy && (
                <div className={styles.switchRow}>
                  <div className={styles.switchText}>
                    <div className={styles.switchLabel}>CDN 代理</div>
                    <div className={styles.switchDesc}>
                      开启后流量经由 CDN 加速并隐藏源站
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(values.proxied)}
                    disabled={loading}
                    onChange={(checked) => setField('proxied', checked)}
                  />
                </div>
              )}
            </div>
          </section>
        )}
      </SmoothHeight>
    </Modal>
  );
};

export default RecordFormModal;
