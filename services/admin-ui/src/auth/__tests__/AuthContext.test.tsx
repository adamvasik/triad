import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '../AuthContext';
import apiClient from '../../api/apiClient';
import { BrowserRouter } from 'react-router-dom';

jest.mock('../../api/apiClient');

const mockApiClient = apiClient as jest.Mocked<typeof apiClient>;

const TestComponent = () => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <div>Loading...</div>;
  return (
    <div>
      <span>Authenticated: {isAuthenticated.toString()}</span>
      <span>User: {user ? user.email : 'null'}</span>
    </div>
  );
};

describe('AuthContext', () => {
  it('should restore session successfully', async () => {
    mockApiClient.post.mockResolvedValueOnce({ data: { accessToken: 'test-token' } });
    mockApiClient.get.mockResolvedValueOnce({ data: { user: { email: 'test@example.com' } } });

    const { getByText } = render(
      <BrowserRouter>
        <AuthProvider>
          <TestComponent />
        </AuthProvider>
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(getByText('Authenticated: true')).toBeInTheDocument();
      expect(getByText('User: test@example.com')).toBeInTheDocument();
    });
  });

  it('should handle session restore failure', async () => {
    mockApiClient.post.mockRejectedValueOnce(new Error('No session'));

    const { getByText } = render(
      <BrowserRouter>
        <AuthProvider>
          <TestComponent />
        </AuthProvider>
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(getByText('Authenticated: false')).toBeInTheDocument();
      expect(getByText('User: null')).toBeInTheDocument();
    });
  });
});