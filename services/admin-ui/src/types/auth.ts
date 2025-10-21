export interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  organizations: any[];
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  signIn: (credentials: any) => Promise<{ user: User }>;
  signUp: (details: any) => Promise<void>;
  signOut: () => void;
  restoreSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loading: boolean;
}