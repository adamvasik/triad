import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import apiClient, { setAccessToken } from '../api/apiClient';
import { User, AuthContextType } from '../types/auth';
import { useNavigate } from 'react-router-dom';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const handleAuthSuccess = (userData: User, accessToken: string) => {
    setUser(userData);
    setAccessToken(accessToken);
  };

  const handleAuthFailure = () => {
    setUser(null);
    setAccessToken(null);
  };

  const restoreSession = async () => {
    setLoading(true);
    try {
      const { data: refreshData } = await apiClient.post('/auth/refresh');
      if (refreshData.accessToken) {
        setAccessToken(refreshData.accessToken);
        const { data: meData } = await apiClient.get('/auth/me');
        handleAuthSuccess(meData.user, refreshData.accessToken);
      } else {
        handleAuthFailure();
      }
    } catch (error) {
      handleAuthFailure();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    restoreSession();
  }, []);

  const signIn = async (credentials: any) => {
    const { data } = await apiClient.post('/auth/login', credentials);
    handleAuthSuccess(data.user, data.accessToken);
    return data;
  };

  const signUp = async (details: any) => {
    await apiClient.post('/auth/signup', details);
  };

  const signOut = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch (error) {
      console.error('Logout failed', error);
    } finally {
      handleAuthFailure();
      navigate('/signin');
    }
  };

  const refreshUser = async () => {
    try {
      const { data } = await apiClient.get('/auth/me');
      setUser(data.user);
    } catch (error) {
      console.error('Failed to refresh user', error);
    }
  };

  const value = {
    user,
    isAuthenticated: !!user,
    signIn,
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