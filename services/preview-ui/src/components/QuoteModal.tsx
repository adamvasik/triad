import React, { useEffect, useRef, useState } from 'react';
import { X, CheckCircle2, Download } from 'lucide-react';
import { PriceResult } from '@triad/config';

const getTurnstileSiteKey = (): string =>
  (globalThis as any).__TRIAD_TURNSTILE_SITE_KEY__ || '';

interface QuoteModalProps {
  open: boolean;
  onClose: () => void;
  backendConfigId: string | null;
  fields: Record<string, any>;
  estimate: PriceResult;
  currency: string;
  accentColor?: string;
  onQuoteCreated?: (quote: any) => void;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  open,
  onClose,
  backendConfigId,
  fields,
  estimate,
  currency,
  accentColor = '#2563eb',
  onQuoteCreated,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedQuote, setConfirmedQuote] = useState<any | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const fieldsSignature = JSON.stringify(fields);

  useEffect(() => {
    if (open) {
      setConfirmedQuote(null);
      setError('');
      setCaptchaToken('');
    }
  }, [open, fieldsSignature]);

  const turnstileSiteKey = getTurnstileSiteKey();

  useEffect(() => {
    if (!open || !turnstileSiteKey || !backendConfigId || confirmedQuote) return;
    let cancelled = false;

    const renderWidget = () => {
      const api = (window as any).turnstile;
      if (cancelled || !api || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current !== null) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
      }
      turnstileWidgetIdRef.current = api.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        size: 'flexible',
        callback: (token: string) => setCaptchaToken(token),
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => setCaptchaToken(''),
      });
    };

    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src*="challenges.cloudflare.com/turnstile"]',
      );
      if (existingScript) {
        existingScript.addEventListener('load', renderWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      const api = (window as any).turnstile;
      if (api && turnstileWidgetIdRef.current !== null) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [open, backendConfigId, confirmedQuote, turnstileSiteKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const fmt = (cents: number, curr = currency) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: curr }).format(cents / 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);

    try {
      if (!backendConfigId) {
        const demoQuote = {
          isDemo: true,
          quoteId: `DEMO-${Date.now().toString().slice(-6)}`,
          totalPriceCents: estimate.total_cents,
          currency,
          lineItems: estimate.breakdown,
        };
        setConfirmedQuote(demoQuote);
        onQuoteCreated?.(demoQuote);
        return;
      }

      if (turnstileSiteKey && !captchaToken) {
        setError('Please complete the CAPTCHA verification.');
        setSubmitting(false);
        return;
      }

      const res = await fetch('/api/public/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          configId: backendConfigId,
          fields,
          ...(captchaToken ? { captchaToken } : {}),
          customerInfo: {
            name: trimmedName,
            email: trimmedEmail,
            phone: phone.trim(),
            company: company.trim(),
            notes: notes.trim(),
          },
        }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        if ((window as any).turnstile && turnstileWidgetIdRef.current !== null) {
          try {
            (window as any).turnstile.reset(turnstileWidgetIdRef.current);
          } catch {
            // ignore
          }
          setCaptchaToken('');
        }
        throw new Error(data.message || `Failed to generate quote (HTTP ${res.status}).`);
      }
      setConfirmedQuote(data);
      onQuoteCreated?.(data);
    } catch (err: any) {
      setError(err.message || 'Failed to submit quote.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 sm:p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <h2 id="quote-modal-title" className="text-base sm:text-lg font-bold text-slate-900 min-w-0">
            {confirmedQuote ? 'Authoritative Quote Confirmed' : 'Generate Official Quote'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-1 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-5">
        {confirmedQuote ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 text-green-700 bg-green-50 border border-green-200 p-3 rounded-xl text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="min-w-0 break-words">
                Quote <strong className="break-all">#{confirmedQuote.quoteId}</strong> created.
                {confirmedQuote.isDemo && ' (Demo preview — publish a configurator to save to DB.)'}
              </div>
            </div>

            <div className="space-y-2 text-sm">
              {(confirmedQuote.lineItems || []).map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between gap-3 py-1 border-b border-slate-100">
                  <span className="text-slate-600 min-w-0 break-words">{item.label}</span>
                  <span className="font-medium shrink-0 tabular-nums">
                    {fmt(item.amount_cents, confirmedQuote.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between gap-3 pt-2 font-bold text-base text-slate-900">
                <span>Confirmed Total</span>
                <span className="shrink-0 tabular-nums">
                  {fmt(confirmedQuote.totalPriceCents, confirmedQuote.currency)}
                </span>
              </div>
            </div>

            {confirmedQuote.pdfUrl && (
              <a
                href={confirmedQuote.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-white text-sm font-semibold hover:opacity-95"
                style={{ backgroundColor: accentColor }}
              >
                <Download className="w-4 h-4" />
                Download Quote PDF
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between gap-3 text-sm">
              <span className="text-slate-600">Estimated Total</span>
              <strong className="text-slate-900 shrink-0 tabular-nums">{fmt(estimate.total_cents)}</strong>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="quote-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Full Name *
                </label>
                <input
                  id="quote-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="quote-email" className="block text-xs font-medium text-slate-600 mb-1">
                  Email *
                </label>
                <input
                  id="quote-email"
                  type="email"
                  required
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="quote-phone" className="block text-xs font-medium text-slate-600 mb-1">
                  Phone
                </label>
                <input
                  id="quote-phone"
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="quote-company" className="block text-xs font-medium text-slate-600 mb-1">
                  Company
                </label>
                <input
                  id="quote-company"
                  type="text"
                  maxLength={120}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quote-notes" className="block text-xs font-medium text-slate-600 mb-1">
                Project Notes
              </label>
              <textarea
                id="quote-notes"
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base sm:text-sm"
              />
            </div>

            {turnstileSiteKey && backendConfigId && (
              <div ref={turnstileContainerRef} className="pt-1 w-full max-w-full overflow-x-auto" />
            )}

            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 break-words">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl text-white text-sm font-semibold disabled:opacity-50 hover:opacity-95"
              style={{ backgroundColor: accentColor }}
            >
              {submitting ? 'Computing Authoritative Quote...' : 'Confirm & Request Quote'}
            </button>
          </form>
        )}
        </div>
      </div>
    </div>
  );
};
