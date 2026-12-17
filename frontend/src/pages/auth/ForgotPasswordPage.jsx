import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Mail, KeyRound, Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient, { extractApiError } from '../../services/apiClient';
import Button from '../../components/common/Button';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devHint, setDevHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestToken = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/password-reset/', { email });
      if (res.data.dev_reset_token) {
        setToken(res.data.dev_reset_token);
        setDevHint(`Development reset token generated: ${res.data.dev_reset_token}`);
      }
      toast.success('Reset token generated');
      setStep('confirm');
    } catch (err) {
      setError(extractApiError(err, 'Unable to initiate password reset.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiClient.post('/auth/password-reset/confirm/', {
        token,
        new_password: newPassword,
      });
      toast.success('Password reset successfully. Please sign in.');
      navigate('/login');
    } catch (err) {
      setError(extractApiError(err, 'Failed to confirm password reset.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-elevated dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="font-bold text-slate-900 dark:text-white">RecruitAI</span>
          </div>
          <Link to="/login" className="text-xs font-semibold text-indigo-600">
            Back to Sign in
          </Link>
        </div>

        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Reset your password
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {step === 'request'
            ? 'Enter your account email to receive a password reset token.'
            : 'Enter your reset token and choose a new password.'}
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {devHint && (
          <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800 break-all">
            {devHint}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestToken} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={loading} className="w-full">
              {loading ? 'Sending...' : 'Request Reset Token'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reset-token" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Reset Token
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label htmlFor="reset-new-pwd" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                New Password (min 8 chars)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-new-pwd"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={loading} className="w-full">
              {loading ? 'Resetting...' : 'Update Password'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
