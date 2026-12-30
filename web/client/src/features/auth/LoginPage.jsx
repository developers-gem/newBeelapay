import React, { Suspense, lazy } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { loginRequestSchema } from '@beelapay/api-contracts/schemas';
import { TextField } from '../../components/TextField.jsx';
import { Button } from '../../components/Button.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { homeFor, isStaff } from '../admin/staffRoles.js';
import { useAuth } from './AuthContext.jsx';
import { DEMO } from '../../demo/demoMode.js';

const DemoSignIn = DEMO ? lazy(() => import('../../demo/DemoSignIn.jsx')) : null;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const forStaff = Boolean(from?.startsWith('/admin'));
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginRequestSchema) });

  const onSubmit = async (values) => {
    try {
      const user = await login(values);
      // Back to the page they asked for, unless it belongs to the other side of the app.
      const goBack = from && from !== '/' && forStaff === isStaff(user);
      navigate(goBack ? from : homeFor(user), { replace: true });
    } catch (err) {
      const status = err.response?.status;
      setError('root', { message: status && status !== 401 && status !== 400 ? err.friendlyMessage : status ? 'Invalid phone number or password' : err.friendlyMessage || 'Could not sign in. Try again.' });
    }
  };

  return (
    <AuthLayout
      title={forStaff ? 'Administration' : 'Welcome back'}
      subtitle={forStaff ? 'Sign in with your staff account.' : 'Sign in to your BeelaPay account.'}
      footer={
        <div className="text-center text-sm">
          <p>
            <Link to="/forgot-password" className="font-medium text-brand-700 hover:text-brand-500">
              Forgot your password?
            </Link>
          </p>
          {!forStaff && (
            <p className="mt-2 text-ink-500">
              New to BeelaPay?{' '}
              <Link to="/register" className="font-medium text-brand-700 hover:text-brand-500">
                Create an account
              </Link>
            </p>
          )}
        </div>
      }
    >
      {DEMO && <Suspense fallback={null}><DemoSignIn asked={from} /></Suspense>}
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Phone number"
          name="phone"
          register={register}
          error={errors.phone}
          type="tel"
          placeholder="+211900000000"
        />
        <TextField
          label="Password"
          name="password"
          register={register}
          error={errors.password}
          type="password"
        />
        {errors.root && <p className="text-sm text-danger">{errors.root.message}</p>}
        <Button type="submit" loading={isSubmitting} fullWidth>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}

export default LoginPage;
