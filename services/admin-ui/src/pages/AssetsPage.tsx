import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  Copy,
  FileImage,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { deleteAsset, listAssets, uploadAsset } from '../api/apiClient';

interface AssetRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  usdzKey?: string | null;
  previewUrl?: string | null;
  createdAt: string;
}

const isTextureAsset = (asset: AssetRecord) =>
  asset.mimeType?.startsWith('image/') ||
  /\.(png|jpe?g|webp|ktx2)$/i.test(asset.filename || '');

const buildThumbnailUrl = (previewUrl?: string | null) => {
  if (!previewUrl) return '';
  if (previewUrl.includes('/file?')) {
    return previewUrl.replace('/file?', '/file?variant=thumbnail&');
  }
  return previewUrl.includes('?')
    ? `${previewUrl}&variant=thumbnail`
    : `${previewUrl}?variant=thumbnail`;
};

const AssetsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const canUpload = activeOrg?.role !== 'BILLING';
  const canDelete =
    activeOrg?.role === 'OWNER' || activeOrg?.role === 'ADMIN';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'MODEL' | 'TEXTURE'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  const loadAssets = async () => {
    if (!activeOrg) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await listAssets(activeOrg.id);
      setAssets(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load asset library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, [activeOrg?.id]);

  const handleUploadFile = async (file: File) => {
    if (!activeOrg || !canUpload) return;
    setUploading(true);
    setUploadPercent(0);
    setError('');
    try {
      await uploadAsset(activeOrg.id, file, setUploadPercent);
      await loadAssets();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Asset upload failed.');
    } finally {
      setUploading(false);
      setUploadPercent(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCopyUrl = (asset: AssetRecord) => {
    const rawUrl = asset.previewUrl || `/api/public/assets/${asset.id}/file`;
    const absolute = rawUrl.startsWith('http')
      ? rawUrl
      : `${window.location.origin}${rawUrl}`;
    navigator.clipboard?.writeText(absolute);
    setCopiedId(asset.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDelete = async (asset: AssetRecord) => {
    if (!activeOrg || !canDelete) return;
    if (!confirm(`Delete asset "${asset.filename}"?`)) return;
    setError('');
    try {
      await deleteAsset(activeOrg.id, asset.id);
      await loadAssets();
    } catch (err: any) {
      if (err.response?.status === 409) {
        const msg =
          err.response?.data?.message ||
          'This asset is currently referenced by one or more configurators.';
        if (confirm(`${msg}\n\nDelete anyway?`)) {
          try {
            await deleteAsset(activeOrg.id, asset.id, true);
            await loadAssets();
            return;
          } catch (forceErr: any) {
            setError(
              forceErr.response?.data?.message || 'Failed to delete asset.',
            );
            return;
          }
        }
        return;
      }
      setError(err.response?.data?.message || 'Failed to delete asset.');
    }
  };

  const filteredAssets = assets.filter((asset) => {
    const matchesSearch = asset.filename
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (typeFilter === 'MODEL') return !isTextureAsset(asset);
    if (typeFilter === 'TEXTURE') return isTextureAsset(asset);
    return true;
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">
            Asset Library
          </h1>
          <p className="text-sm text-neutral-500">
            Manage 3D models, USDZ conversions, and PBR textures for{' '}
            {activeOrg?.name || 'your workspace'}.
          </p>
        </div>

        {canUpload && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,.gltf,.usdz,.png,.jpg,.jpeg,.webp,.ktx2"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadFile(file);
              }}
            />
            <button
              type="button"
              disabled={uploading || !activeOrg}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploading ? `Uploading (${uploadPercent}%)...` : 'Upload Asset'}
            </button>
          </div>
        )}
      </div>

      {uploading && (
        <div className="bg-white p-4 rounded-xl border border-neutral-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-neutral-700">
            <span>Uploading 3D / texture asset...</span>
            <span>{uploadPercent}%</span>
          </div>
          <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-neutral-200">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search assets by filename..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-neutral-300 rounded-lg text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(['ALL', 'MODEL', 'TEXTURE'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                typeFilter === t
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
              }`}
            >
              {t === 'ALL' ? 'All' : t === 'MODEL' ? '3D Models' : 'Textures'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white p-8 rounded-xl border border-neutral-200 text-center text-sm text-neutral-500">
          Loading assets...
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-neutral-200 text-center space-y-3">
          <FolderOpen className="w-10 h-10 text-neutral-300 mx-auto" />
          <p className="text-sm text-neutral-500">
            {assets.length === 0
              ? 'No assets uploaded yet. Upload GLB, glTF, USDZ, or texture files to reuse across configurators.'
              : 'No assets match your search or filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const texture = isTextureAsset(asset);
            const thumbUrl = buildThumbnailUrl(asset.previewUrl);
            const showThumb = Boolean(thumbUrl) && !failedThumbIds[asset.id];
            const sizeMb = (Number(asset.sizeBytes || 0) / (1024 * 1024)).toFixed(2);
            const statusClass =
              asset.status === 'READY'
                ? 'bg-green-100 text-green-800'
                : asset.status === 'FAILED'
                  ? 'bg-red-100 text-red-800'
                  : 'bg-amber-100 text-amber-800';

            return (
              <div
                key={asset.id}
                className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="h-40 bg-neutral-100 flex items-center justify-center relative overflow-hidden">
                  {showThumb ? (
                    <img
                      src={thumbUrl}
                      alt={asset.filename}
                      className="w-full h-full object-contain"
                      onError={() =>
                        setFailedThumbIds((prev) => ({
                          ...prev,
                          [asset.id]: true,
                        }))
                      }
                    />
                  ) : texture ? (
                    <FileImage className="w-10 h-10 text-neutral-400" />
                  ) : (
                    <Box className="w-10 h-10 text-neutral-400" />
                  )}
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    {asset.usdzKey && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800">
                        USDZ
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusClass}`}
                    >
                      {asset.status}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="min-w-0">
                    <div
                      className="font-semibold text-sm text-neutral-900 truncate"
                      title={asset.filename}
                    >
                      {asset.filename}
                    </div>
                    <div className="text-xs text-neutral-500 mt-1">
                      {sizeMb} MB • {new Date(asset.createdAt).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(asset)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium"
                    >
                      {copiedId === asset.id ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === asset.id ? 'Copied' : 'Copy URL'}
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(asset)}
                        title="Delete asset"
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-error hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AssetsPage;
