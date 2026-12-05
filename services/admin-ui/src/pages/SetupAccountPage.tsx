import React, { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useNavigate } from 'react-router-dom';
import { joinOrganization, createOrganization } from '../api/apiClient';
import { TriadLogo } from '../components/TriadLogo';

const SetupAccountPage: React.FC = () => {
  const [step, setStep] = useState(1);
  const [isJoining, setIsJoining] = useState<boolean | null>(null);
  const [invitationCode, setInvitationCode] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [error, setError] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleSelectOption = (joining: boolean) => {
    setIsJoining(joining);
    setStep(2);
  };

  const { refreshUser } = useAuth();
  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await joinOrganization(invitationCode);
      await refreshUser();
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to join organization.');
    }
  };
  
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await createOrganization(organizationName);
      await refreshUser();
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create organization.');
    }
  };

  const renderStepOne = () => (
    <div className="text-center">
      <h2 className="text-2xl font-heading mb-4">Welcome, {user?.firstName}!</h2>
      <p className="text-neutral-500 mb-6 sm:mb-8">Let's get your account set up. Are you joining an existing organization or creating a new one?</p>
      <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4">
        <button
          onClick={() => handleSelectOption(true)}
          className="w-full sm:w-auto bg-primary hover:bg-primary-dark text-white font-bold py-2.5 px-4 rounded-lg"
        >
          I have an invitation code
        </button>
        <button
          onClick={() => handleSelectOption(false)}
          className="w-full sm:w-auto bg-secondary hover:bg-secondary-dark text-white font-bold py-2.5 px-4 rounded-lg"
        >
          Create a new organization
        </button>
      </div>
    </div>
  );

  const renderStepTwo = () => {
    if (isJoining) {
      return (
        <div>
          <h2 className="text-2xl font-heading mb-4">Join an Organization</h2>
          <form onSubmit={handleJoinSubmit}>
            <div>
              <label htmlFor="invitationCode" className="block text-sm font-medium text-neutral-700">Invitation Code</label>
              <input
                id="invitationCode"
                type="text"
                value={invitationCode}
                onChange={(e) => setInvitationCode(e.target.value)}
                required
                className="mt-1 block w-full px-3 py-2 bg-white border border-neutral-300 rounded-md shadow-sm placeholder-neutral-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
              />
            </div>
            {error && <p className="text-error mt-2">{error}</p>}
            <button type="submit" className="mt-4 w-full bg-primary hover:bg-primary-dark text-white font-bold py-2 px-4 rounded-lg">
              Join Organization
            </button>
          </form>
        </div>
      );
    }
    return (
      <div>
        <h2 className="text-2xl font-heading mb-4">Create an Organization</h2>
        <form onSubmit={handleCreateSubmit}>
          <div>
            <label htmlFor="organizationName" className="block text-sm font-medium text-neutral-700">Organization Name</label>
            <input
              id="organizationName"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              required
              className="mt-1 block w-full px-3 py-2 bg-white border border-neutral-300 rounded-md shadow-sm placeholder-neutral-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
            />
          </div>
          {error && <p className="text-error mt-2">{error}</p>}
          <button type="submit" className="mt-4 w-full bg-primary hover:bg-primary-dark text-white font-bold py-2 px-4 rounded-lg">
            Create Organization
          </button>
        </form>
      </div>
    );
  };

  return (
    <div className="flex items-center justify-center py-4 sm:py-8">
      <div className="max-w-md w-full bg-white p-5 sm:p-8 rounded-lg shadow-md">
        <div className="flex justify-center mb-6">
          <TriadLogo size="sm" />
        </div>
        {/* Stepper placeholder */}
        <div className="mb-8">
            <div className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step >= 1 ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>1</div>
                <div className={`flex-auto border-t-2 transition-colors duration-500 ease-in-out ${step > 1 ? 'border-primary' : 'border-neutral-200'}`}></div>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step >= 2 ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>2</div>
            </div>
        </div>
        {isJoining === null ? renderStepOne() : renderStepTwo()}
      </div>
    </div>
  );
};

export default SetupAccountPage;