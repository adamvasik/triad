import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QuoteModal } from '../components/QuoteModal';

describe('QuoteModal', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete (globalThis as any).__TRIAD_TURNSTILE_SITE_KEY__;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const baseProps = {
    open: true,
    onClose: jest.fn(),
    backendConfigId: 'cfg-1',
    fields: { width: 4, depth: 3 },
    estimate: {
      total_cents: 450000,
      currency: 'EUR',
      breakdown: [{ label: 'Base', amount_cents: 450000 }],
      fields: { width: 4, depth: 3 },
      derived: {},
    },
    currency: 'EUR',
  };

  it('generates demo preview quote without network call when backendConfigId is null', async () => {
    const fetchSpy = jest.fn();
    globalThis.fetch = fetchSpy as any;

    render(<QuoteModal {...baseProps} backendConfigId={null} />);

    const form = screen.getByRole('button', { name: /Confirm & Request Quote/i }).closest('form')!;
    const inputs = form.querySelectorAll('input');
    fireEvent.change(inputs[0], { target: { value: 'Jane Buyer' } });
    fireEvent.change(inputs[1], { target: { value: 'jane@example.com' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText(/Authoritative Quote Confirmed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Demo preview/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('submits authoritative quote and renders signed PDF link', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          quoteId: 'qt-123',
          totalPriceCents: 450000,
          currency: 'EUR',
          lineItems: [{ label: 'Base', amount_cents: 450000 }],
          pdfUrl: '/api/public/quotes/qt-123/pdf?token=abc',
        }),
    }) as any;

    render(<QuoteModal {...baseProps} />);

    const form = screen.getByRole('button', { name: /Confirm & Request Quote/i }).closest('form')!;
    const inputs = form.querySelectorAll('input');
    fireEvent.change(inputs[0], { target: { value: 'Jane Buyer' } });
    fireEvent.change(inputs[1], { target: { value: 'jane@example.com' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText(/#qt-123/i)).toBeInTheDocument();
    });
    const pdfLink = screen.getByRole('link', { name: /Download Quote PDF/i });
    expect(pdfLink).toHaveAttribute('href', '/api/public/quotes/qt-123/pdf?token=abc');
  });

  it('blocks submission if Turnstile is configured but CAPTCHA token is missing', async () => {
    (globalThis as any).__TRIAD_TURNSTILE_SITE_KEY__ = 'site-key-123';
    (window as any).turnstile = {
      render: jest.fn(() => 'widget-1'),
      remove: jest.fn(),
      reset: jest.fn(),
    };
    const fetchSpy = jest.fn();
    globalThis.fetch = fetchSpy as any;

    render(<QuoteModal {...baseProps} />);

    const form = screen.getByRole('button', { name: /Confirm & Request Quote/i }).closest('form')!;
    const inputs = form.querySelectorAll('input');
    fireEvent.change(inputs[0], { target: { value: 'Jane Buyer' } });
    fireEvent.change(inputs[1], { target: { value: 'jane@example.com' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText(/Please complete the CAPTCHA verification/i)).toBeInTheDocument();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
