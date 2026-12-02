import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { TrendingUp, ShieldAlert, CheckCircle2, Eye, EyeOff, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { loginFormSchema, LoginFormData } from '../../schemas/auth.schema';
import { getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export const LoginPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { login, sessionExpired } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setServerError(null);
    try {
      await login(data.email, data.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err, 'Authentication failed. Please verify your credentials.'));
    }
  };

  const handleQuickLogin = (demoEmail: string) => {
    setServerError(null);
    setValue('email', demoEmail, { shouldValidate: true });
    setValue('password', 'SalesFlow2026!', { shouldValidate: true });
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="inline-flex w-12 h-12 rounded-xl bg-indigo-600 items-center justify-center text-white shadow-lg shadow-indigo-500/30 mb-4">
          <TrendingUp className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">SalesFlow</h1>
        <p className="mt-1 text-sm text-slate-400">Sales & Customer Management Platform</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-slate-900/90 backdrop-blur-md py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800">
          {sessionExpired && !serverError && (
            <div
              role="status"
              className="mb-4 rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-300 flex items-center gap-2"
            >
              <Clock className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>Your session expired. Please sign in again to continue.</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <Input
              label="Email Address"
              labelClassName="text-slate-300"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              required
              {...register('email')}
              error={errors.email?.message}
              className="bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
            />

            <Input
              label="Password"
              labelClassName="text-slate-300"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              {...register('password')}
              error={errors.password?.message}
              className="bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-slate-400 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded p-0.5 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Button type="submit" isLoading={isSubmitting} className="w-full mt-2">
              Sign In to SalesFlow
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-400">
            New to SalesFlow?{' '}
            <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300">
              Create a free workspace
            </Link>
          </p>

          {/* Quick Demo Role Selectors */}
          <div className="mt-6 pt-6 border-t border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3 text-center">
              One-Click Role Demonstration Accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('superadmin@salesflow.com')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 hover:border-indigo-500 text-left transition-colors cursor-pointer hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <p className="text-[11px] font-semibold text-slate-200">Super Admin</p>
                <p className="text-[9px] text-slate-400 truncate">superadmin@salesflow.com</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@apexsolutions.com')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 hover:border-indigo-500 text-left transition-colors cursor-pointer hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <p className="text-[11px] font-semibold text-slate-200">Company Admin</p>
                <p className="text-[9px] text-slate-400 truncate">admin@apexsolutions.com</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('manager@apexsolutions.com')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 hover:border-indigo-500 text-left transition-colors cursor-pointer hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <p className="text-[11px] font-semibold text-slate-200">Sales Manager</p>
                <p className="text-[9px] text-slate-400 truncate">manager@apexsolutions.com</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('alex.reed@apexsolutions.com')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 hover:border-indigo-500 text-left transition-colors cursor-pointer hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <p className="text-[11px] font-semibold text-slate-200">Sales Executive</p>
                <p className="text-[9px] text-slate-400 truncate">alex.reed@apexsolutions.com</p>
              </button>
            </div>
            <div className="mt-3 text-center">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Default password: SalesFlow2026!
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
