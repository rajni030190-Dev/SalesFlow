import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ShieldAlert, CheckCircle2, MailCheck } from 'lucide-react';
import api, { setAccessToken } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

interface InvitePreview {
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  organizationName: string;
}

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token || token.length < 16) {
      setLoadError('Missing or invalid invitation link.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    api
      .get(`/auth/invitations/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!cancelled) {
          setInvite(res.data?.data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(getErrorMessage(err, 'This invitation link is invalid or has expired.'));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/auth/invitations/accept', { token, password });
      const accessToken = res.data?.data?.accessToken;
      if (accessToken) {
        setAccessToken(accessToken);
        await refreshUser().catch(() => {});
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Unable to accept invitation.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <BrandLogo size="lg" subtitle="Sales & Customer Intelligence" theme="dark" />
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
            Accept Workspace Invitation
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Set your password to join your team on SalesMind AI
          </p>
        </div>

        <div className="bg-slate-900 py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800">
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-400" role="status">
              Verifying invitation...
            </div>
          ) : loadError || !invite ? (
            <div className="space-y-4 text-center">
              <div
                role="alert"
                className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 flex items-center justify-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
              <Link
                to="/login"
                className="inline-block text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit} noValidate>
              <div className="rounded-xl bg-slate-800/70 border border-slate-700/80 p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <MailCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Invited to {invite.organizationName}</span>
                </div>
                <p className="text-slate-300">
                  {invite.firstName} {invite.lastName} ({invite.email})
                </p>
                <p className="text-[11px] text-slate-400">Role: {invite.role}</p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <Input
                label="Create Password"
                labelClassName="text-slate-300"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="auth-dark-input bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-500 focus:bg-slate-800 focus:border-indigo-500 focus:ring-indigo-500"
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-slate-400 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded p-0.5"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />

              <Button
                type="submit"
                isLoading={submitting}
                className="w-full"
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Join Workspace
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
