'use client';

import { useState } from 'react';
import { Logo } from '@/components/layout/Logo';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n/context';

type Result = Promise<{ error: unknown }>;

function messageOf(err: unknown): string {
  return err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message ?? '') : '';
}

export function LoginPage({ onLogin, onRegister }: { onLogin: (email: string, password: string) => Result; onRegister: (email: string, password: string) => Result }) {
  const t = useT();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string }>({});
  const [failure, setFailure] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setFailure('');
    setSuccess('');
    const next: typeof errors = {};
    if (!email.trim()) next.email = t('auth_err_email');
    if (password.length < 8) next.password = t('auth_err_password');
    if (isRegister && password !== confirm) next.confirm = t('auth_err_confirm');
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    const { error } = await (isRegister ? onRegister : onLogin)(email.trim(), password);
    setLoading(false);
    if (!error) {
      if (isRegister) setSuccess(t('auth_registered'));
      return;
    }
    const msg = messageOf(error);
    if (msg.includes('Email not confirmed')) setFailure(t('auth_err_unconfirmed'));
    else if (msg.includes('Invalid login')) setFailure(t('auth_err_invalid'));
    else setFailure(`${isRegister ? t('auth_err_register') : t('auth_err_login')}${msg ? ` (${msg})` : ''}`);
  };

  const toggle = () => {
    setIsRegister((v) => !v);
    setErrors({});
    setFailure('');
    setSuccess('');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm">
        <Logo className="mb-10" />
        <h1 className="text-h1 text-fg">{isRegister ? t('auth_register') : t('auth_login')}</h1>
        <p className="mb-6 mt-2 text-sm text-fg-muted">{t('auth_tagline')}</p>

        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {failure && <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-fg">{failure}</p>}
          {success && <p role="status" className="rounded-md border border-success/30 bg-success-soft p-3 text-sm text-fg">{success}</p>}
          <Field label={t('auth_email')} error={errors.email} required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
          </Field>
          <Field label={t('auth_password')} hint={isRegister ? t('auth_password_hint') : undefined} error={errors.password} required>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isRegister ? 'new-password' : 'current-password'} />
          </Field>
          {isRegister && (
            <Field label={t('auth_confirm')} error={errors.confirm} required>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </Field>
          )}
          <Button type="submit" variant="primary" loading={loading} className="w-full">
            {isRegister ? t('auth_register') : t('auth_login')}
          </Button>
        </form>

        <p className="mt-6 text-sm text-fg-muted">
          {isRegister ? t('auth_have_account') : t('auth_no_account')}{' '}
          <button type="button" onClick={toggle} className="font-medium text-primary-text underline underline-offset-4">
            {isRegister ? t('auth_login') : t('auth_register')}
          </button>
        </p>
      </div>
    </main>
  );
}
