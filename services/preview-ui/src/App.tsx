import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Smartphone,
  FileText,
  ChevronDown,
  ChevronUp,
  Layers,
  Share2,
  ShoppingCart,
  Check,
  Ruler,
} from 'lucide-react';
import type * as THREE from 'three';
import {
  Config,
  PricingEngine,
  computeCommerceSummary,
  formatBreakdownLabel,
} from '@triad/config';
import { DEMO_PERGOLA_CONFIG } from './demoConfig';
import { ConfiguratorCanvas } from './components/ConfiguratorCanvas';
import { FieldRenderer } from './components/FieldRenderer';
import { QuoteModal } from './components/QuoteModal';
import { ArModal } from './components/ArModal';
import { decodeFieldState, encodeFieldState } from './utils/urlState';
import {
  SupportedLocale,
  getIntlLocale,
  getTranslator,
  resolveLocale,
} from './utils/i18n';

function buildDefaults(config: Config): Record<string, any> {
  const defaults: Record<string, any> = {};
  for (const field of config.fields || []) {
    defaults[field.id] = field.default;
  }
  return defaults;
}

function getSessionId(): string {
  const key = 'triad_preview_session_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sess_${Date.now()}`;
  }
}

function postEmbedEvent(
  type: string,
  payload: Record<string, any>,
  targetOrigin = '*',
) {
  if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
    try {
      window.parent.postMessage(
        { source: 'triad-configurator', type, ...payload },
        targetOrigin || '*',
      );
    } catch {
      // ignore cross-origin postMessage restrictions
    }
  }
}

function App() {
  const [config, setConfig] = useState<Config>(DEMO_PERGOLA_CONFIG);
  const [backendConfigId, setBackendConfigId] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string>('Triad Demo Studio');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isEmbedMode, setIsEmbedMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [canFallbackDemo, setCanFallbackDemo] = useState<boolean>(false);

  const [fieldValues, setFieldValues] = useState<Record<string, any>>(() =>
    buildDefaults(DEMO_PERGOLA_CONFIG),
  );
  const [derivedValues, setDerivedValues] = useState<Record<string, any>>({});
  const [layoutMode, setLayoutMode] = useState<'sidebar' | 'stepper'>('sidebar');
  const [locale, setLocale] = useState<SupportedLocale>('en');
  const [unitSystem, setUnitSystem] = useState<'metric' | 'imperial'>('metric');
  const [quantity, setQuantity] = useState<number>(1);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [arModalOpen, setArModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [configuredScene, setConfiguredScene] = useState<THREE.Object3D | null>(null);
  const [verifiedParentOrigin, setVerifiedParentOrigin] = useState<string>('*');
  const rootRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string>(getSessionId());

  const trackEvent = useCallback(
    (
      eventType: string,
      payload?: Record<string, any>,
      explicitConfigId?: string | null,
    ) => {
      const targetId = explicitConfigId ?? backendConfigId;
      if (!targetId || isDemoMode) return;
      fetch('/api/public/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          configId: targetId,
          eventType,
          sessionId: sessionIdRef.current,
          payload,
        }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [backendConfigId, isDemoMode],
  );

  useEffect(() => {
    const loadConfig = async () => {
      const params = new URLSearchParams(window.location.search);
      const queryConfigId = params.get('configId');
      const pathMatch = window.location.pathname.match(/^\/c\/([a-zA-Z0-9_-]+)/);
      const targetConfigId = queryConfigId || pathMatch?.[1] || null;
      const forceDemo = params.get('demo') === 'true';
      const embed = params.get('embed') === 'true';
      const urlLang = params.get('lang');
      const urlState = params.get('state');
      const parentOriginParam = params.get('parentOrigin');
      setIsEmbedMode(embed);

      let initialOrigin = '*';
      if (parentOriginParam) {
        try {
          initialOrigin = new URL(parentOriginParam).origin;
        } catch {
          initialOrigin = '*';
        }
      }

      const isLocalDevHost =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';

      if (forceDemo) {
        const hydrated = {
          ...buildDefaults(DEMO_PERGOLA_CONFIG),
          ...decodeFieldState(urlState, DEMO_PERGOLA_CONFIG),
        };
        setFieldValues(hydrated);
        if (urlLang) setLocale(resolveLocale(urlLang));
        setVerifiedParentOrigin(initialOrigin);
        setIsDemoMode(true);
        setLoading(false);
        postEmbedEvent(
          'triad:ready',
          { configId: null, name: DEMO_PERGOLA_CONFIG.meta.name, isDemo: true },
          initialOrigin,
        );
        return;
      }

      try {
        const endpoint = targetConfigId
          ? `/api/public/configs/${encodeURIComponent(targetConfigId)}`
          : `/api/public/config`;
        const res = await fetch(endpoint);

        if (!res.ok) {
          if (!targetConfigId && isLocalDevHost && (res.status === 400 || res.status === 404)) {
            const hydrated = {
              ...buildDefaults(DEMO_PERGOLA_CONFIG),
              ...decodeFieldState(urlState, DEMO_PERGOLA_CONFIG),
            };
            setFieldValues(hydrated);
            if (urlLang) setLocale(resolveLocale(urlLang));
            setVerifiedParentOrigin(initialOrigin);
            setIsDemoMode(true);
            setCanFallbackDemo(true);
            setLoading(false);
            postEmbedEvent(
              'triad:ready',
              { configId: null, name: DEMO_PERGOLA_CONFIG.meta.name, isDemo: true },
              initialOrigin,
            );
            return;
          }
          throw new Error('Published configurator not found or unavailable.');
        }

        const data = await res.json();
        if (!data?.jsonConfig) {
          throw new Error('Invalid configurator payload received.');
        }

        const loadedCfg = data.jsonConfig as Config;
        const allowedOrigins = loadedCfg.style?.allowedEmbedOrigins || [];
        let resolvedOrigin = initialOrigin;
        if (allowedOrigins.length > 0) {
          if (initialOrigin !== '*' && allowedOrigins.includes(initialOrigin)) {
            resolvedOrigin = initialOrigin;
          } else {
            resolvedOrigin = allowedOrigins[0];
          }
        }
        setVerifiedParentOrigin(resolvedOrigin);

        const hydratedFields = {
          ...buildDefaults(loadedCfg),
          ...decodeFieldState(urlState, loadedCfg),
        };

        setConfig(loadedCfg);
        setBackendConfigId(data.id);
        setOrgName(data.organization?.name || loadedCfg.meta?.name || 'Product Configurator');
        setIsDemoMode(false);
        setFieldValues(hydratedFields);
        setLocale(resolveLocale(urlLang || loadedCfg.style?.defaultLocale));

        const styleMode = loadedCfg.style?.layoutMode;
        if (styleMode === 'stepper' || styleMode === 'wizard') {
          setLayoutMode('stepper');
        } else {
          setLayoutMode('sidebar');
        }

        postEmbedEvent(
          'triad:ready',
          {
            configId: data.id,
            name: loadedCfg.meta?.name || data.name,
          },
          resolvedOrigin,
        );
        trackEvent('config_loaded', { layoutMode: styleMode || 'sidebar' }, data.id);
      } catch (err: any) {
        setCanFallbackDemo(isLocalDevHost && !targetConfigId);
        setLoadError(err?.message || 'Unable to load configurator.');
      } finally {
        setLoading(false);
      }
    };

    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (config?.meta?.name) {
      document.title = isDemoMode ? `${config.meta.name} — ${orgName}` : config.meta.name;
    }
  }, [config?.meta?.name, orgName, isDemoMode]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        postEmbedEvent(
          'triad:resize',
          {
            height: Math.ceil(entry.contentRect.height),
            width: Math.ceil(entry.contentRect.width),
          },
          verifiedParentOrigin,
        );
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, loadError, verifiedParentOrigin]);

  const priceResult = useMemo(() => {
    return new PricingEngine(config).compute(fieldValues, derivedValues);
  }, [config, fieldValues, derivedValues]);

  const commerceSummary = useMemo(() => {
    return computeCommerceSummary(config, fieldValues, derivedValues);
  }, [config, fieldValues, derivedValues]);

  const currency = config.pricing?.currency || 'EUR';
  const t = useMemo(() => getTranslator(locale), [locale]);
  const intlLocale = useMemo(() => getIntlLocale(locale), [locale]);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    const encoded = encodeFieldState(fieldValues, config);
    if (encoded) {
      url.searchParams.set('state', encoded);
    } else {
      url.searchParams.delete('state');
    }
    return url.toString();
  }, [fieldValues, config]);

  useEffect(() => {
    if (!loading && !loadError) {
      postEmbedEvent(
        'triad:priceChange',
        {
          totalCents: priceResult.total_cents,
          currency,
          sku: commerceSummary.sku,
          bom: commerceSummary.bom,
          fields: fieldValues,
        },
        verifiedParentOrigin,
      );
    }
  }, [
    loading,
    loadError,
    priceResult.total_cents,
    currency,
    commerceSummary,
    fieldValues,
    verifiedParentOrigin,
  ]);

  // Bidirectional inbound postMessage bridge for host stores
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.source !== 'triad-host') return;

      const allowedOrigins = config.style?.allowedEmbedOrigins || [];
      if (allowedOrigins.length > 0 && !allowedOrigins.includes(event.origin)) {
        return;
      }
      if (
        allowedOrigins.length === 0 &&
        verifiedParentOrigin !== '*' &&
        event.origin !== verifiedParentOrigin
      ) {
        return;
      }

      if (msg.type === 'triad:setFields' && msg.fields && typeof msg.fields === 'object') {
        setFieldValues((prev) => ({ ...prev, ...msg.fields }));
      } else if (msg.type === 'triad:setLocale' && typeof msg.locale === 'string') {
        setLocale(resolveLocale(msg.locale));
      } else if (msg.type === 'triad:reset') {
        setFieldValues(buildDefaults(config));
      } else if (msg.type === 'triad:getState') {
        postEmbedEvent(
          'triad:state',
          {
            configId: backendConfigId,
            sku: commerceSummary.sku,
            bom: commerceSummary.bom,
            totalCents: priceResult.total_cents,
            currency,
            fields: fieldValues,
            shareUrl,
          },
          verifiedParentOrigin,
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [
    config,
    verifiedParentOrigin,
    backendConfigId,
    commerceSummary,
    priceResult.total_cents,
    currency,
    fieldValues,
    shareUrl,
  ]);

  const formatPrice = (cents: number) =>
    new Intl.NumberFormat(intlLocale, { style: 'currency', currency }).format(cents / 100);

  const handleFieldChange = (fieldId: string, value: any) => {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleShare = () => {
    if (!isEmbedMode && shareUrl) {
      try {
        window.history.replaceState(null, '', shareUrl);
      } catch {
        // ignore history restrictions
      }
    }
    navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
    trackEvent('share_clicked', { sku: commerceSummary.sku });
  };

  const handleAddToCart = () => {
    const safeQty = Math.max(1, Math.min(99, Math.floor(quantity || 1)));
    const cartPayload = {
      configId: backendConfigId,
      name: config.meta.name,
      sku: commerceSummary.sku,
      bom: commerceSummary.bom,
      quantity: safeQty,
      unitPriceCents: priceResult.total_cents,
      totalCents: priceResult.total_cents * safeQty,
      currency,
      fields: fieldValues,
      lineItems: priceResult.breakdown.map((item) => ({
        ...item,
        label: formatBreakdownLabel(item.label, config),
      })),
      shareUrl,
    };
    postEmbedEvent('triad:addToCart', cartPayload, verifiedParentOrigin);
    trackEvent('add_to_cart', {
      sku: commerceSummary.sku,
      quantity: safeQty,
      totalCents: cartPayload.totalCents,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2000);
  };

  const primaryColor = config.style?.primaryColor || '#0f172a';
  const accentColor = config.style?.accentColor || '#2563eb';
  const backgroundColor = config.style?.backgroundColor || '#f8fafc';
  const showAddToCart = Boolean(config.style?.allowAddToCart || isEmbedMode);
  const showShare = config.style?.showShareButton ?? true;

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-600 text-sm">
        <div className="w-8 h-8 rounded-full border-2 border-slate-300 border-t-slate-800 animate-spin" />
        <span>{t('loadingConfigurator')}</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 p-4 sm:p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Configurator Unavailable</h1>
          <p className="text-sm text-slate-500 break-words">{loadError}</p>
          {canFallbackDemo && (
            <button
              type="button"
              onClick={() => {
                setLoadError('');
                setIsDemoMode(true);
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold"
            >
              Open Interactive Demo
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-slate-900"
      style={{ backgroundColor }}
    >
      {/* Header (hidden in chromeless embed mode) */}
      {!isEmbedMode && (
        <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {config.style?.logo ? (
              <img
                src={config.style.logo}
                alt={orgName}
                className="h-7 sm:h-8 w-auto max-w-[120px] sm:max-w-[160px] object-contain shrink-0"
              />
            ) : isDemoMode ? (
              <img
                src="/triad_logo_horizontal.png"
                alt="Triad"
                className="h-6 sm:h-7 w-auto max-w-[120px] sm:max-w-[160px] object-contain shrink-0"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center font-bold text-sm shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                {orgName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-slate-900 leading-tight truncate text-sm sm:text-base">
                {config.meta.name}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {orgName} {isDemoMode ? '• Interactive Demo' : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Language"
              value={locale}
              onChange={(e) => setLocale(resolveLocale(e.target.value))}
              className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="en">EN</option>
              <option value="de">DE</option>
              <option value="fr">FR</option>
              <option value="es">ES</option>
            </select>

            <button
              type="button"
              onClick={() => setUnitSystem((u) => (u === 'metric' ? 'imperial' : 'metric'))}
              title="Toggle metric / imperial units"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Ruler className="w-3.5 h-3.5 shrink-0" />
              {unitSystem === 'metric' ? 'm' : 'ft'}
            </button>

            <button
              type="button"
              onClick={() => setLayoutMode((m) => (m === 'sidebar' ? 'stepper' : 'sidebar'))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              {layoutMode === 'sidebar' ? t('wizardMode') : t('allControls')}
            </button>

            {showShare && (
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {shareCopied ? (
                  <Check className="w-3.5 h-3.5 text-green-600 shrink-0" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                )}
                {shareCopied ? t('linkCopied') : t('shareConfig')}
              </button>
            )}

            {(config.style?.enableAR ?? true) && (
              <button
                type="button"
                onClick={() => {
                  setArModalOpen(true);
                  trackEvent('ar_launched', { sku: commerceSummary.sku });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                {t('viewInAr')}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Split View */}
      <main
        className={`flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 w-full mx-auto ${
          isEmbedMode ? 'p-2 sm:p-3' : 'p-3 sm:p-5 lg:p-6 max-w-[1440px]'
        }`}
      >
        {/* 3D Viewport */}
        <section className="lg:col-span-8 h-[42dvh] min-h-[260px] max-h-[440px] sm:h-[46dvh] lg:h-full lg:max-h-none lg:min-h-0 flex flex-col">
          <ConfiguratorCanvas
            config={config}
            fieldValues={fieldValues}
            onDerivedChange={setDerivedValues}
            onSceneChange={setConfiguredScene}
          />
        </section>

        {/* Controls & Pricing Panel */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:h-full lg:min-h-0 overflow-hidden">
          {isEmbedMode && (
            <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLayoutMode((m) => (m === 'sidebar' ? 'stepper' : 'sidebar'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                {layoutMode === 'sidebar' ? t('wizardMode') : t('allControls')}
              </button>

              <div className="flex items-center gap-1.5">
                {showShare && (
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {shareCopied ? (
                      <Check className="w-3.5 h-3.5 text-green-600 shrink-0" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {shareCopied ? t('linkCopied') : t('shareConfig')}
                  </button>
                )}

                {(config.style?.enableAR ?? true) && (
                  <button
                    type="button"
                    onClick={() => {
                      setArModalOpen(true);
                      trackEvent('ar_launched', { sku: commerceSummary.sku });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    {t('viewInAr')}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto">
            <FieldRenderer
              fields={config.fields}
              values={fieldValues}
              layoutMode={layoutMode}
              accentColor={accentColor}
              unitSystem={unitSystem}
              configKey={backendConfigId || config.meta.id}
              t={t}
              onChange={handleFieldChange}
            />
          </div>

          {/* Sticky Price & Commerce Footer */}
          <div className="sticky bottom-0 lg:static shrink-0 border-t border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3 z-10">
            {(config.style?.showPrice ?? true) && (
              <div>
                <button
                  type="button"
                  aria-expanded={showBreakdown}
                  onClick={() => setShowBreakdown((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 uppercase font-semibold">
                      <span>{t('estimatedPrice')}</span>
                      {commerceSummary.sku && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                          {t('sku')}: {commerceSummary.sku}
                        </span>
                      )}
                    </div>
                    <div
                      aria-live="polite"
                      className="text-2xl font-bold text-slate-900 tabular-nums"
                    >
                      {formatPrice(priceResult.total_cents * (showAddToCart ? quantity : 1))}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                    {t('details')}{' '}
                    {showBreakdown ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </button>

                {showBreakdown && priceResult.breakdown.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-200 max-h-40 overflow-y-auto space-y-1.5 text-xs text-slate-600 pr-1">
                    {priceResult.breakdown.map((item, i) => (
                      <div key={i} className="flex justify-between gap-2">
                        <span className="min-w-0 break-words">
                          {formatBreakdownLabel(item.label, config)}
                        </span>
                        <span className="font-medium shrink-0 tabular-nums">
                          {formatPrice(item.amount_cents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              {showAddToCart && (
                <div className="flex items-center gap-2">
                  <label htmlFor="cart-qty" className="sr-only">
                    {t('qty')}
                  </label>
                  <input
                    id="cart-qty"
                    type="number"
                    min={1}
                    max={99}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setQuantity(Number.isFinite(val) ? Math.max(1, Math.min(99, val)) : 1);
                    }}
                    className="w-16 py-2.5 px-2.5 rounded-xl border border-slate-300 bg-white text-center text-sm font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-white font-semibold text-sm shadow-sm transition hover:opacity-95"
                    style={{ backgroundColor: accentColor }}
                  >
                    {addedFeedback ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <ShoppingCart className="w-4 h-4" />
                    )}
                    {addedFeedback ? t('addedToCart') : t('addToCart')}
                  </button>
                </div>
              )}

              {(config.style?.allowQuote ?? true) && (
                <button
                  type="button"
                  onClick={() => setQuoteModalOpen(true)}
                  className={`w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm transition ${
                    showAddToCart
                      ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      : 'text-white shadow-sm hover:opacity-95'
                  }`}
                  style={!showAddToCart ? { backgroundColor: accentColor } : undefined}
                >
                  <FileText className="w-4 h-4" />
                  {t('generateQuote')}
                </button>
              )}
            </div>
          </div>
        </aside>
      </main>

      <QuoteModal
        open={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        backendConfigId={backendConfigId}
        fields={fieldValues}
        estimate={priceResult}
        currency={currency}
        accentColor={accentColor}
        onQuoteCreated={(quoteData) => {
          postEmbedEvent('triad:quoteCreated', { quote: quoteData }, verifiedParentOrigin);
          trackEvent('quote_requested', {
            quoteId: quoteData?.quoteId,
            sku: commerceSummary.sku,
          });
        }}
      />

      <ArModal
        open={arModalOpen}
        onClose={() => setArModalOpen(false)}
        asset={config.assets?.[0]}
        productName={config.meta.name}
        configuredScene={configuredScene}
        shareUrl={shareUrl}
        accentColor={accentColor}
      />
    </div>
  );
}

export default App;
