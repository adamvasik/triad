import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, Sparkles } from 'lucide-react';
import { TriadLogo } from '../components/TriadLogo';
import { EditorApp, AvailableAsset } from '@triad/editor-mvp';
import { Config } from '@triad/config';
import { useAuth } from '../auth/AuthContext';
import {
  listConfigs,
  getConfig,
  createConfig,
  updateConfig,
  publishConfig,
  listConfigVersions,
  rollbackConfigVersion,
  listAssets,
  uploadAsset,
  createPergolaTemplate,
  getPreviewOrigin,
} from '../api/apiClient';

interface StudioNotification {
  type: 'success' | 'error' | 'info';
  message: string;
}

const EditorPage: React.FC = () => {
  const { configId } = useParams<{ configId?: string }>();
  const navigate = useNavigate();
  const { activeOrg } = useAuth();

  const [configs, setConfigs] = useState<any[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [versions, setVersions] = useState<Array<{ id: string; version: number; createdAt: string }>>([]);
  const [assets, setAssets] = useState<AvailableAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorRevision, setEditorRevision] = useState(0);
  const [notification, setNotification] = useState<StudioNotification | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotification({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setNotification(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!activeOrg) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [cfgRes, assetRes] = await Promise.all([
          listConfigs(activeOrg.id),
          listAssets(activeOrg.id),
        ]);
        const list = cfgRes.data || [];
        setConfigs(list);
        setAssets(
          (assetRes.data || []).map((a: any) => ({
            ...a,
            url: a.previewUrl || a.url,
          })),
        );

        if (configId) {
          const { data } = await getConfig(activeOrg.id, configId);
          setSelectedRecord(data);
        } else if (list.length > 0) {
          setSelectedRecord(list[0]);
        } else {
          setSelectedRecord(null);
        }
      } catch (err: any) {
        showToast(err.response?.data?.message || 'Failed to load configurator', 'error');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [activeOrg?.id, configId]);

  useEffect(() => {
    if (!activeOrg?.id || !selectedRecord?.id) {
      setVersions([]);
      return;
    }
    listConfigVersions(activeOrg.id, selectedRecord.id)
      .then((res) => setVersions(res.data || []))
      .catch(() => setVersions([]));
  }, [activeOrg?.id, selectedRecord?.id, selectedRecord?.publishedAt]);

  const stripAssetPreviewTokens = (cfg: Config): Config => {
    if (!Array.isArray(cfg.assets)) return cfg;
    return {
      ...cfg,
      assets: cfg.assets.map((asset) => {
        if (typeof asset.url === 'string' && asset.url.includes('/api/public/assets/')) {
          const [cleanUrl] = asset.url.split('?');
          return { ...asset, url: cleanUrl };
        }
        return asset;
      }),
    };
  };

  const handleSave = async (updatedJson: Config) => {
    if (!activeOrg || !selectedRecord) return;
    setSaving(true);
    const cleanConfig = stripAssetPreviewTokens(updatedJson);
    try {
      const { data } = await updateConfig(activeOrg.id, selectedRecord.id, {
        name: cleanConfig.meta?.name || selectedRecord.name,
        jsonConfig: cleanConfig as any,
      });
      setSelectedRecord(data);
      setConfigs((prev) => prev.map((c) => (c.id === data.id ? data : c)));
      showToast('Draft saved', 'success');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to save draft', 'error');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (updatedJson: Config) => {
    if (!activeOrg || !selectedRecord) return;
    setSaving(true);
    const cleanConfig = stripAssetPreviewTokens(updatedJson);
    try {
      await updateConfig(activeOrg.id, selectedRecord.id, {
        name: cleanConfig.meta?.name || selectedRecord.name,
        jsonConfig: cleanConfig as any,
      });
      const { data } = await publishConfig(activeOrg.id, selectedRecord.id);
      setSelectedRecord(data);
      setConfigs((prev) => prev.map((c) => (c.id === data.id ? data : c)));
      const versionsRes = await listConfigVersions(activeOrg.id, data.id).catch(() => ({ data: [] }));
      setVersions(versionsRes.data || []);
      showToast('Published live!', 'success');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to publish', 'error');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (file: File): Promise<AvailableAsset> => {
    if (!activeOrg) throw new Error('No active organization');
    const { data } = await uploadAsset(activeOrg.id, file);
    const created: AvailableAsset = {
      id: data.id,
      fileName: data.fileName,
      url: data.previewUrl || data.url,
      assetType: data.assetType,
    };
    setAssets((prev) => [created, ...prev]);
    showToast(`Uploaded ${data.fileName}`, 'success');
    return created;
  };

  const handleCreateStarter = async () => {
    if (!activeOrg) return;
    setCreating(true);
    try {
      const { data } = await createPergolaTemplate(activeOrg.id);
      navigate(`/editor/${data.id}`);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to create Pergola template', 'error');
    } finally {
      setCreating(false);
    }
  };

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
      showToast(err.response?.data?.message || 'Failed to create configurator', 'error');
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-neutral-50">
        <div className="flex flex-col items-center gap-3 text-neutral-500 text-sm">
          <TriadLogo size="sm" />
          <div className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span>Loading 3D Studio...</span>
        </div>
      </div>
    );
  }

  if (!selectedRecord) {
    return (
      <div className="h-full overflow-y-auto flex items-center justify-center bg-neutral-50 p-4 sm:p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-neutral-200 shadow-sm p-5 sm:p-8 text-center space-y-4">
          <div className="flex justify-center">
            <TriadLogo size="sm" />
          </div>
          <h2 className="text-xl font-heading font-bold text-neutral-900">
            No Configurator Selected
          </h2>
          <p className="text-sm text-neutral-500">
            Create a configurator from the Pergola template or start with a blank canvas in 3D
            Studio.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateStarter}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              Create Pergola Configurator
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateBlank}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-sm font-medium disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Start Blank
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleRollback = async (version: number) => {
    if (!activeOrg || !selectedRecord) return;
    if (
      !window.confirm(
        `Restore configurator to published snapshot v${version}? Unsaved changes will be replaced.`,
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const { data } = await rollbackConfigVersion(activeOrg.id, selectedRecord.id, version);
      setSelectedRecord(data);
      setConfigs((prev) => prev.map((c) => (c.id === data.id ? data : c)));
      setEditorRevision((r) => r + 1);
      setEditorDirty(false);
      const versionsRes = await listConfigVersions(activeOrg.id, data.id).catch(() => ({ data: [] }));
      setVersions(versionsRes.data || []);
      showToast(`Restored snapshot v${version}`, 'success');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to rollback version', 'error');
    } finally {
      setSaving(false);
    }
  };

  const hasUnpublishedChanges = Boolean(
    selectedRecord?.status === 'PUBLISHED' &&
      selectedRecord?.publishedJsonConfig &&
      JSON.stringify(selectedRecord.jsonConfig) !==
        JSON.stringify(selectedRecord.publishedJsonConfig),
  );

  const configSwitcher = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <select
        aria-label="Switch Configurator"
        value={selectedRecord.id}
        onChange={(e) => {
          const nextId = e.target.value;
          if (
            editorDirty &&
            !window.confirm('You have unsaved changes. Discard them and switch configurators?')
          ) {
            return;
          }
          setEditorDirty(false);
          navigate(`/editor/${nextId}`);
        }}
        className="studio-select studio-config-switcher"
        style={{ width: 'auto', maxWidth: 'min(210px, 46vw)', fontWeight: 500 }}
      >
        {configs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} (v{c.version})
          </option>
        ))}
      </select>
      {versions.length > 1 && (
        <select
          aria-label="Rollback Published Version"
          value=""
          disabled={saving}
          onChange={(e) => {
            const ver = Number(e.target.value);
            if (Number.isInteger(ver) && ver > 0) {
              handleRollback(ver);
            }
          }}
          className="studio-select"
          style={{ width: 'auto', maxWidth: '140px', fontSize: '12px' }}
        >
          <option value="">History ({versions.length})</option>
          {versions.map((v) => (
            <option key={v.id} value={v.version}>
              Restore v{v.version}
            </option>
          ))}
        </select>
      )}
      {hasUnpublishedChanges && (
        <span
          style={{
            fontSize: '11px',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '9999px',
            backgroundColor: '#fef3c7',
            color: '#92400e',
          }}
        >
          Unpublished draft
        </span>
      )}
    </div>
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0">
        <EditorApp
          key={`${selectedRecord.id}-${editorRevision}`}
          height="100%"
          initialConfig={selectedRecord.jsonConfig}
          configStatus={selectedRecord.status}
          availableAssets={assets}
          saving={saving}
          onDirtyChange={setEditorDirty}
          onSave={handleSave}
          onPublish={handlePublish}
          onUploadAsset={handleUploadAsset}
          headerPrefix={configSwitcher}
          notification={notification}
          publicPreviewUrl={
            selectedRecord.status === 'PUBLISHED'
              ? `${getPreviewOrigin()}/?configId=${selectedRecord.id}`
              : undefined
          }
        />
      </div>
    </div>
  );
};

export default EditorPage;
