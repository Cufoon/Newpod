import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidV4 } from 'uuid';
import { Button, Form, Input, Radio, Typography } from '@arco-design/web-react';
import { IconLock, IconTag, IconUser } from '@arco-design/web-react/icon';
import Footer from '$components/footer';
import {
  addAccount,
  createProviderForAccount,
  getCurrentAccount,
  setCurrentAccountWithoutStore,
  type Account
} from '$dns/account';
import { listProviderDescriptors } from '$dns/registry';
import type { CredentialValues } from '$dns/provider';
import { createMessageLoading, GlobalMessage } from '$utils/message';
import { delay, getRandomStr } from '$utils/util';
import styles from './index.module.scss';

const descriptors = listProviderDescriptors();

interface UserFormData {
  userMark: string;
  [key: string]: string;
}

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [form] = Form.useForm<UserFormData>();
  const [providerId, setProviderId] = useState<string>(descriptors[0]?.id ?? '');

  const descriptor =
    descriptors.find((item) => item.id === providerId) ?? descriptors[0];

  const handleProviderChange = (value: string) => {
    setProviderId(value);
    form.resetFields();
  };

  const onFinish = async (values: UserFormData) => {
    if (!descriptor) return;
    const msl = createMessageLoading();
    msl.loading('检测中');

    const credentials: CredentialValues = {};
    for (const field of descriptor.credentialFields) {
      credentials[field.key] = String(values[field.key] ?? '').trim();
    }

    const newAccount: Account = {
      localId: uuidV4(),
      providerId: descriptor.id,
      label: values.userMark || getRandomStr(5),
      credentials,
      createdAt: new Date().toISOString()
    };

    setCurrentAccountWithoutStore(newAccount);
    const provider = createProviderForAccount(newAccount);
    const res = await provider.listZones();
    if (!res.ok) {
      msl.error(
        res.error.kind === 'auth'
          ? `凭证验证失败: ${res.error.message}`
          : `连接失败: ${res.error.message}`
      );
      return;
    }

    const isAdded = await addAccount(newAccount);
    if (isAdded) {
      msl.success('配置成功！');
      await delay(500);
      msl.hide();
      navigate('/');
      return;
    }
    msl.error('配置错误');
  };

  useEffect(() => {
    (async () => {
      const currentAccount = await getCurrentAccount();
      if (currentAccount) {
        GlobalMessage.info('你本地已有账户');
        navigate('/');
      }
    })();
  }, [navigate]);

  return (
    <div className={styles.main}>
      <div className={styles.content}>
        <div className={styles.titleLine}>
          <div className={styles.icon} />
          <div className={styles.title}>DNS Panel</div>
        </div>
        <div className={styles.titleHint}>统一管理你的多供应商域名解析</div>
        <Form
          form={form}
          className={styles.form}
          size='large'
          layout='vertical'
          onSubmit={onFinish}
        >
          <Form.Item field='userMark' className={styles.formItem}>
            <Input
              prefix={<IconTag />}
              className={styles.formInput}
              placeholder='账户备注(为空则随机生成)'
            />
          </Form.Item>
          <Form.Item
            field='provider'
            initialValue={providerId}
            className={styles.formItem}
          >
            <Radio.Group
              className={styles.formInput}
              onChange={(value) => handleProviderChange(String(value))}
            >
              {descriptors.map((item) => (
                <Radio key={item.id} value={item.id}>
                  {item.name}
                </Radio>
              ))}
            </Radio.Group>
          </Form.Item>
          {descriptor && (
            <div className={styles.formItem}>
              <Typography.Text type='secondary'>
                {descriptor.description}
              </Typography.Text>
            </div>
          )}
          {descriptor?.credentialFields.map((field) => (
            <Form.Item
              key={field.key}
              field={field.key}
              rules={
                field.required
                  ? [{ required: true, message: `请输入${field.label}!` }]
                  : undefined
              }
              className={styles.formItem}
              extra={field.help}
            >
              <Input
                prefix={
                  field.inputType === 'password' ? <IconLock /> : <IconUser />
                }
                autoComplete={
                  field.inputType === 'password' ? 'off' : 'username'
                }
                className={styles.formInput}
                type={field.inputType === 'password' ? 'password' : 'text'}
                placeholder={field.placeholder || field.label}
              />
            </Form.Item>
          ))}
          <Form.Item className={styles.formItem}>
            <Button
              type='primary'
              htmlType='submit'
              className={styles.formSubmit}
            >
              登录
            </Button>
          </Form.Item>
        </Form>
      </div>
      <Footer middle />
    </div>
  );
};

export default LoginPage;
