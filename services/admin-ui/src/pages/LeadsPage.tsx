import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { listLeads } from '../api/apiClient';

const LeadsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [leads, setLeads] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedLead, setSelectedLead] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!activeOrg) return;
      setLoading(true);
      try {
        const { data } = await listLeads(activeOrg.id);
        setLeads(data || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [activeOrg?.id]);

  useEffect(() => {
    if (!selectedLead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedLead(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLead]);

  const filtered = leads.filter((l) => {
    const q = search.toLowerCase();
    const info = l.customerInfo || {};
    return (
      !q ||
      String(info.name || '').toLowerCase().includes(q) ||
      String(info.email || '').toLowerCase().includes(q) ||
      String(info.company || '').toLowerCase().includes(q)
    );
  });

  const formatMoney = (cents: number, currency = 'EUR') =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">Leads</h1>
          <p className="text-sm text-neutral-500">
            Customer inquiries captured from published 3D configurators with immutable snapshots.
          </p>
        </div>
        <div className="relative w-full sm:w-auto">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search name, email, company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-3 py-2 border border-neutral-300 rounded-lg text-sm bg-white w-full sm:w-64"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-neutral-500">Loading leads...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">No leads found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-xs uppercase text-neutral-500">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Quote Total</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-sm">
              {filtered.map((lead) => (
                <tr key={lead.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-4">
                    <div className="font-medium text-neutral-900">
                      {lead.customerInfo?.name || 'Unnamed'}
                    </div>
                    <div className="text-xs text-neutral-500">
                      {lead.customerInfo?.email}
                      {lead.customerInfo?.company ? ` • ${lead.customerInfo.company}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-neutral-700">
                    {lead.configSnapshot?.meta?.name || 'Custom Product'}
                  </td>
                  <td className="py-3 px-4 font-semibold text-neutral-900">
                    {lead.quote
                      ? formatMoney(lead.quote.totalPriceCents, lead.quote.currency)
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-neutral-500 text-xs">
                    {new Date(lead.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLead(lead)}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Inspect Snapshot
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedLead && (
        <div
          className="fixed inset-0 bg-black/40 flex justify-end z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLead(null);
          }}
        >
          <div className="w-full max-w-lg bg-white h-full p-4 sm:p-6 overflow-y-auto shadow-xl space-y-6">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-4">
              <h2 className="text-lg font-heading font-bold">Lead Snapshot</h2>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                aria-label="Close lead snapshot"
                className="p-2 -mr-1 rounded-lg hover:bg-neutral-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm break-words">
              <h3 className="font-semibold text-neutral-800">Contact</h3>
              <p>Name: {selectedLead.customerInfo?.name}</p>
              <p>Email: {selectedLead.customerInfo?.email}</p>
              {selectedLead.customerInfo?.phone && <p>Phone: {selectedLead.customerInfo.phone}</p>}
              {selectedLead.customerInfo?.company && (
                <p>Company: {selectedLead.customerInfo.company}</p>
              )}
              {selectedLead.customerInfo?.notes && <p>Notes: {selectedLead.customerInfo.notes}</p>}
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-sm text-neutral-800">Selected Fields</h3>
              <pre className="p-3 rounded-lg bg-neutral-100 text-xs font-mono overflow-x-auto">
                {JSON.stringify(selectedLead.fieldsSnapshot, null, 2)}
              </pre>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-sm text-neutral-800">Immutable Config Snapshot</h3>
              <pre className="p-3 rounded-lg bg-neutral-100 text-xs font-mono overflow-auto max-h-64">
                {JSON.stringify(selectedLead.configSnapshot, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeadsPage;
