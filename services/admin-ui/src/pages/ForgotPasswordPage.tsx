import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '../api/apiClient';
import { TriadLogo } from '../components/TriadLogo';

const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSubmitted(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-neutral-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-md border border-neutral-200 p-6 sm:p-8 space-y-5">
        <div>
          <Link to="/" className="inline-block mb-3" aria-label="Triad Home">
            <TriadLogo size="sm" />
          </Link>
          <div>
            <Link to="/sign-in" className="text-sm text-primary font-semibold">
              ← Back to Sign In
            </Link>
          </div>
          <h2 className="text-2xl font-heading font-bold text-neutral-900 mt-2">
            Reset Password
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Enter your email address and we will send a password reset link.
          </p>
        </div>

        {submitted ? (
          <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800 break-words">
            If an account exists for <strong className="break-all">{email}</strong>, a password reset link has been sent.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium text-neutral-700">
                Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:border-primary"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-primary hover:bg-primary-dark text-white font-semibold rounded-lg text-sm disabled:opacity-60"
            >
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
