import axios from 'axios';

const API_BASE_URL = '/api';

let accessToken: string | null = null;
let isRefreshing = false;
let failedQueue: Array<{ resolve: (val: any) => void; reject: (err: any) => void }> = [];
const authFailureListeners = new Set<() => void>();

export const onAuthFailure = (cb: () => void): (() => void) => {
  authFailureListeners.add(cb);
  return () => {
    authFailureListeners.delete(cb);
  };
};

const notifyAuthFailure = () => {
  authFailureListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
};

export const getPreviewOrigin = (): string => {
  const configured = (globalThis as any).__TRIAD_PREVIEW_ORIGIN__ as string | undefined;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return window.location.origin;
  }
  return 'http://localhost:3001';
};

export const getLicensingEmail = (): string => {
  const configured = (globalThis as any).__TRIAD_LICENSING_EMAIL__ as string | undefined;
  if (configured && configured.trim()) {
    return configured.trim();
  }
  return 'adamvsk.b@gmail.com';
};

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const getCsrfToken = () => {
  const csrfCookie = document.cookie
    .split('; ')
    .find((row) => row.startsWith('csrfToken='));
  return csrfCookie ? csrfCookie.slice('csrfToken='.length) : '';
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

apiClient.interceptors.request.use(
  (config) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    if (config.url === '/auth/refresh' || config.url === '/auth/logout') {
      config.headers['x-csrf-token'] = getCsrfToken();
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh') &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/mfa/verify')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = 'Bearer ' + token;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await apiClient.post('/auth/refresh');
        const newAccessToken = data.accessToken;
        setAccessToken(newAccessToken);
        processQueue(null, newAccessToken);
        originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError as Error, null);
        setAccessToken(null);
        notifyAuthFailure();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const joinOrganization = (invitationCode: string) => {
  return apiClient.post('/org/join', { invitationCode });
};

export const createOrganization = (name: string) => {
  return apiClient.post('/org', { name });
};

// Organization & Team
export const updateOrganization = (
  orgId: string,
  payload: { name?: string; webhookUrl?: string },
) => apiClient.patch(`/org/${orgId}`, payload);

export const listOrgMembers = (orgId: string) =>
  apiClient.get(`/org/${orgId}/members`);

export const updateOrgMemberRole = (orgId: string, memberId: string, role: string) =>
  apiClient.patch(`/org/${orgId}/members/${memberId}`, { role });

export const removeOrgMember = (orgId: string, memberId: string) =>
  apiClient.delete(`/org/${orgId}/members/${memberId}`);

export const listOrgInvitations = (orgId: string) =>
  apiClient.get(`/org/${orgId}/invitations`);

export const createOrgInvitation = (orgId: string, email: string, role: string) =>
  apiClient.post(`/org/${orgId}/invitations`, { email, role });

// Configurators
export const listConfigs = (orgId: string) =>
  apiClient.get(`/org/${orgId}/configs`);

export const getConfig = (orgId: string, configId: string) =>
  apiClient.get(`/org/${orgId}/configs/${configId}`);

export const createConfig = (
  orgId: string,
  payload: { name: string; slug?: string; jsonConfig: Record<string, any> },
) => apiClient.post(`/org/${orgId}/configs`, payload);

export const createPergolaTemplate = (orgId: string, name?: string) =>
  apiClient.post(`/org/${orgId}/configs/template/pergola`, { name });

export const updateConfig = (
  orgId: string,
  configId: string,
  payload: { name?: string; slug?: string; jsonConfig?: Record<string, any> },
) => apiClient.patch(`/org/${orgId}/configs/${configId}`, payload);

export const publishConfig = (orgId: string, configId: string) =>
  apiClient.post(`/org/${orgId}/configs/${configId}/publish`);

export const unpublishConfig = (orgId: string, configId: string) =>
  apiClient.post(`/org/${orgId}/configs/${configId}/unpublish`);

export const cloneConfig = (orgId: string, configId: string) =>
  apiClient.post(`/org/${orgId}/configs/${configId}/clone`);

export const listConfigVersions = (orgId: string, configId: string) =>
  apiClient.get(`/org/${orgId}/configs/${configId}/versions`);

export const rollbackConfigVersion = (orgId: string, configId: string, version: number) =>
  apiClient.post(`/org/${orgId}/configs/${configId}/rollback`, { version });

export const deleteConfig = (orgId: string, configId: string) =>
  apiClient.delete(`/org/${orgId}/configs/${configId}`);

// Assets
export const listAssets = (orgId: string) =>
  apiClient.get(`/org/${orgId}/assets`);

export const uploadAsset = (
  orgId: string,
  file: File,
  onProgress?: (percent: number) => void,
) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient.post(`/org/${orgId}/assets/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: onProgress
      ? (evt) => {
          if (evt.total && evt.total > 0) {
            onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
          }
        }
      : undefined,
  });
};

export const deleteAsset = (orgId: string, assetId: string, force = false) =>
  apiClient.delete(
    `/org/${orgId}/assets/${assetId}${force ? '?force=true' : ''}`,
  );

// Domains
export const listDomains = (orgId: string) =>
  apiClient.get(`/org/${orgId}/domains`);

export const createDomain = (orgId: string, hostname: string, configId: string) =>
  apiClient.post(`/org/${orgId}/domains`, { hostname, configId });

export const verifyDomain = (orgId: string, domainId: string, devBypass = false) =>
  apiClient.post(`/org/${orgId}/domains/${domainId}/verify`, { devBypass });

export const deleteDomain = (orgId: string, domainId: string) =>
  apiClient.delete(`/org/${orgId}/domains/${domainId}`);

// Leads & Quotes
export const listLeads = (orgId: string) =>
  apiClient.get(`/org/${orgId}/leads`);

export const listQuotes = (orgId: string) =>
  apiClient.get(`/org/${orgId}/quotes`);

export const updateQuoteStatus = (orgId: string, quoteId: string, status: string) =>
  apiClient.patch(`/org/${orgId}/quotes/${quoteId}`, { status });

export const downloadQuotePdf = (orgId: string, quoteId: string) =>
  apiClient.get(`/org/${orgId}/quotes/${quoteId}/pdf`, { responseType: 'blob' });

// Billing
export const getBillingOverview = (orgId: string) =>
  apiClient.get(`/org/${orgId}/billing`);

export const createCheckout = (orgId: string, plan: string) =>
  apiClient.post(`/org/${orgId}/billing/checkout`, { plan });

export const createBillingPortalSession = (orgId: string) =>
  apiClient.post(`/org/${orgId}/billing/portal`);

// Auth, Password Reset, Email Verification, API Keys & MFA
export const verifyMfa = (tempSessionId: string, code: string) =>
  apiClient.post('/auth/mfa/verify', { tempSessionId, code });
export const getMfaStatus = () => apiClient.get('/auth/mfa/status');
export const setupMfa = () => apiClient.post('/auth/mfa/setup');
export const confirmMfa = (code: string) =>
  apiClient.post('/auth/mfa/confirm', { code });
export const disableMfa = (code: string) =>
  apiClient.post('/auth/mfa/disable', { code });
export const requestPasswordReset = (email: string) =>
  apiClient.post('/auth/password-reset/request', { email });
export const confirmPasswordReset = (token: string, newPassword: string) =>
  apiClient.post('/auth/password-reset/confirm', { token, newPassword });
export const verifyEmail = (token: string) =>
  apiClient.post('/auth/verify', { token });
export const resendVerificationEmail = (email: string) =>
  apiClient.post('/auth/verify/resend', { email });

export const listApiKeys = () => apiClient.get('/auth/api-keys');
export const createApiKey = (name: string) =>
  apiClient.post('/auth/api-keys', { name });
export const revokeApiKey = (id: string) =>
  apiClient.delete(`/auth/api-keys/${id}`);

// Analytics, Audit, Webhooks & Enterprise SSO
export const getAnalyticsSummary = (orgId: string, days = 30) =>
  apiClient.get(`/org/${orgId}/analytics/summary`, { params: { days } });

export const listAuditLogs = (orgId: string) =>
  apiClient.get(`/org/${orgId}/audit-logs`);

export const rotateWebhookSecret = (orgId: string) =>
  apiClient.post(`/org/${orgId}/webhook-secret/rotate`);

export const getSsoConfig = (orgId: string) =>
  apiClient.get(`/org/${orgId}/sso`);

export const updateSsoConfig = (
  orgId: string,
  payload: {
    issuerUrl: string;
    clientId: string;
    clientSecret?: string;
    emailDomain?: string;
    enabled?: boolean;
  },
) => apiClient.put(`/org/${orgId}/sso`, payload);

export const discoverSso = (email: string) =>
  apiClient.get('/auth/sso/discover', { params: { email } });

export default apiClient;
