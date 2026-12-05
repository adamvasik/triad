export interface OrganizationSummary {
  id: string;
  name: string;
  plan: 'TRIAL' | 'BASIC' | 'PRO' | 'ENTERPRISE';
  status: 'ACTIVE' | 'SUSPENDED' | 'IN_TRIAL' | 'ARCHIVED';
  role?: 'OWNER' | 'ADMIN' | 'MEMBER' | 'BILLING';
  webhookUrl?: string | null;
}

export interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  organizations: OrganizationSummary[];
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  organizations: OrganizationSummary[];
  activeOrg: OrganizationSummary | null;
  setActiveOrg: (orgId: string) => void;
  signIn: (credentials: any) => Promise<{ user?: User; mfaRequired?: boolean; tempSessionId?: string }>;
  completeMfaSignIn: (tempSessionId: string, code: string) => Promise<{ user: User }>;
  signUp: (details: any) => Promise<void>;
  signOut: () => void;
  restoreSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loading: boolean;
}
