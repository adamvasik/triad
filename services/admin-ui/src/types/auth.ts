export interface User {
  id: string;
  email: string;
  name: string;
  roles: string[];
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  signIn: (credentials: any) => Promise<void>;
  signUp: (details: any) => Promise<void>;
  signOut: () => void;
  loading: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SignInResponse {
  user: User;
  tokens: AuthTokens;
}

export interface SignUpResponse {
  user: User;
  tokens: AuthTokens;
}

export interface RefreshResponse {
  user: User;
  tokens: AuthTokens;
}