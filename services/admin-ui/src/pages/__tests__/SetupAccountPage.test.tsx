import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../../auth/AuthContext';
import SetupAccountPage from '../SetupAccountPage';
import { joinOrganization, createOrganization } from '../../api/apiClient';

// Mock the apiClient
jest.mock('../../api/apiClient', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    get: jest.fn().mockResolvedValue({ data: { user: { id: '1', email: 'test@example.com', organizations: [] } } }),
  },
  setAccessToken: jest.fn(),
  joinOrganization: jest.fn(),
  createOrganization: jest.fn(),
}));

const mockJoinOrganization = joinOrganization as jest.Mock;
const mockCreateOrganization = createOrganization as jest.Mock;

describe('SetupAccountPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the initial step with two options', async () => {
    await act(async () => {
      render(
        <BrowserRouter>
          <AuthProvider>
            <SetupAccountPage />
          </AuthProvider>
        </BrowserRouter>
      );
    });

    expect(screen.getByText("Let's get your account set up. Are you joining an existing organization or creating a new one?")).toBeInTheDocument();
    expect(screen.getByText('I have an invitation code')).toBeInTheDocument();
    expect(screen.getByText('Create a new organization')).toBeInTheDocument();
  });

  it('calls joinOrganization when the join form is submitted', async () => {
    await act(async () => {
      render(
        <BrowserRouter>
          <AuthProvider>
            <SetupAccountPage />
          </AuthProvider>
        </BrowserRouter>
      );
    });

    fireEvent.click(screen.getByText('I have an invitation code'));
    fireEvent.change(screen.getByLabelText('Invitation Code'), { target: { value: 'test-code' } });
    fireEvent.click(screen.getByText('Join Organization'));

    await waitFor(() => {
      expect(mockJoinOrganization).toHaveBeenCalledWith('test-code');
    });
  });

  it('calls createOrganization when the create form is submitted', async () => {
    await act(async () => {
      render(
        <BrowserRouter>
          <AuthProvider>
            <SetupAccountPage />
          </AuthProvider>
        </BrowserRouter>
      );
    });

    fireEvent.click(screen.getByText('Create a new organization'));
    fireEvent.change(screen.getByLabelText('Organization Name'), { target: { value: 'Test Org' } });
    fireEvent.click(screen.getByText('Create Organization'));

    await waitFor(() => {
      expect(mockCreateOrganization).toHaveBeenCalledWith('Test Org');
    });
  });
});