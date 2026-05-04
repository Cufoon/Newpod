import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidV4 } from 'uuid';
import { Button, Form, Input, Radio } from '@arco-design/web-react';
import { IconLock, IconTag, IconUser } from '@arco-design/web-react/icon';
import Footer from '$components/footer';
import {
  addAccount,
  getCurrentAccount,
  setCurrentAccountWithoutStore,
  getDNSProvider,
  type ProviderType,
  type Account
} from '$service/account';
import { createMessageLoading, GlobalMessage } from '$utils/message';
import { delay, getRandomStr } from '$utils/util';
import styles from './index.module.scss';

interface UserFormData {
  userMark: string;
  secretId: string;
  secretKey: string;
  apiToken: string;
  cloudflareAccountId: string;
  provider: ProviderType;
}

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [form] = Form.useForm<UserFormData>();
  const [provider, setProvider] = useState<ProviderType>('dnspod');

  const handleProviderChange = (value: ProviderType) => {
    setProvider(value);
    form.setFieldValue('provider', value);
  };

  const onFinish = async (values: UserFormData) => {
    const msl = createMessageLoading();
    msl.loading('检测中');

    let newAccount: Account;
    if (values.provider === 'cloudflare') {
      newAccount = {
        mark: values.userMark || getRandomStr(5),
        id: values.apiToken,
        key: values.apiToken,
        localId: uuidV4(),
        provider: 'cloudflare',
        accountId: values.cloudflareAccountId || undefined
      };
    } else {
      newAccount = {
        mark: values.userMark || getRandomStr(5),
        id: values.secretId,
        key: values.secretKey,
        localId: uuidV4(),
        provider: 'dnspod'
      };
    }

    setCurrentAccountWithoutStore(newAccount);
    const provider = getDNSProvider(newAccount);
    const [_, success] = await provider.getDomainList();

    if (!success) {
      if (values.provider === 'cloudflare') {
        msl.error('你的Token似乎不正确!');
      } else {
        msl.error('你的SecretId或SecretKey似乎不正确!');
      }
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
          <div className={styles.title}>Newpod</div>
        </div>
        <div className={styles.titleHint}>
          红豆生南国，春来发几枝。愿君多采撷，此物最相思。
        </div>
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
            initialValue='dnspod'
            className={styles.formItem}
          >
            <Radio.Group
              className={styles.formInput}
              onChange={(value) => handleProviderChange(value as ProviderType)}
            >
              <Radio value='dnspod'>DNSPod</Radio>
              <Radio value='cloudflare'>Cloudflare</Radio>
            </Radio.Group>
          </Form.Item>
          {provider === 'dnspod' ? (
            <>
              <Form.Item
                field='secretId'
                rules={[{ required: true, message: '请输入你的SecretId!' }]}
                className={styles.formItem}
              >
                <Input
                  prefix={<IconUser />}
                  autoComplete='username'
                  className={styles.formInput}
                  placeholder='SecretId'
                />
              </Form.Item>
              <Form.Item
                field='secretKey'
                rules={[{ required: true, message: '请输入你的SecretKey!' }]}
                className={styles.formItem}
              >
                <Input
                  prefix={<IconLock />}
                  className={styles.formInput}
                  autoComplete='password'
                  type='password'
                  placeholder='SecretKey'
                />
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item
                field='apiToken'
                rules={[{ required: true, message: '请输入你的API Token!' }]}
                className={styles.formItem}
              >
                <Input
                  prefix={<IconUser />}
                  className={styles.formInput}
                  placeholder='API Token'
                />
              </Form.Item>
              <Form.Item
                field='cloudflareAccountId'
                className={styles.formItem}
              >
                <Input
                  className={styles.formInput}
                  placeholder='Account ID (可选)'
                />
              </Form.Item>
            </>
          )}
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
