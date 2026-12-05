import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback,
  ReactNode,
} from 'react';
import apiClient, {
  onAuthFailure,
  setAccessToken,
  verifyMfa,
} from '../api/apiClient';
import { User, AuthContextType, OrganizationSummary } from '../types/auth';
import { useNavigate } from 'react-router-dom';

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const ACTIVE_ORG_STORAGE_KEY = 'triad_active_org_id';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const activeOrgIdRef = useRef<string | null>(activeOrgId);
  const [loading, setLoading] = useState(true);
  const restorePromiseRef = useRef<Promise<void> | null>(null);
  const navigate = useNavigate();

  const syncActiveOrg = useCallback((userData: User | null) => {
    const orgs = userData?.organizations || [];
    if (orgs.length === 0) {
      activeOrgIdRef.current = null;
      setActiveOrgId(null);
      return;
    }
    const currentId = activeOrgIdRef.current;
    const stillValid = currentId && orgs.some((o) => o.id === currentId);
    const chosenId = stillValid ? currentId : orgs[0].id;
    activeOrgIdRef.current = chosenId;
    setActiveOrgId(chosenId);
    try {
      localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, chosenId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleAuthSuccess = useCallback(
    (userData: User, accessToken: string) => {
      setUser(userData);
      setAccessToken(accessToken);
      syncActiveOrg(userData);
    },
    [syncActiveOrg],
  );

  const handleAuthFailure = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    activeOrgIdRef.current = null;
    setActiveOrgId(null);
  }, []);

  const restoreSession = useCallback(async () => {
    if (restorePromiseRef.current) {
      return restorePromiseRef.current;
    }

    const promise = (async () => {
      setLoading(true);
      try {
        const { data: refreshData } = await apiClient.post('/auth/refresh');
        if (refreshData?.accessToken) {
          setAccessToken(refreshData.accessToken);
          const { data: meData } = await apiClient.get('/auth/me');
          handleAuthSuccess(meData.user, refreshData.accessToken);
        } else {
          handleAuthFailure();
        }
      } catch {
        handleAuthFailure();
      } finally {
        setLoading(false);
        restorePromiseRef.current = null;
      }
    })();

    restorePromiseRef.current = promise;
    return promise;
  }, [handleAuthFailure, handleAuthSuccess]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    const unsubscribe = onAuthFailure?.(handleAuthFailure);
    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [handleAuthFailure]);

  const signIn = async (credentials: any) => {
    const { data } = await apiClient.post('/auth/login', credentials);
    if (!data.mfaRequired && data.accessToken && data.user) {
      handleAuthSuccess(data.user, data.accessToken);
    }
    return data;
  };

  const completeMfaSignIn = async (tempSessionId: string, code: string) => {
    const { data } = await verifyMfa(tempSessionId, code);
    handleAuthSuccess(data.user, data.accessToken);
    return data;
  };

  const signUp = async (details: any) => {
    await apiClient.post('/auth/signup', details);
  };

  const signOut = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore logout error
    } finally {
      handleAuthFailure();
      navigate('/sign-in');
    }
  };

  const refreshUser = async () => {
    try {
      const { data } = await apiClient.get('/auth/me');
      setUser(data.user);
      syncActiveOrg(data.user);
    } catch {
      // ignore
    }
  };

  const setActiveOrg = (orgId: string) => {
    activeOrgIdRef.current = orgId;
    setActiveOrgId(orgId);
    try {
      localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
    } catch {
      // ignore
    }
  };

  const organizations: OrganizationSummary[] = user?.organizations || [];
  const activeOrg =
    organizations.find((o) => o.id === activeOrgId) || organizations[0] || null;

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    organizations,
    activeOrg,
    setActiveOrg,
    signIn,
    completeMfaSignIn,
    signUp,
    signOut,
    restoreSession,
    refreshUser,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
