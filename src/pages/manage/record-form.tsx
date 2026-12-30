import React, { useEffect } from 'react';
import { Form, Input, InputNumber, Modal, Select, Switch } from '@arco-design/web-react';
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

interface FormValues {
  host: string;
  recordType: RecordType;
  line?: string;
  ttl: number;
  autoTTL?: boolean;
  proxied?: boolean;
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
  const [form] = Form.useForm<FormValues>();
  const recordType =
    (Form.useWatch('recordType', form) as RecordType | undefined) ?? 'A';
  const autoTTL = Boolean(Form.useWatch('autoTTL', form));

  const ttlRange = capabilities.ttlRange;
  const ttlMin = ttlRange?.min ?? 1;
  const ttlMax = ttlRange?.max ?? 604800;
  const allowAutoTTL = Boolean(ttlRange?.allowAuto);
  const proxiableTypes = capabilities.proxiableTypes ?? [];
  const suggestedTTL =
    defaultTTL !== undefined && defaultTTL >= ttlMin && defaultTTL <= ttlMax
      ? defaultTTL
      : ttlMin;

  useEffect(() => {
    if (!visible) return;
    if (initialRecord) {
      const isAuto = allowAutoTTL && initialRecord.ttl === 0;
      form.setFieldsValue({
        host: relativeRecordName(initialRecord.name, zoneName),
        recordType: initialRecord.type,
        line: initialRecord.line || '默认',
        ttl: initialRecord.ttl,
        autoTTL: isAuto,
        proxied: initialRecord.proxied ?? false,
        ...recordDataToForm(initialRecord.data)
      } as FormValues);
    } else {
      form.setFieldsValue({
        host: initialHost || '@',
        recordType: 'A',
        line: '默认',
        ttl: suggestedTTL,
        autoTTL: false,
        proxied: false,
        ...recordDataToForm(emptyRecordData('A'))
      } as FormValues);
    }
  }, [
    visible,
    initialRecord,
    initialHost,
    suggestedTTL,
    allowAutoTTL,
    zoneName,
    form
  ]);

  const fields = recordFieldsForType(recordType);

  const handleSubmit = async () => {
    const values = await form.validate();
    const host = String(values.host || '@').trim();
    const input: CreateRecordInput = {
      name: normalizeRecordName(host, zoneName),
      type: values.recordType,
      ttl: autoTTL ? 0 : Number(values.ttl),
      data: recordDataFromForm(values.recordType, values),
      ...(capabilities.supportsRecordLine ? { line: values.line || '默认' } : {}),
      ...(capabilities.canToggleProxied && proxiableTypes.includes(values.recordType)
        ? { proxied: Boolean(values.proxied) }
        : {})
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
    >
      <Form
        form={form}
        disabled={loading}
        labelCol={{ span: 4, style: { flexBasis: 90 } }}
        wrapperCol={{ span: 20, style: { flexBasis: 'calc(100% - 90px)' } }}
        onValuesChange={(changed) => {
          if (changed.recordType) {
            const type = changed.recordType as RecordType;
            form.setFieldsValue(recordDataToForm(emptyRecordData(type)));
          }
          if (changed.autoTTL !== undefined) {
            form.setFieldsValue({
              ttl: Boolean(changed.autoTTL) ? 0 : suggestedTTL
            });
          }
        }}
      >
        <Form.Item label='主机记录' field='host' rules={[{ required: true }]}>
          <Input placeholder='如 www、@ 或 a.b' />
        </Form.Item>
        <Form.Item label='记录类型' field='recordType' rules={[{ required: true }]}>
          <Select options={[...capabilities.supportedRecordTypes]} />
        </Form.Item>
        {capabilities.supportsRecordLine && (
          <Form.Item label='线路' field='line' rules={[{ required: true }]}>
            <Select
              allowCreate
              options={(capabilities.recordLines ?? ['默认']).map((line) => ({
                label: line,
                value: line
              }))}
            />
          </Form.Item>
        )}
        {fields.map((field) => (
          <Form.Item
            key={field.key}
            label={field.label}
            field={field.key}
            rules={field.required ? [{ required: true }] : undefined}
          >
            {field.isNumber ? (
              <InputNumber precision={0} hideControl />
            ) : (
              <Input placeholder={field.placeholder || ''} />
            )}
          </Form.Item>
        ))}
        {allowAutoTTL && (
          <Form.Item label='自动 TTL' field='autoTTL' triggerPropName='checked'>
            <Switch />
          </Form.Item>
        )}
        {!autoTTL && (
          <Form.Item label='TTL' field='ttl' rules={[{ required: true }]}>
            <InputNumber
              precision={0}
              hideControl
              min={ttlMin}
              max={ttlMax}
            />
          </Form.Item>
        )}
        {capabilities.canToggleProxied && proxiableTypes.includes(recordType) && (
          <Form.Item label='CDN 代理' field='proxied' triggerPropName='checked'>
            <Switch />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

export default RecordFormModal;
