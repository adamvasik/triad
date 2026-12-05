import React, { useEffect, useState } from 'react';
import {
  Globe,
  Users,
  Shield,
  Trash2,
  CheckCircle,
  Key,
  ClipboardList,
  RefreshCw,
  Building2,
  Copy,
  Check,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  updateOrganization,
  listOrgMembers,
  updateOrgMemberRole,
  removeOrgMember,
  listOrgInvitations,
  createOrgInvitation,
  listDomains,
  createDomain,
  verifyDomain,
  deleteDomain,
  listConfigs,
  listApiKeys,
  createApiKey,
  revokeApiKey,
  getMfaStatus,
  setupMfa,
  confirmMfa,
  disableMfa,
  listAuditLogs,
  rotateWebhookSecret,
  getSsoConfig,
  updateSsoConfig,
} from '../api/apiClient';

const AccountSettingsPage: React.FC = () => {
  const { activeOrg, refreshUser } = useAuth();
  const [tab, setTab] = useState<'domains' | 'team' | 'security' | 'audit'>('domains');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isOrgAdmin =
    activeOrg?.role === 'OWNER' || activeOrg?.role === 'ADMIN';
  const isOrgOwner = activeOrg?.role === 'OWNER';

  // Team & org state
  const [orgName, setOrgName] = useState(activeOrg?.name || '');
  const [webhookUrl, setWebhookUrl] = useState(activeOrg?.webhookUrl || '');
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');

  // Domains state
  const [domains, setDomains] = useState<any[]>([]);
  const [configs, setConfigs] = useState<any[]>([]);
  const [newHostname, setNewHostname] = useState('');
  const [newDomainConfigId, setNewDomainConfigId] = useState('');
  const [devBypass, setDevBypass] = useState(false);

  // Security state
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdRawKey, setCreatedRawKey] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaQr, setMfaQr] = useState('');
  const [mfaManualKey, setMfaManualKey] = useState('');
  const [mfaBackupCodes, setMfaBackupCodes] = useState<string[]>([]);
  const [mfaCode, setMfaCode] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');

  // Audit, webhook secret rotation & Enterprise SSO state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [rotatedWebhookSecret, setRotatedWebhookSecret] = useState('');
  const [copiedWebhookSecret, setCopiedWebhookSecret] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [ssoAvailable, setSsoAvailable] = useState(false);
  const [ssoIssuerUrl, setSsoIssuerUrl] = useState('');
  const [ssoClientId, setSsoClientId] = useState('');
  const [ssoClientSecret, setSsoClientSecret] = useState('');
  const [ssoHasClientSecret, setSsoHasClientSecret] = useState(false);
  const [ssoEmailDomain, setSsoEmailDomain] = useState('');
  const [ssoEnabled, setSsoEnabled] = useState(false);
  const [savingSso, setSavingSso] = useState(false);

  useEffect(() => {
    setOrgName(activeOrg?.name || '');
    setWebhookUrl(activeOrg?.webhookUrl || '');
    setRotatedWebhookSecret('');
    loadAll();
  }, [activeOrg?.id]);

  const loadAll = async () => {
    if (!activeOrg) return;
    setError('');
    try {
      const [mRes, iRes, dRes, cRes, kRes, mfaRes, auditRes, ssoRes] =
        await Promise.all([
          listOrgMembers(activeOrg.id).catch(() => ({ data: [] })),
          listOrgInvitations(activeOrg.id).catch(() => ({ data: [] })),
          listDomains(activeOrg.id),
          listConfigs(activeOrg.id),
          listApiKeys(),
          getMfaStatus().catch(() => ({ data: { enabled: false } })),
          isOrgAdmin
            ? listAuditLogs(activeOrg.id).catch(() => ({ data: [] }))
            : Promise.resolve({ data: [] }),
          isOrgAdmin
            ? getSsoConfig(activeOrg.id).catch(() => ({ data: null }))
            : Promise.resolve({ data: null }),
        ]);
      setMembers(mRes.data || []);
      setInvitations(iRes.data || []);
      setDomains(dRes.data || []);
      const cfgList = cRes.data || [];
      setConfigs(cfgList);
      if (cfgList.length > 0 && !newDomainConfigId) {
        setNewDomainConfigId(cfgList[0].id);
      }
      setApiKeys(kRes.data?.keys || []);
      setMfaEnabled(Boolean(mfaRes.data?.enabled));
      setAuditLogs(Array.isArray(auditRes.data) ? auditRes.data : []);
      if (ssoRes.data) {
        setSsoAvailable(Boolean(ssoRes.data.ssoAvailable));
        setSsoIssuerUrl(ssoRes.data.issuerUrl || '');
        setSsoClientId(ssoRes.data.clientId || '');
        setSsoHasClientSecret(Boolean(ssoRes.data.hasClientSecret));
        setSsoEmailDomain(ssoRes.data.emailDomain || '');
        setSsoEnabled(Boolean(ssoRes.data.enabled));
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load settings.');
    }
  };

  const handleRotateWebhookSecret = async () => {
    if (!activeOrg || !isOrgAdmin) return;
    if (
      !confirm(
        'Rotate your HMAC webhook signing secret? Any receiver checking the old secret will reject requests until updated.',
      )
    ) {
      return;
    }
    setError('');
    setMessage('');
    setRotatingSecret(true);
    try {
      const { data } = await rotateWebhookSecret(activeOrg.id);
      setRotatedWebhookSecret(data?.webhookSecret || '');
      setMessage('Webhook signing secret rotated. Copy and store it now.');
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to rotate webhook secret.',
      );
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !isOrgAdmin) return;
    setError('');
    setMessage('');
    setSavingSso(true);
    try {
      const { data } = await updateSsoConfig(activeOrg.id, {
        issuerUrl: ssoIssuerUrl.trim(),
        clientId: ssoClientId.trim(),
        clientSecret: ssoClientSecret.trim() || undefined,
        emailDomain: ssoEmailDomain.trim() || undefined,
        enabled: ssoEnabled,
      });
      setSsoClientSecret('');
      setSsoHasClientSecret(Boolean(data?.hasClientSecret || ssoHasClientSecret));
      setSsoEnabled(Boolean(data?.enabled));
      setMessage('Enterprise OIDC SSO configuration saved.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save SSO config.');
    } finally {
      setSavingSso(false);
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !isOrgAdmin) return;
    setMessage('');
    setError('');
    try {
      await updateOrganization(activeOrg.id, { name: orgName, webhookUrl });
      await refreshUser();
      setMessage('Organization settings updated.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update organization.');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !isOrgAdmin) return;
    setError('');
    setMessage('');
    try {
      await createOrgInvitation(activeOrg.id, inviteEmail, inviteRole);
      setInviteEmail('');
      await loadAll();
      setMessage('Invitation sent to the user via email.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create invitation.');
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !newDomainConfigId || !isOrgAdmin) return;
    setError('');
    setMessage('');
    try {
      await createDomain(activeOrg.id, newHostname, newDomainConfigId);
      setNewHostname('');
      await loadAll();
      setMessage('Domain added. Follow the DNS instructions below to verify.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to add domain.');
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    if (!activeOrg || !isOrgAdmin) return;
    setError('');
    setMessage('');
    try {
      await verifyDomain(activeOrg.id, domainId, devBypass);
      await loadAll();
      setMessage('Domain verified and TLS provisioned!');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Verification failed.');
    }
  };

  const handleDeleteDomain = async (domainId: string) => {
    if (!activeOrg || !isOrgAdmin || !confirm('Remove this custom domain?')) return;
    setError('');
    try {
      await deleteDomain(activeOrg.id, domainId);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete domain.');
    }
  };

  const handleUpdateRole = async (userId: string, role: string) => {
    if (!activeOrg || !isOrgAdmin) return;
    setError('');
    try {
      await updateOrgMemberRole(activeOrg.id, userId, role);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update member role.');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!activeOrg || !isOrgAdmin || !confirm('Remove this member from the workspace?')) return;
    setError('');
    try {
      await removeOrgMember(activeOrg.id, userId);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await createApiKey(newKeyName);
      setCreatedRawKey(data.key);
      setNewKeyName('');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create API key.');
    }
  };

  const handleRevokeApiKey = async (id: string) => {
    if (!confirm('Revoke this API key? Any integrations using it will stop working.')) return;
    setError('');
    try {
      await revokeApiKey(id);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to revoke API key.');
    }
  };

  const handleSetupMfa = async () => {
    setError('');
    setMessage('');
    setMfaBackupCodes([]);
    try {
      const { data } = await setupMfa();
      setMfaQr(data.qrCodeDataUrl);
      setMfaManualKey(data.manualEntryKey || '');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to initiate MFA setup.');
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await confirmMfa(mfaCode.trim());
      setMfaQr('');
      setMfaManualKey('');
      setMfaCode('');
      setMfaEnabled(true);
      setMfaBackupCodes(Array.isArray(data?.backupCodes) ? data.backupCodes : []);
      setMessage('MFA enabled for your account. Save your recovery codes below.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid MFA code.');
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await disableMfa(disableMfaCode.trim());
      setDisableMfaCode('');
      setMfaBackupCodes([]);
      setMfaEnabled(false);
      setMessage('MFA disabled for your account.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid MFA code.');
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">
          Domains, Team & Security
        </h1>
        <p className="text-sm text-neutral-500">
          Connect custom storefronts, manage team access, webhooks, API keys, and MFA.
        </p>
      </div>

      <div className="flex gap-1 sm:gap-2 border-b border-neutral-200 overflow-x-auto scrollbar-none">
        {[
          { id: 'domains', label: 'Custom Domains', icon: Globe },
          { id: 'team', label: 'Team & Webhooks', icon: Users },
          { id: 'security', label: 'API Keys & MFA', icon: Shield },
          ...(isOrgAdmin
            ? [{ id: 'audit', label: 'Audit Log', icon: ClipboardList }]
            : []),
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as any)}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap shrink-0 ${
              tab === id
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error}
        </div>
      )}

      {tab === 'domains' && (
        <div className="space-y-6">
          {isOrgAdmin ? (
            <>
              <form
                onSubmit={handleAddDomain}
                className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 flex flex-wrap gap-3 items-end"
              >
                <div className="min-w-0 w-full sm:flex-1 sm:min-w-[200px]">
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Custom Hostname
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="configurator.example.com"
                    value={newHostname}
                    onChange={(e) => setNewHostname(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="w-full sm:w-60">
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Target Configurator
                  </label>
                  <select
                    value={newDomainConfigId}
                    onChange={(e) => setNewDomainConfigId(e.target.value)}
                    required
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {configs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={!newDomainConfigId}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
                >
                  Add Domain
                </button>
              </form>

              {import.meta.env.DEV && (
                <div className="flex items-center gap-2 text-xs text-neutral-600">
                  <input
                    id="devBypass"
                    type="checkbox"
                    checked={devBypass}
                    onChange={(e) => setDevBypass(e.target.checked)}
                  />
                  <label htmlFor="devBypass">
                    Allow local development verification bypass (for <code>.localhost</code> or staging)
                  </label>
                </div>
              )}
            </>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Only organization Owners and Admins can add, verify, or remove custom domains.
            </div>
          )}

          <div className="space-y-4">
            {domains.map((dom) => (
              <div
                key={dom.id}
                className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-neutral-900 break-all">{dom.hostname}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          dom.verificationStatus === 'VERIFIED'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        DNS: {dom.verificationStatus}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          dom.tlsStatus === 'ISSUED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        TLS: {dom.tlsStatus}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-500 mt-1">
                      Serves configurator: <strong>{dom.config?.name}</strong>
                    </div>
                  </div>
                  {isOrgAdmin && (
                    <div className="flex items-center gap-2">
                      {dom.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => handleVerifyDomain(dom.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-white text-xs font-semibold"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Verify Domain
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDomain(dom.id)}
                        className="p-1.5 rounded text-neutral-400 hover:text-error"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
                {dom.dnsInstructions && dom.verificationStatus !== 'VERIFIED' && (
                  <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs font-mono space-y-1 break-all overflow-x-auto">
                    <div>
                      TXT Host: <strong>{dom.dnsInstructions.txtHost}</strong>
                    </div>
                    <div>
                      TXT Value: <strong>{dom.dnsInstructions.txtValue}</strong>
                    </div>
                    <div>
                      CNAME: {dom.dnsInstructions.cnameHost} → {dom.dnsInstructions.cnameTarget}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-6">
          {isOrgAdmin ? (
            <>
              <form
                onSubmit={handleSaveOrg}
                className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4"
              >
                <h2 className="font-heading font-semibold text-neutral-900">
                  Organization & Webhook
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Organization Name
                    </label>
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Quote Webhook URL (optional)
                    </label>
                    <input
                      type="url"
                      placeholder="https://crm.example.com/webhooks/triad"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold"
                  >
                    Save Workspace Settings
                  </button>
                  <button
                    type="button"
                    disabled={rotatingSecret}
                    onClick={handleRotateWebhookSecret}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-sm font-medium disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {rotatingSecret
                      ? 'Rotating Secret...'
                      : 'Rotate Webhook Signing Secret'}
                  </button>
                </div>

                {rotatedWebhookSecret && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-2">
                    <div className="font-semibold text-amber-900">
                      New HMAC-SHA256 Signing Secret (shown once):
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono break-all bg-white px-2 py-1 rounded border border-amber-200">
                        {rotatedWebhookSecret}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(rotatedWebhookSecret);
                          setCopiedWebhookSecret(true);
                          setTimeout(() => setCopiedWebhookSecret(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-medium"
                      >
                        {copiedWebhookSecret ? (
                          <Check className="w-3.5 h-3.5 text-success" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedWebhookSecret ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </form>

              <form
                onSubmit={handleInvite}
                className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 flex flex-wrap gap-3 items-end"
              >
                <div className="min-w-0 w-full sm:flex-1 sm:min-w-[200px]">
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Invite Member by Email
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full sm:w-auto border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="MEMBER">MEMBER</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="BILLING">BILLING</option>
                </select>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold"
                >
                  Send Invitation
                </button>
              </form>
            </>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Only organization Owners and Admins can invite members or modify workspace settings.
            </div>
          )}

          {invitations.length > 0 && (
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 space-y-2">
              <h3 className="text-sm font-semibold">Pending Invitations</h3>
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs bg-neutral-50 p-2.5 rounded border border-neutral-200"
                >
                  <span className="break-all min-w-0">
                    {inv.email} ({inv.role}) — Invitation sent via email
                  </span>
                  <span className="text-neutral-500 shrink-0">
                    Expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            <div className="px-4 sm:px-6 py-3 bg-neutral-50 border-b border-neutral-200 font-semibold text-sm">
              Team Members
            </div>
            <div className="divide-y divide-neutral-200">
              {members.map((m) => (
                <div key={m.id} className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium break-all">
                      {m.user?.firstName} {m.user?.lastName} ({m.user?.email})
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOrgAdmin && (m.role !== 'OWNER' || isOrgOwner) ? (
                      <>
                        <select
                          value={m.role}
                          onChange={(e) => handleUpdateRole(m.userId, e.target.value)}
                          className="border border-neutral-300 rounded px-2 py-1 text-xs bg-white"
                        >
                          {isOrgOwner && <option value="OWNER">OWNER</option>}
                          <option value="ADMIN">ADMIN</option>
                          <option value="MEMBER">MEMBER</option>
                          <option value="BILLING">BILLING</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.userId)}
                          className="p-1 text-neutral-400 hover:text-error"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">
                        {m.role}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-6">
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-primary" />
              <h2 className="font-heading font-semibold">API Keys</h2>
            </div>
            <form onSubmit={handleCreateApiKey} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                placeholder="CI/CD or ERP integration key"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="min-w-0 flex-1 border border-neutral-300 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold shrink-0"
              >
                Generate Key
              </button>
            </form>
            {createdRawKey && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-mono break-all overflow-x-auto">
                Copy this key now (shown once): <strong>{createdRawKey}</strong>
              </div>
            )}
            <div className="divide-y divide-neutral-200">
              {apiKeys.map((k) => (
                <div key={k.id} className="py-2 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">{k.name || k.id}</span>
                  <button
                    type="button"
                    onClick={() => handleRevokeApiKey(k.id)}
                    className="text-xs text-error hover:underline shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading font-semibold">Two-Factor Authentication (TOTP)</h2>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  mfaEnabled
                    ? 'bg-green-100 text-green-800'
                    : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {mfaEnabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            {mfaBackupCodes.length > 0 && (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-900">
                    One-time recovery codes (store safely — shown once)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(mfaBackupCodes.join('\n')).catch(() => undefined);
                    }}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Copy all
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-neutral-900">
                  {mfaBackupCodes.map((code) => (
                    <div key={code} className="bg-white px-2 py-1 rounded border border-amber-200 text-center">
                      {code}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {mfaEnabled ? (
              <form onSubmit={handleDisableMfa} className="space-y-3">
                <p className="text-xs text-neutral-600">
                  Enter a valid 6-digit authenticator code or recovery code to disable two-factor authentication.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={16}
                    minLength={6}
                    placeholder="6-digit or XXXX-XXXX"
                    value={disableMfaCode}
                    onChange={(e) => setDisableMfaCode(e.target.value)}
                    required
                    className="min-w-0 border border-neutral-300 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shrink-0"
                  >
                    Disable MFA
                  </button>
                </div>
              </form>
            ) : !mfaQr ? (
              <button
                type="button"
                onClick={handleSetupMfa}
                className="px-4 py-2 rounded-lg border border-neutral-300 text-sm font-medium hover:bg-neutral-50"
              >
                Setup Authenticator App
              </button>
            ) : (
              <form onSubmit={handleConfirmMfa} className="space-y-3">
                <img src={mfaQr} alt="MFA QR Code" className="w-40 h-40 border rounded" />
                {mfaManualKey && (
                  <div className="text-xs text-neutral-600 space-y-1">
                    <div>Can&apos;t scan? Enter this setup key manually:</div>
                    <code className="inline-block px-2 py-1 bg-neutral-100 rounded font-mono text-neutral-900 select-all">
                      {mfaManualKey}
                    </code>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    minLength={6}
                    placeholder="6-digit code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    required
                    className="min-w-0 border border-neutral-300 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold shrink-0"
                  >
                    Confirm MFA
                  </button>
                </div>
              </form>
            )}
          </div>

          {isOrgAdmin && (
            <form
              onSubmit={handleSaveSso}
              className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-primary" />
                  <h2 className="font-heading font-semibold">
                    Enterprise SSO (OIDC)
                  </h2>
                </div>
                {!ssoAvailable && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    Enterprise Plan Feature
                  </span>
                )}
              </div>

              {!ssoAvailable && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Enterprise OIDC SSO requires an Enterprise plan. Upgrade in
                  Billing & Plan before enabling SSO logins.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    OIDC Issuer URL
                  </label>
                  <input
                    type="url"
                    required
                    placeholder="https://accounts.google.com"
                    value={ssoIssuerUrl}
                    onChange={(e) => setSsoIssuerUrl(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Client ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="oidc-client-id"
                    value={ssoClientId}
                    onChange={(e) => setSsoClientId(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Client Secret
                  </label>
                  <input
                    type="password"
                    placeholder={
                      ssoHasClientSecret
                        ? '(configured — leave blank to keep)'
                        : 'Enter client secret'
                    }
                    value={ssoClientSecret}
                    onChange={(e) => setSsoClientSecret(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Email Domain (optional, for discovery)
                  </label>
                  <input
                    type="text"
                    placeholder="acme.com"
                    value={ssoEmailDomain}
                    onChange={(e) => setSsoEmailDomain(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-neutral-700">
                <input
                  type="checkbox"
                  checked={ssoEnabled}
                  onChange={(e) => setSsoEnabled(e.target.checked)}
                />
                <span>Enable Enterprise OIDC SSO for this organization</span>
              </label>

              <div>
                <button
                  type="submit"
                  disabled={savingSso}
                  className="px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingSso ? 'Saving...' : 'Save SSO Configuration'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'audit' && isOrgAdmin && (
        <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
            <div>
              <h2 className="font-heading font-semibold text-neutral-900">
                Organization Audit Log
              </h2>
              <p className="text-xs text-neutral-500">
                Security-sensitive configuration, team, asset, and billing changes.
              </p>
            </div>
            <span className="text-xs text-neutral-500">
              {auditLogs.length} entries
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              No audit log events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Target</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-neutral-50">
                      <td className="px-4 py-3 text-neutral-600 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-neutral-900">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-neutral-700">
                        {log.targetType}
                        {log.targetId ? ` (${log.targetId})` : ''}
                      </td>
                      <td className="px-4 py-3 font-mono text-neutral-600">
                        {log.actorUserId || 'system'}
                      </td>
                      <td className="px-4 py-3 font-mono text-neutral-500">
                        {log.ip || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AccountSettingsPage;
