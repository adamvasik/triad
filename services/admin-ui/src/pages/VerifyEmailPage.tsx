import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmail } from '../api/apiClient';
import { TriadLogo } from '../components/TriadLogo';

const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error',
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Verification token is missing.',
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyEmail(token)
      .then(() => {
        if (!active) return;
        setStatus('success');
        setMessage('Your email address has been verified. You can now sign in.');
      })
      .catch((err: any) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          err.response?.data?.message || 'Verification link is invalid or has expired.',
        );
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-dvh bg-neutral-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-md border border-neutral-200 p-6 sm:p-8 text-center space-y-4">
        <Link to="/" className="inline-flex justify-center" aria-label="Triad Home">
          <TriadLogo size="sm" />
        </Link>
        <h2 className="text-2xl font-heading font-bold text-neutral-900">
          Email Verification
        </h2>
        <div
          className={`p-4 rounded-lg border text-sm break-words ${
            status === 'success'
              ? 'bg-green-50 border-green-200 text-green-800'
              : status === 'error'
              ? 'bg-red-50 border-red-200 text-error-dark'
              : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}
        >
          {message}
        </div>
        <Link
          to="/sign-in"
          className="inline-block px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold"
        >
          Go to Sign In
        </Link>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
