import React from 'react';
import { render, waitFor, fireEvent } from '@testing-library/react';
import { AuthProvider, useAuth } from '../AuthContext';
import apiClient from '../../api/apiClient';
import { BrowserRouter } from 'react-router-dom';

jest.mock('../../api/apiClient');

const mockApiClient = apiClient as jest.Mocked<typeof apiClient>;

const TestComponent = () => {
  const { isAuthenticated, user, loading, activeOrg, setActiveOrg } = useAuth();
  if (loading) return <div>Loading...</div>;
  return (
    <div>
      <span>Authenticated: {isAuthenticated.toString()}</span>
      <span>User: {user ? user.email : 'null'}</span>
      <span>ActiveOrg: {activeOrg ? activeOrg.id : 'none'}</span>
      <button type="button" onClick={() => setActiveOrg('org-2')}>
        SwitchOrg
      </button>
    </div>
  );
};

describe('AuthContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  it('should restore session successfully and switch orgs without re-triggering session restore', async () => {
    mockApiClient.post.mockResolvedValueOnce({ data: { accessToken: 'test-token' } });
    mockApiClient.get.mockResolvedValueOnce({
      data: {
        user: {
          email: 'test@example.com',
          organizations: [
            { id: 'org-1', name: 'Org One', plan: 'PRO', status: 'ACTIVE', role: 'OWNER' },
            { id: 'org-2', name: 'Org Two', plan: 'PRO', status: 'ACTIVE', role: 'ADMIN' },
          ],
        },
      },
    });

    const { getByText, queryByText } = render(
      <BrowserRouter>
        <AuthProvider>
          <TestComponent />
        </AuthProvider>
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(getByText('Authenticated: true')).toBeInTheDocument();
      expect(getByText('User: test@example.com')).toBeInTheDocument();
      expect(getByText('ActiveOrg: org-1')).toBeInTheDocument();
    });

    fireEvent.click(getByText('SwitchOrg'));

    expect(getByText('ActiveOrg: org-2')).toBeInTheDocument();
    expect(queryByText('Loading...')).not.toBeInTheDocument();
    expect(mockApiClient.post).toHaveBeenCalledTimes(1);
    expect(mockApiClient.get).toHaveBeenCalledTimes(1);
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