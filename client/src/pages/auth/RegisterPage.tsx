import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { registerFormSchema, RegisterFormData } from '../../schemas/auth.schema';
import { getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { BrandLogo } from '../../components/ui/BrandLogo';

export const RegisterPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { registerWorkspace } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      organizationName: '',
      adminFirstName: '',
      adminLastName: '',
      adminEmail: '',
      password: '',
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setServerError(null);
    try {
      await registerWorkspace(data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err, 'Registration failed. Please check your details and try again.'));
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Onboarding Panel */}
        <div className="lg:col-span-5 text-center lg:text-left space-y-6">
          <div className="flex justify-center lg:justify-start">
            <BrandLogo size="lg" subtitle="Sales & Customer Intelligence" theme="dark" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Create Your Workspace
            </h1>
            <p className="text-sm text-slate-400">
              Start using SalesFlow CRM &amp; SalesMind AI for free
            </p>
          </div>
          <ul className="hidden lg:space-y-3 lg:block text-xs text-slate-300 pt-1">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Dedicated multi-tenant workspace with default pipeline stages</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Company Admin role with team, quota, and audit controls</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Tenant-isolated SalesMind AI copilot and RAG knowledge base</span>
            </li>
          </ul>
        </div>

        {/* Right Registration Card */}
        <div className="lg:col-span-7 w-full max-w-md mx-auto">
          <div className="bg-slate-900 py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800">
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
              label="Company / Workspace Name"
              labelClassName="text-slate-300"
              type="text"
              placeholder="Acme Robotics Inc."
              required
              {...register('organizationName')}
              error={errors.organizationName?.message}
              className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First Name"
                labelClassName="text-slate-300"
                type="text"
                autoComplete="given-name"
                placeholder="Priya"
                required
                {...register('adminFirstName')}
                error={errors.adminFirstName?.message}
                className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
              />
              <Input
                label="Last Name"
                labelClassName="text-slate-300"
                type="text"
                autoComplete="family-name"
                placeholder="Sharma"
                required
                {...register('adminLastName')}
                error={errors.adminLastName?.message}
                className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>

            <Input
              label="Work Email"
              labelClassName="text-slate-300"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              required
              {...register('adminEmail')}
              error={errors.adminEmail?.message}
              className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
            />

            <Input
              label="Password"
              labelClassName="text-slate-300"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              required
              {...register('password')}
              error={errors.password?.message}
              className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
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
              Create Free Workspace
            </Button>
          </form>

            <p className="mt-6 text-center text-xs text-slate-400">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-indigo-400 hover:text-indigo-300">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
