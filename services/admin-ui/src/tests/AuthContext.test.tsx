import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import apiClient from '../src/api/apiClient';
import MockAdapter from 'axios-mock-adapter';
import { User, SignInResponse } from '../src/types/auth';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const TestComponent = () => {
  const { user, signIn, signOut } = useAuth();
  return (
    <div>
      {user && <div data-testid="user-name">{user.name}</div>}
      <button onClick={() => signIn({ email: 'test@test.com', password: 'password' })}>Sign In</button>
      <button onClick={() => signOut()}>Sign Out</button>
    </div>
  );
};

describe('AuthContext', () => {
  let mock: any;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
  });

  afterEach(() => {
    mock.reset();
  });

  it('should sign in a user and update the context', async () => {
    const user: User = { id: '1', email: 'test@test.com', name: 'Test User', roles: [] };
    const signInResponse: SignInResponse = { user, tokens: { accessToken: 'test-token', refreshToken: 'test-refresh' } };
    
    // Mock the apiClient's post method for both refresh and signin
    const postSpy = jest.spyOn(apiClient, 'post').mockImplementation(async (url) => {
      if (url === '/auth/refresh') {
        return Promise.reject(new Error('No session'));
      }
      if (url === '/auth/signin') {
        return Promise.resolve({ data: signInResponse });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    // Wait for the component to finish its initial loading state
    await screen.findByText('Sign In');

    // Click the sign-in button
    await act(async () => {
      screen.getByText('Sign In').click();
    });

    // Wait for the user's name to appear in the document
    expect(await screen.findByTestId('user-name')).toHaveTextContent('Test User');

    postSpy.mockRestore();
  });
});