import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import apiClient, { setAccessToken } from '../src/api/apiClient';
import { User, RefreshResponse } from '../src/types/auth';

describe('apiClient', () => {
  let mock: any;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
  });

  afterEach(() => {
    mock.reset();
    setAccessToken(null);
  });

  it('should add the access token to the request headers', async () => {
    const token = 'test-access-token';
    setAccessToken(token);
    mock.onGet('/test').reply(200, {});

    const response = await apiClient.get('/test');

    expect(response.config.headers['Authorization']).toBe(`Bearer ${token}`);
  });

  it('should refresh the token and retry the request on 401', async () => {
    const originalToken = 'expired-token';
    const newToken = 'new-access-token';
    const user: User = { id: '1', email: 'test@test.com', name: 'Test User', roles: [] };
    const refreshResponse: RefreshResponse = { user, tokens: { accessToken: newToken, refreshToken: 'new-refresh-token' } };

    setAccessToken(originalToken);
    
    // Mock the initial request to fail with 401
    mock.onGet('/protected').replyOnce(401);
    
    // Mock the refresh token request
    const axiosSpy = jest.spyOn(axios, 'post').mockResolvedValue({ data: refreshResponse });
    
    // Mock the retried request
    mock.onGet('/protected').replyOnce(200, { data: 'success' });

    const response = await apiClient.get('/protected');

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ data: 'success' });
    expect(response.config.headers['Authorization']).toBe(`Bearer ${newToken}`);
    axiosSpy.mockRestore();
  });
});