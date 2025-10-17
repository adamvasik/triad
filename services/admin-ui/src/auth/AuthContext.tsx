import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import apiClient, { setAccessToken } from '../api/apiClient';
import { User, AuthContextType, SignInResponse, SignUpResponse, RefreshResponse } from '../types/auth';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const { data } = await apiClient.post<RefreshResponse>('/auth/refresh');
        setUser(data.user);
        setAccessToken(data.tokens.accessToken);
      } catch (error) {
        console.log('No active session to restore.');
        setUser(null);
        setAccessToken(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const signIn = async (credentials: any) => {
    const { data } = await apiClient.post<SignInResponse>('/auth/signin', credentials);
    setUser(data.user);
    setAccessToken(data.tokens.accessToken);
  };

  const signUp = async (details: any) => {
    const { data } = await apiClient.post<SignUpResponse>('/auth/signup', details);
    setUser(data.user);
    setAccessToken(data.tokens.accessToken);
  };

  const signOut = () => {
    // In a real app, you would also call a '/auth/signout' endpoint
    // to invalidate the refresh token on the server.
    setUser(null);
    setAccessToken(null);
  };

  const value = {
    user,
    isAuthenticated: !!user,
    signIn,
    signUp,
    signOut,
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