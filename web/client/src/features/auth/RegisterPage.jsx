import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, Link } from 'react-router-dom';
import { registerRequestSchema, otpVerifySchema } from '@beelapay/api-contracts/schemas';
import { TextField } from '../../components/TextField.jsx';
import { Button } from '../../components/Button.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { useAuth } from './AuthContext.jsx';

function StepIndicator({ step }) {
  return (
    <div className="mb-5 flex items-center gap-2" aria-hidden="true">
      {[1, 2].map((n) => (
        <React.Fragment key={n}>
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-pill text-xs font-semibold ${
              n <= step ? 'bg-brand-700 text-white' : 'bg-surface-100 text-ink-400'
            }`}
          >
            {n}
          </span>
          {n === 1 && <span className={`h-0.5 flex-1 rounded-pill ${step > 1 ? 'bg-brand-700' : 'bg-surface-100'}`} />}
        </React.Fragment>
      ))}
    </div>
  );
}

const otpOnlySchema = otpVerifySchema.pick({ code: true });

/**
 * Two-step registration: create the account (brief items 1-2), then verify
 * the phone number via a 6-digit OTP (brief item 3) before a session is
 * issued. Reuses the exact Zod schemas the backend validates with
 * (@beelapay/api-contracts), so client-side and server-side validation can
 * never silently drift.
 */
export function RegisterPage() {
  const { register: registerUser, verifyRegistrationOtp } = useAuth();
  const navigate = useNavigate();
  const [stage, setStage] = useState('form'); // 'form' | 'otp'
  const [phone, setPhone] = useState('');
  const [devCode, setDevCode] = useState(null);

  const registerForm = useForm({ resolver: zodResolver(registerRequestSchema) });
  const otpForm = useForm({ resolver: zodResolver(otpOnlySchema) });

  const onRegister = async (values) => {
    try {
      const result = await registerUser(values);
      setPhone(values.phone);
      setDevCode(result.devCode || null); // sandbox-only — never present outside dev/test
      setStage('otp');
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Registration failed';
      registerForm.setError('root', { message });
    }
  };

  const onVerify = async ({ code }) => {
    try {
      await verifyRegistrationOtp({ phone, code });
      navigate('/', { replace: true });
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Verification failed';
      otpForm.setError('root', { message });
    }
  };

  return (
    <AuthLayout
      title={stage === 'form' ? 'Create your BeelaPay account' : 'Verify your phone'}
      footer={
        stage === 'form' ? (
          <p className="text-center text-sm text-ink-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-brand-700 hover:text-brand-500">
              Sign in
            </Link>
          </p>
        ) : null
      }
    >
      <StepIndicator step={stage === 'form' ? 1 : 2} />
      {stage === 'form' ? (
        <>
          <p className="-mt-2 mb-4 text-sm text-ink-500">Multi-currency family finance, built for South Sudan.</p>
          <form className="flex flex-col gap-4" onSubmit={registerForm.handleSubmit(onRegister)} noValidate>
            <TextField
              label="Legal name"
              name="legalName"
              register={registerForm.register}
              error={registerForm.formState.errors.legalName}
            />
            <TextField
              label="Phone number"
              name="phone"
              register={registerForm.register}
              error={registerForm.formState.errors.phone}
              type="tel"
              placeholder="+211900000000"
            />
            <TextField
              label="Residence country (ISO code)"
              name="residenceCountry"
              register={registerForm.register}
              error={registerForm.formState.errors.residenceCountry}
              placeholder="SS"
            />
            <TextField
              label="Email (optional)"
              name="email"
              register={registerForm.register}
              error={registerForm.formState.errors.email}
              type="email"
            />
            <TextField
              label="Password"
              name="password"
              register={registerForm.register}
              error={registerForm.formState.errors.password}
              type="password"
            />
            {registerForm.formState.errors.root && (
              <p className="text-sm text-danger">{registerForm.formState.errors.root.message}</p>
            )}
            <Button type="submit" loading={registerForm.formState.isSubmitting} fullWidth>
              Create account
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="-mt-2 mb-4 text-sm text-ink-500">
            We sent a 6-digit code to <span className="font-medium text-ink-700">{phone}</span>.
          </p>
          {devCode && (
            <p className="mb-4 rounded-md bg-mint-100 px-3 py-2 text-xs text-mint-ink">
              Sandbox mode — your code is <span className="font-mono font-semibold">{devCode}</span>.
              BeelaPay does not send real SMS yet.
            </p>
          )}
          <form className="flex flex-col gap-4" onSubmit={otpForm.handleSubmit(onVerify)} noValidate>
            <TextField
              label="Verification code"
              name="code"
              register={otpForm.register}
              error={otpForm.formState.errors.code}
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
            />
            {otpForm.formState.errors.root && (
              <p className="text-sm text-danger">{otpForm.formState.errors.root.message}</p>
            )}
            <Button type="submit" loading={otpForm.formState.isSubmitting} fullWidth>
              Verify and continue
            </Button>
            <Button type="button" variant="secondary" fullWidth onClick={() => setStage('form')}>
              Use a different phone number
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

export default RegisterPage;
