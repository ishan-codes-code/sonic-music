import { apiClient } from '@/api/apiClient';
import type {
  AuthTokens,
  HistoryTokenResponse,
  LoginPayload,
  SignupPayload,
  User,
} from './auth.types';

export const authApi = {
  signup: (payload: SignupPayload) =>
    apiClient.post<{ message: string }>('/auth/signup', payload).then((r) => r.data),

  login: (payload: LoginPayload) =>
    apiClient.post<AuthTokens>('/auth/login', payload).then((r) => r.data),

  refresh: (refreshToken: string) =>
    apiClient
      .post<AuthTokens>('/auth/refresh', { refreshToken })
      .then((r) => r.data),

  logout: (refreshToken: string) =>
    apiClient.post('/auth/logout', { refreshToken }).then((r) => r.data),

  // Long-lived listening-history token (valid 30 days, progress-sync only).
  // Bearer access token attached by the interceptor; no body. A 401 (access
  // token without a sessionId) flows through the interceptor's refresh, then
  // retries once — the caller adds no refresh of its own. Unknown on older
  // backends (404), which the caller treats as "keep the old behavior".
  historyToken: () =>
    apiClient
      .post<HistoryTokenResponse>('/auth/history-token')
      .then((r) => r.data),

  getMe: () =>
    apiClient.get<{ user: User }>('/auth/me').then((r) => r.data.user),
};
