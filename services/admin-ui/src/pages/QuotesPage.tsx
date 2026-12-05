import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { listQuotes, updateQuoteStatus, downloadQuotePdf } from '../api/apiClient';

const QuotesPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [quotes, setQuotes] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedQuote, setSelectedQuote] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const { data } = await listQuotes(activeOrg.id);
      setQuotes(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [activeOrg?.id]);

  useEffect(() => {
    if (!selectedQuote) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedQuote(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedQuote]);

  const handleStatusChange = async (quoteId: string, status: string) => {
    if (!activeOrg) return;
    const { data } = await updateQuoteStatus(activeOrg.id, quoteId, status);
    setQuotes((prev) => prev.map((q) => (q.id === quoteId ? data : q)));
    if (selectedQuote?.id === quoteId) {
      setSelectedQuote(data);
    }
  };

  const handleDownloadPdf = async (quoteId: string) => {
    if (!activeOrg) return;
    const { data } = await downloadQuotePdf(activeOrg.id, quoteId);
    const blob = new Blob([data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quote-${quoteId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = quotes.filter((q) => statusFilter === 'ALL' || q.status === statusFilter);

  const fmt = (cents: number, currency = 'EUR') =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">Quotes</h1>
          <p className="text-sm text-neutral-500">
            Authoritative quotes computed on the server with downloadable PDF snapshots.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white w-full sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SENT">Sent</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-neutral-500">Loading quotes...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">No quotes found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-xs uppercase text-neutral-500">
                <th className="py-3 px-4">Quote</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-sm">
              {filtered.map((q) => (
                <tr key={q.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs text-neutral-700">{q.id.slice(0, 12)}...</div>
                    <div className="text-xs text-neutral-400">
                      {new Date(q.createdAt).toLocaleDateString()}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-neutral-900">
                      {q.lead?.customerInfo?.name || 'Customer'}
                    </div>
                    <div className="text-xs text-neutral-500">{q.lead?.customerInfo?.email}</div>
                  </td>
                  <td className="py-3 px-4 font-bold text-neutral-900">
                    {fmt(q.totalPriceCents, q.currency)}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={q.status}
                      onChange={(e) => handleStatusChange(q.id, e.target.value)}
                      className="border border-neutral-300 rounded px-2 py-1 text-xs bg-white font-medium"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="SENT">SENT</option>
                      <option value="ACCEPTED">ACCEPTED</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedQuote(q)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Breakdown
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(q.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 text-xs font-medium hover:bg-neutral-100"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedQuote && (
        <div
          className="fixed inset-0 bg-black/40 flex justify-end z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedQuote(null);
          }}
        >
          <div className="w-full max-w-md bg-white h-full p-4 sm:p-6 overflow-y-auto shadow-xl space-y-6">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-4">
              <h2 className="text-lg font-heading font-bold">Quote Breakdown</h2>
              <button
                type="button"
                onClick={() => setSelectedQuote(null)}
                aria-label="Close quote breakdown"
                className="p-2 -mr-1 rounded-lg hover:bg-neutral-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm">
              {(selectedQuote.lineItems || []).map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between gap-3 py-1.5 border-b border-neutral-100">
                  <span className="text-neutral-700 min-w-0 break-words">{item.label}</span>
                  <span className="font-medium shrink-0 tabular-nums">{fmt(item.amount_cents, selectedQuote.currency)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 pt-3 text-base font-bold text-neutral-900">
                <span>Total</span>
                <span className="shrink-0 tabular-nums">{fmt(selectedQuote.totalPriceCents, selectedQuote.currency)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadPdf(selectedQuote.id)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-primary text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" /> Download Quote PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuotesPage;
