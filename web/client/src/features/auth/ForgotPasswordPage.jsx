import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, Link } from 'react-router-dom';
import {
  forgotPasswordRequestSchema,
  resetPasswordRequestSchema,
} from '@beelapay/api-contracts/schemas';
import { TextField } from '../../components/TextField.jsx';
import { Button } from '../../components/Button.jsx';
import { SuccessState } from '../../components/States.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { forgotPasswordRequest, resetPasswordRequest } from './auth.api.js';

const resetOnlySchema = resetPasswordRequestSchema.pick({ code: true, newPassword: true });

/**
 * Account recovery (brief item 8): request a password-reset OTP, then
 * submit the code with a new password. Deliberately never reveals whether a
 * phone number is registered (see authService.forgotPassword).
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [stage, setStage] = useState('request'); // 'request' | 'reset' | 'done'
  const [phone, setPhone] = useState('');
  const [devCode, setDevCode] = useState(null);

  const requestForm = useForm({ resolver: zodResolver(forgotPasswordRequestSchema) });
  const resetForm = useForm({ resolver: zodResolver(resetOnlySchema) });

  const onRequest = async ({ phone: submittedPhone }) => {
    const result = await forgotPasswordRequest(submittedPhone);
    setPhone(submittedPhone);
    setDevCode(result.devCode || null);
    setStage('reset');
  };

  const onReset = async (values) => {
    try {
      await resetPasswordRequest({ phone, ...values });
      setStage('done');
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Could not reset password';
      resetForm.setError('root', { message });
    }
  };

  const titles = { request: 'Reset your password', reset: 'Enter your new password', done: 'Password updated' };

  return (
    <AuthLayout
      title={titles[stage]}
      footer={
        stage !== 'done' ? (
          <p className="text-center text-sm text-ink-500">
            <Link to="/login" className="font-medium text-brand-700 hover:text-brand-500">
              Back to sign in
            </Link>
          </p>
        ) : null
      }
    >
      {stage === 'request' && (
        <>
          <p className="-mt-2 mb-4 text-sm text-ink-500">
            Enter the phone number on your account and we&apos;ll send a verification code.
          </p>
          <form className="flex flex-col gap-4" onSubmit={requestForm.handleSubmit(onRequest)} noValidate>
            <TextField
              label="Phone number"
              name="phone"
              register={requestForm.register}
              error={requestForm.formState.errors.phone}
              type="tel"
              placeholder="+211900000000"
            />
            <Button type="submit" loading={requestForm.formState.isSubmitting} fullWidth>
              Send code
            </Button>
          </form>
        </>
      )}

      {stage === 'reset' && (
        <>
          <p className="-mt-2 mb-4 text-sm text-ink-500">If an account exists for {phone}, a code has been sent to it.</p>
          {devCode && (
            <p className="mb-4 rounded-md bg-mint-100 px-3 py-2 text-xs text-mint-ink">
              Sandbox mode — your code is <span className="font-mono font-semibold">{devCode}</span>.
            </p>
          )}
          <form className="flex flex-col gap-4" onSubmit={resetForm.handleSubmit(onReset)} noValidate>
            <TextField
              label="Verification code"
              name="code"
              register={resetForm.register}
              error={resetForm.formState.errors.code}
              inputMode="numeric"
              maxLength={6}
            />
            <TextField
              label="New password"
              name="newPassword"
              register={resetForm.register}
              error={resetForm.formState.errors.newPassword}
              type="password"
            />
            {resetForm.formState.errors.root && (
              <p className="text-sm text-danger">{resetForm.formState.errors.root.message}</p>
            )}
            <Button type="submit" loading={resetForm.formState.isSubmitting} fullWidth>
              Reset password
            </Button>
          </form>
        </>
      )}

      {stage === 'done' && (
        <SuccessState
          title="Password updated"
          description="All of your previous sessions have been signed out for security. You can sign in with your new password now."
          primaryAction={
            <Button onClick={() => navigate('/login', { replace: true })}>Back to sign in</Button>
          }
        />
      )}
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
