import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidV4 } from 'uuid';
import {
  ArrowLeftIcon,
  Button,
  CheckIcon,
  Field,
  Input,
  LockIcon,
  TagIcon,
  UserIcon
} from '$components/ui';
import Footer from '$components/footer';
import {
  addAccount,
  getCurrentAccountList,
  type Account
} from '$dns/account';
import { listProviderDescriptors } from '$dns/registry';
import type { CredentialValues, ProviderDescriptor } from '$dns/provider';
import { createMessageLoading } from '$utils/message';
import { delay, getRandomStr } from '$utils/util';
import styles from './index.module.scss';

const descriptors = listProviderDescriptors();

interface UserFormData {
  userMark: string;
  [key: string]: string;
}

interface CredentialFormProps {
  descriptor: ProviderDescriptor;
  submitting: boolean;
  hasExisting: boolean;
  onSubmit: (values: UserFormData) => Promise<void>;
}

/** 按供应商 key 挂载，切换供应商时整个表单重建，彻底避免旧字段值/校验状态残留 */
const CredentialForm: React.FC<CredentialFormProps> = ({
  descriptor,
  submitting,
  hasExisting,
  onSubmit
}) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setField = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, string> = {};
    for (const field of descriptor.credentialFields) {
      const value = String(values[field.key] ?? '').trim();
      if (field.required && !value) {
        nextErrors[field.key] = `请输入${field.label}`;
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstKey = Object.keys(nextErrors)[0];
      const target = event.currentTarget.querySelector<HTMLInputElement>(
        `[name="${firstKey}"]`
      );
      target?.focus();
      return;
    }

    await onSubmit({
      ...values,
      userMark: String(values.userMark ?? '')
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.sectionTitle}>账户信息</div>
      <div className={styles.userMarkItem}>
        <Input
          name='userMark'
          size='large'
          prefix={<TagIcon />}
          allowClear
          disabled={submitting}
          placeholder='账户备注（可留空，自动随机生成）'
          value={values.userMark ?? ''}
          onValueChange={(value) => setField('userMark', value)}
        />
      </div>

      <div className={styles.sectionTitle}>{descriptor.name} 凭证</div>
      {descriptor.credentialFields.map((field) => {
        const isPassword = field.inputType === 'password';
        return (
          <Field
            key={field.key}
            label={field.label}
            required={field.required}
            error={errors[field.key]}
            help={field.help}
          >
            <Input
              name={field.key}
              type={isPassword ? 'password' : 'text'}
              size='large'
              prefix={isPassword ? <LockIcon /> : <UserIcon />}
              allowClear
              disabled={submitting}
              invalid={Boolean(errors[field.key])}
              autoComplete={isPassword ? 'new-password' : 'off'}
              placeholder={field.placeholder || field.label}
              value={values[field.key] ?? ''}
              onValueChange={(value) => setField(field.key, value)}
            />
          </Field>
        );
      })}

      <div className={styles.submitItem}>
        <Button
          variant='primary'
          htmlType='submit'
          size='large'
          block
          loading={submitting}
          className={styles.formSubmit}
        >
          {submitting
            ? '正在验证凭证...'
            : hasExisting
              ? '添加并切换账户'
              : '添加并登录'}
        </Button>
      </div>
    </form>
  );
};

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [providerId, setProviderId] = useState<string>(descriptors[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [hasAccount, setHasAccount] = useState(false);
  const [accountsReady, setAccountsReady] = useState(false);

  const descriptor =
    descriptors.find((item) => item.id === providerId) ?? descriptors[0];

  useEffect(() => {
    let living = true;
    (async () => {
      const accounts = await getCurrentAccountList();
      if (living) {
        setHasAccount(accounts.length > 0);
        setAccountsReady(true);
      }
    })();
    return () => {
      living = false;
    };
  }, []);

  const onFinish = async (values: UserFormData) => {
    if (!descriptor || submitting) return;

    const credentials: CredentialValues = {};
    for (const field of descriptor.credentialFields) {
      const value = String(values[field.key] ?? '').trim();
      if (field.required && !value) return;
      credentials[field.key] = value;
    }

    setSubmitting(true);
    const msl = createMessageLoading(300);
    msl.loading('检测中');

    const newAccount: Account = {
      localId: uuidV4(),
      providerId: descriptor.id,
      label: String(values.userMark ?? '').trim() || getRandomStr(5),
      credentials,
      createdAt: new Date().toISOString()
    };

    try {
      // 先用待验证账户发起只读请求，验证通过前不改动当前登录态
      const provider = descriptor.create(credentials);
      const res = await provider.listZones();
      if (!res.ok) {
        msl.error(
          res.error.kind === 'auth'
            ? `凭证验证失败：${res.error.message}`
            : `连接失败：${res.error.message}`
        );
        return;
      }

      const isAdded = await addAccount(newAccount);
      if (!isAdded) {
        msl.error('保存账户失败，请检查浏览器存储权限');
        return;
      }
      setHasAccount(true);
      msl.success(hasAccount ? '账户已添加并切换' : '配置成功！');
      await delay(500);
      msl.hide();
      navigate('/', { replace: true });
    } catch (error) {
      msl.error(`验证异常：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.main}>
      <div className={styles.content}>
        <div className={styles.titleLine}>
          <img
            className={styles.icon}
            src={`${import.meta.env.BASE_URL}logo.webp`}
            alt='DNS Panel'
          />
          <div className={styles.title}>DNS Panel</div>
        </div>
        <div className={styles.titleHint}>统一管理你的多供应商域名解析</div>

        {hasAccount && accountsReady && (
          <Button
            variant='text'
            size='small'
            icon={<ArrowLeftIcon />}
            className={styles.backLink}
            onClick={() => navigate('/', { replace: true })}
          >
            已有账户，返回首页
          </Button>
        )}

        <div className={styles.card}>
          <div className={styles.sectionTitle}>选择供应商</div>
          <div
            className={styles.providerGrid}
            role='radiogroup'
            aria-label='选择 DNS 供应商'
          >
            {descriptors.map((item) => {
              const active = item.id === providerId;
              return (
                <button
                  type='button'
                  key={item.id}
                  role='radio'
                  aria-checked={active}
                  disabled={submitting}
                  className={`${styles.providerCard} ${active ? styles.providerCardActive : ''}`}
                  onClick={() => setProviderId(item.id)}
                >
                  <div className={styles.providerCardTop}>
                    <span className={styles.providerName}>{item.name}</span>
                    {active && <CheckIcon className={styles.providerCheck} />}
                  </div>
                  <div className={styles.providerDesc}>{item.description}</div>
                </button>
              );
            })}
          </div>

          {descriptor && (
            <CredentialForm
              key={descriptor.id}
              descriptor={descriptor}
              submitting={submitting}
              hasExisting={hasAccount}
              onSubmit={onFinish}
            />
          )}
        </div>

        <div className={styles.securityNote}>
          凭证仅在浏览器本地用于签名与存储，转发服务不保存密钥
        </div>
      </div>
      <Footer middle />
    </div>
  );
};

export default LoginPage;
