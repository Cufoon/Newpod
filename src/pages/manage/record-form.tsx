import React, { useEffect, useState } from 'react';
import { Form, Input, InputNumber, Modal, Select, Switch } from '@arco-design/web-react';
import type { ProviderCapabilities } from '$dns/capabilities';
import {
  emptyRecordData,
  recordDataFromForm,
  recordDataToForm,
  recordFieldsForType
} from '$dns/record-data';
import { normalizeRecordName, relativeRecordName } from '$dns/record-data';
import type {
  CreateRecordInput,
  DNSRecord,
  RecordData,
  RecordType
} from '$dns/types';

interface FormValues {
  host: string;
  recordType: RecordType;
  line?: string;
  ttl: number;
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

const PROXIABLE_TYPES = new Set<RecordType>(['A', 'AAAA', 'CNAME']);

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
  const [recordType, setRecordType] = useState<RecordType>(
    initialRecord?.type ?? 'A'
  );

  useEffect(() => {
    if (!visible) return;
    if (initialRecord) {
      const dataFields = recordDataToForm(initialRecord.data);
      form.setFieldsValue({
        host: relativeRecordName(initialRecord.name, zoneName),
        recordType: initialRecord.type,
        line: initialRecord.line || '默认',
        ttl: initialRecord.ttl,
        proxied: initialRecord.proxied ?? false,
        ...dataFields
      } as FormValues);
    } else {
      form.setFieldsValue({
        host: initialHost || '@',
        recordType: 'A',
        line: '默认',
        ttl: defaultTTL ?? 600,
        proxied: false,
        ...recordDataToForm({ kind: 'single', value: '' })
      } as FormValues);
    }
  }, [visible, initialRecord, initialHost, defaultTTL, zoneName, form]);

  const fields = recordFieldsForType(recordType);
  const ttlRange = capabilities.ttlRange;

  const handleSubmit = async () => {
    const values = await form.validate();
    const data: RecordData = recordDataFromForm(values.recordType, values);
    const host = String(values.host || '@').trim();
    await onSubmit({
      name: normalizeRecordName(host, zoneName),
      type: values.recordType,
      ttl: Number(values.ttl),
      data,
      ...(capabilities.supportsRecordLine ? { line: values.line || '默认' } : {}),
      ...(capabilities.canToggleProxied && PROXIABLE_TYPES.has(values.recordType)
        ? { proxied: Boolean(values.proxied) }
        : {})
    });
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
            setRecordType(type);
            form.setFieldsValue(recordDataToForm(emptyRecordData(type)));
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
            <Select options={['默认']} />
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
        <Form.Item label='TTL' field='ttl' rules={[{ required: true }]}>
          <InputNumber
            precision={0}
            hideControl
            min={ttlRange?.min}
            max={ttlRange?.max}
          />
        </Form.Item>
        {capabilities.canToggleProxied && PROXIABLE_TYPES.has(recordType) && (
          <Form.Item label='CDN 代理' field='proxied' triggerPropName='checked'>
            <Switch />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

export default RecordFormModal;
