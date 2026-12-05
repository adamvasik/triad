import React, { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { TriadLogo } from '../components/TriadLogo';
import { resendVerificationEmail, discoverSso } from '../api/apiClient';

const SignIn: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempSessionId, setTempSessionId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const [resending, setResending] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { signIn, completeMfaSignIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as any)?.from?.pathname || '/dashboard';

  const navigateAfterAuth = (user: any) => {
    if (user && user.organizations && user.organizations.length === 0) {
      navigate('/setup-account', { replace: true });
    } else {
      navigate(from === '/' ? '/dashboard' : from, { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResendMessage('');
    setSubmitting(true);
    try {
      const data = await signIn({ email, password });
      if (data.mfaRequired && data.tempSessionId) {
        setTempSessionId(data.tempSessionId);
        return;
      }
      navigateAfterAuth(data.user);
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to sign in. Please check your credentials.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSsoSignIn = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Enter your work email first to sign in with Enterprise SSO.');
      return;
    }
    setError('');
    setResendMessage('');
    setSsoLoading(true);
    try {
      const { data } = await discoverSso(trimmed);
      if (data?.enabled && data?.authorizeUrl) {
        window.location.href = data.authorizeUrl;
        return;
      }
      setError(
        'No enabled Enterprise SSO provider found for this email domain.',
      );
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Failed to look up Enterprise SSO for this domain.',
      );
    } finally {
      setSsoLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    setResending(true);
    setResendMessage('');
    try {
      await resendVerificationEmail(email.trim());
      setResendMessage(
        'If an unverified account exists for that email, a new verification link has been sent.',
      );
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to resend verification email.',
      );
    } finally {
      setResending(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempSessionId) return;
    setError('');
    setSubmitting(true);
    try {
      const data = await completeMfaSignIn(tempSessionId, mfaCode.trim());
      navigateAfterAuth(data.user);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid MFA verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-neutral-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-md border border-neutral-200 p-6 sm:p-8">
        <div className="mb-6">
          <Link to="/" className="inline-block mb-4" aria-label="Triad Home">
            <TriadLogo size="md" />
          </Link>
          <h2 className="text-2xl font-heading font-bold text-neutral-900">
            {tempSessionId ? 'Two-Factor Verification' : 'Sign In'}
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            {tempSessionId
              ? 'Enter the 6-digit code from your authenticator app or a one-time recovery code.'
              : 'Access your organization studio, leads, and configurators.'}
          </p>
        </div>

        {tempSessionId ? (
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div>
              <label htmlFor="mfaCode" className="block text-sm font-medium text-neutral-700">
                Authenticator or Recovery Code
              </label>
              <input
                id="mfaCode"
                type="text"
                autoComplete="one-time-code"
                maxLength={16}
                minLength={6}
                placeholder="123456 or XXXX-XXXX"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
                className="mt-1 block w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm tracking-widest font-mono focus:outline-none focus:border-primary"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark space-y-2">
                <div>{error}</div>
                {error.toLowerCase().includes('verify') && email.trim() && (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
                  >
                    {resending ? 'Sending verification link...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}

            {resendMessage && (
              <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
                {resendMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-primary hover:bg-primary-dark text-white font-semibold rounded-lg text-sm disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <button
              type="button"
              onClick={() => {
                setTempSessionId(null);
                setMfaCode('');
                setError('');
              }}
              className="w-full py-2 px-4 border border-neutral-300 text-neutral-700 font-medium rounded-lg text-sm hover:bg-neutral-50"
            >
              Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-neutral-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="mt-1 block w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="password" className="block text-sm font-medium text-neutral-700">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="mt-1 block w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:border-primary"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark space-y-2">
                <div>{error}</div>
                {error.toLowerCase().includes('verify') && email.trim() && (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
                  >
                    {resending ? 'Sending verification link...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}

            {resendMessage && (
              <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
                {resendMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-primary hover:bg-primary-dark text-white font-semibold rounded-lg text-sm disabled:opacity-60"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>

            <button
              type="button"
              disabled={ssoLoading}
              onClick={handleSsoSignIn}
              className="w-full py-2 px-4 border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 font-medium rounded-lg text-sm disabled:opacity-60"
            >
              {ssoLoading
                ? 'Checking Enterprise SSO...'
                : 'Sign in with Enterprise SSO'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
          <span>Don&apos;t have an account?</span>
          <Link to="/sign-up" className="text-primary font-semibold hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
};

export default SignIn;
