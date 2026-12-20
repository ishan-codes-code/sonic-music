export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface HistoryTokenResponse {
  historyToken: string;
}

export interface User {
  id: string;
  name?: string;
  email: string;
  createdAt: string;
  favoritesPlaylistId: string;
  /**
   * Account role from GET /auth/me. Absent on older backends — a missing
   * role always means a non-admin (admin UI stays hidden).
   */
  role?: 'user' | 'admin';
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  /**
   * Setup token for creating an admin account. Omitted for normal signup —
   * never sent as an empty string (the backend rejects those).
   */
  setupToken?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}
