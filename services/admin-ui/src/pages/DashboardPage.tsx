import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Sparkles,
  ExternalLink,
  Copy,
  Trash2,
  Rocket,
  Edit3,
  Check,
  Code2,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  listConfigs,
  listLeads,
  listQuotes,
  getAnalyticsSummary,
  createConfig,
  createPergolaTemplate,
  publishConfig,
  unpublishConfig,
  deleteConfig,
  getPreviewOrigin,
} from '../api/apiClient';

interface ConfigRecord {
  id: string;
  name: string;
  slug?: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  updatedAt: string;
  jsonConfig: any;
}

const DashboardPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const navigate = useNavigate();
  const canDelete = activeOrg?.role === 'OWNER' || activeOrg?.role === 'ADMIN';
  const canEdit = activeOrg?.role !== 'BILLING';

  const [configs, setConfigs] = useState<ConfigRecord[]>([]);
  const [configsTotal, setConfigsTotal] = useState(0);
  const [leadsCount, setLeadsCount] = useState(0);
  const [quotesByCurrency, setQuotesByCurrency] = useState<
    Record<string, number>
  >({});
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [embedConfig, setEmbedConfig] = useState<ConfigRecord | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadData = async () => {
    if (!activeOrg) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [cfgRes, leadsRes, quotesRes, analyticsRes] = await Promise.all([
        listConfigs(activeOrg.id),
        listLeads(activeOrg.id),
        listQuotes(activeOrg.id),
        getAnalyticsSummary(activeOrg.id, 30).catch(() => ({ data: null })),
      ]);
      const cfgList = cfgRes.data || [];
      setConfigs(cfgList);
      setConfigsTotal(
        Number(cfgRes.headers?.['x-total-count'] ?? cfgList.length),
      );
      setLeadsCount(
        Number(
          leadsRes.headers?.['x-total-count'] ?? (leadsRes.data || []).length,
        ),
      );
      const byCurr: Record<string, number> = {};
      for (const q of quotesRes.data || []) {
        const curr = String(q.currency || 'EUR').toUpperCase();
        byCurr[curr] = (byCurr[curr] || 0) + (q.totalPriceCents || 0);
      }
      setQuotesByCurrency(byCurr);
      setAnalytics(analyticsRes.data || null);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeOrg?.id]);

  const handleCreateBlank = async () => {
    if (!activeOrg) return;
    setCreating(true);
    try {
      const name = `Configurator ${configs.length + 1}`;
      const { data } = await createConfig(activeOrg.id, {
        name,
        jsonConfig: {
          meta: { id: `cfg_${Date.now()}`, name, version: '1.0' },
          assets: [{ id: 'model', type: 'glb', url: '/pergola.glb' }],
          fields: [],
          bindings: [],
          pricing: { base_price_cents: 100000, currency: 'EUR', rules: [] },
        },
      });
      navigate(`/editor/${data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create configurator.');
    } finally {
      setCreating(false);
    }
  };

  const handleCreatePergola = async () => {
    if (!activeOrg) return;
    setCreating(true);
    try {
      const { data } = await createPergolaTemplate(activeOrg.id);
      navigate(`/editor/${data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create Pergola template.');
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePublish = async (cfg: ConfigRecord) => {
    if (!activeOrg) return;
    try {
      if (cfg.status === 'PUBLISHED') {
        await unpublishConfig(activeOrg.id, cfg.id);
      } else {
        await publishConfig(activeOrg.id, cfg.id);
      }
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleDelete = async (cfg: ConfigRecord) => {
    if (!activeOrg || !confirm(`Delete "${cfg.name}"?`)) return;
    try {
      await deleteConfig(activeOrg.id, cfg.id);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete configurator.');
    }
  };

  const handleCopySnippet = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedSnippet(key);
    setTimeout(() => setCopiedSnippet(null), 2000);
  };

  const formatQuotePipeline = () => {
    const entries = Object.entries(quotesByCurrency);
    if (entries.length === 0) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'EUR',
      }).format(0);
    }
    return entries
      .map(([currency, cents]) => {
        try {
          return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency,
          }).format(cents / 100);
        } catch {
          return `${currency} ${(cents / 100).toFixed(2)}`;
        }
      })
      .join(' · ');
  };

  const publishedCount = configs.filter((c) => c.status === 'PUBLISHED').length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900 truncate">
            {activeOrg?.name || 'Workspace'} Overview
          </h1>
          <p className="text-sm text-neutral-500">
            Manage 3D configurators, publish live storefronts, and monitor incoming quotes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            disabled={creating || !activeOrg}
            onClick={handleCreatePergola}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-neutral-300 hover:bg-neutral-100 text-sm font-medium text-neutral-800 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-primary" />
            New Pergola Template
          </button>
          <button
            type="button"
            disabled={creating || !activeOrg}
            onClick={handleCreateBlank}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            New Configurator
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase">Configurators</div>
          <div className="mt-2 text-3xl font-bold text-neutral-900">{configsTotal}</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase">Published Live</div>
          <div className="mt-2 text-3xl font-bold text-success">{publishedCount}</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase">Captured Leads</div>
          <div className="mt-2 text-3xl font-bold text-neutral-900">{leadsCount}</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm min-w-0">
          <div className="text-xs font-medium text-neutral-500 uppercase">Quote Pipeline</div>
          <div
            className="mt-2 text-2xl xl:text-3xl font-bold text-primary truncate"
            title={formatQuotePipeline()}
          >
            {formatQuotePipeline()}
          </div>
        </div>
      </div>

      {/* 30-Day Configurator Analytics */}
      {analytics && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              30-Day Configurator Analytics
            </h2>
            <span className="text-xs text-neutral-500">
              {analytics.totalEvents ?? 0} total events
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
              <div className="text-xs font-medium text-neutral-500 uppercase">Views</div>
              <div className="mt-2 text-3xl font-bold text-neutral-900">
                {analytics.counts?.config_loaded ?? 0}
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                {analytics.uniqueSessions ?? 0} unique sessions
              </div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
              <div className="text-xs font-medium text-neutral-500 uppercase">AR Launches</div>
              <div className="mt-2 text-3xl font-bold text-neutral-900">
                {analytics.counts?.ar_launched ?? 0}
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                {((analytics.rates?.arRate ?? 0) * 100).toFixed(1)}% of views
              </div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
              <div className="text-xs font-medium text-neutral-500 uppercase">Add-to-Cart</div>
              <div className="mt-2 text-3xl font-bold text-neutral-900">
                {analytics.counts?.add_to_cart ?? 0}
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                {((analytics.rates?.addToCartRate ?? 0) * 100).toFixed(1)}% of views
              </div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
              <div className="text-xs font-medium text-neutral-500 uppercase">Quote Conversion</div>
              <div className="mt-2 text-3xl font-bold text-primary">
                {((analytics.rates?.quoteRate ?? 0) * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                {analytics.counts?.quote_requested ?? 0} quote requests
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Configurators Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
          <h2 className="font-heading font-semibold text-neutral-900">Your Configurators</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-neutral-500">Loading configurators...</div>
        ) : configs.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <p className="text-sm text-neutral-500">
              No configurators yet. Launch from our Pergola template or start blank.
            </p>
            <button
              type="button"
              onClick={handleCreatePergola}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold"
            >
              <Sparkles className="w-4 h-4" />
              Create Pergola Starter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {configs.map((cfg) => (
              <div
                key={cfg.id}
                className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4 hover:bg-neutral-50"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-neutral-900 break-words">{cfg.name}</span>
                    <span className="text-xs text-neutral-400">v{cfg.version}</span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        cfg.status === 'PUBLISHED'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {cfg.status}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-500 mt-1">
                    {cfg.jsonConfig?.fields?.length || 0} fields •{' '}
                    {cfg.jsonConfig?.bindings?.length || 0} bindings • Updated{' '}
                    {new Date(cfg.updatedAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/editor/${cfg.id}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-medium"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit in Studio
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(cfg)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                        cfg.status === 'PUBLISHED'
                          ? 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                          : 'bg-success text-white hover:bg-success-dark'
                      }`}
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      {cfg.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                    </button>
                  )}
                  {cfg.status === 'PUBLISHED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEmbedConfig(cfg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-medium"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        Embed
                      </button>
                      <a
                        href={`${getPreviewOrigin()}/?configId=${cfg.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Live View
                      </a>
                    </>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(cfg)}
                      title="Delete configurator"
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-error hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {embedConfig && (() => {
        const origin = getPreviewOrigin();
        const directUrl = `${origin}/?configId=${embedConfig.id}`;
        const iframeSnippet = `<iframe src="${origin}/?configId=${embedConfig.id}&embed=true" style="width:100%;height:700px;border:0;" allow="xr-spatial-tracking; camera" allowfullscreen></iframe>`;
        const sdkSnippet = `<div id="triad-configurator"></div>\n<script src="${origin}/embed.js"></script>\n<script>\n  TriadEmbed.mount('#triad-configurator', {\n    configId: '${embedConfig.id}',\n    origin: '${origin}',\n    height: '700px',\n    onAddToCart: (detail) => console.log('Add to cart:', detail),\n  });\n</script>`;

        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-neutral-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading font-semibold text-lg text-neutral-900">
                    Embed {embedConfig.name}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Choose a direct link, 1-line iframe, or interactive JS SDK snippet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEmbedConfig(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100"
                  aria-label="Close embed modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-neutral-700">
                      Direct Link
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet('direct', directUrl)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {copiedSnippet === 'direct' ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedSnippet === 'direct' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-xs font-mono overflow-x-auto">
                    {directUrl}
                  </pre>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-neutral-700">
                      1-Line iFrame Embed
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet('iframe', iframeSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {copiedSnippet === 'iframe' ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedSnippet === 'iframe' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all">
                    {iframeSnippet}
                  </pre>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-neutral-700">
                      TriadEmbed JS SDK
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet('sdk', sdkSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {copiedSnippet === 'sdk' ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedSnippet === 'sdk' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-xs font-mono overflow-x-auto">
                    {sdkSnippet}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default DashboardPage;
