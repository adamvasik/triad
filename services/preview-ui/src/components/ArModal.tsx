import React, { useEffect, useState } from 'react';
import { X, Smartphone, Copy, Check, Sparkles } from 'lucide-react';
import type * as THREE from 'three';
import { AssetRef } from '@triad/config';

interface ArModalProps {
  open: boolean;
  onClose: () => void;
  asset?: AssetRef;
  productName: string;
  configuredScene?: THREE.Object3D | null;
  shareUrl?: string;
  accentColor?: string;
}

const TRANSPARENT_AR_IMG =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';

export const ArModal: React.FC<ArModalProps> = ({
  open,
  onClose,
  asset,
  productName,
  configuredScene,
  shareUrl,
  accentColor = '#2563eb',
}) => {
  const [copied, setCopied] = useState(false);
  const [dynamicUsdzUrl, setDynamicUsdzUrl] = useState<string>('');
  const [exportingUsdz, setExportingUsdz] = useState(false);
  const [webXrSupported, setWebXrSupported] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const xr = (navigator as any)?.xr;
    if (xr && typeof xr.isSessionSupported === 'function') {
      xr.isSessionSupported('immersive-ar')
        .then((supported: boolean) => {
          if (!cancelled) setWebXrSupported(Boolean(supported));
        })
        .catch(() => {
          if (!cancelled) setWebXrSupported(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !configuredScene) {
      setDynamicUsdzUrl('');
      return;
    }
    let cancelled = false;
    let createdUrl = '';
    setExportingUsdz(true);
    import('../utils/usdzExport')
      .then(({ exportSceneToUsdzUrl }) => exportSceneToUsdzUrl(configuredScene))
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setDynamicUsdzUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setDynamicUsdzUrl('');
      })
      .finally(() => {
        if (!cancelled) setExportingUsdz(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, configuredScene]);

  if (!open) return null;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);

  const pageUrl = shareUrl || window.location.href;
  const absoluteGlbUrl = asset?.url
    ? new URL(asset.url, window.location.origin).toString()
    : '';
  const usdzUrl = dynamicUsdzUrl || asset?.usdzUrl || '';
  const isConfiguredUsdz = Boolean(dynamicUsdzUrl);
  const androidIntentUrl = absoluteGlbUrl
    ? `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(
        absoluteGlbUrl,
      )}&mode=ar_preferred&title=${encodeURIComponent(productName)}#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;end;`
    : '';
  const qrSrc = `/api/public/qr?url=${encodeURIComponent(pageUrl)}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(pageUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ar-modal-title"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 sm:p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Smartphone className="w-5 h-5 shrink-0" style={{ color: accentColor }} />
            <h2 id="ar-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
              View in Augmented Reality
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-1 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-600">
          Place <strong>{productName}</strong> directly in your physical space on a compatible iOS
          or Android device.
        </p>

        {webXrSupported && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>WebXR immersive-ar is supported on this browser/device.</span>
          </div>
        )}

        <div className="space-y-2.5">
          {exportingUsdz && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Preparing live configured USDZ model for iOS Quick Look...
            </div>
          )}

          {usdzUrl && (!isAndroid || isIOS) && (
            <a
              href={usdzUrl}
              rel="ar"
              download={isConfiguredUsdz ? `${productName.replace(/\s+/g, '_')}.usdz` : undefined}
              className="flex items-center justify-center gap-2 w-full text-center py-2.5 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
            >
              <img src={TRANSPARENT_AR_IMG} alt="" className="w-1 h-1 opacity-0" />
              <span>
                {isConfiguredUsdz
                  ? 'Launch iOS Quick Look (Live Configured USDZ)'
                  : 'Launch iOS Quick Look (USDZ)'}
              </span>
            </a>
          )}

          {!usdzUrl && !exportingUsdz && isIOS && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              iOS USDZ model is not yet generated for this asset.
            </div>
          )}

          {androidIntentUrl && (!isIOS || isAndroid) && (
            <a
              href={androidIntentUrl}
              className="block w-full text-center py-2.5 px-4 rounded-xl border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50"
            >
              Launch Android Scene Viewer (GLB)
            </a>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={qrSrc}
              alt="Scan QR code to open on mobile"
              className="w-24 h-24 rounded-lg border border-slate-200 bg-white shrink-0"
            />
            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-semibold text-slate-800">Scan to open on mobile</div>
              <div>
                Preserves your exact dimensions, finishes, and selections via shareable link.
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              aria-label="Mobile AR handoff URL"
              value={pageUrl}
              className="min-w-0 flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold shrink-0 whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
