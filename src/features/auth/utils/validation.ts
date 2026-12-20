export function validateLogin(email: string, password: string): string | null {
  if (!email.trim()) return 'Email is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  if (!password) return 'Password is required.';
  if (password.length < 6) return 'Password must be at least 6 characters.';
  return null;
}

export function validateSignup(name: string, email: string, password: string): string | null {
  if (!name.trim()) return 'Full name is required.';
  if (!email.trim()) return 'Email is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  return null;
}

/**
 * Setup-token validation for the signup form. The token field is optional and
 * hidden by default — but once shown, a blank value is an error rather than a
 * silent normal signup, so a mistap can never create the wrong account type.
 */
export function validateSetupToken(token: string): string | null {
  if (!token.trim()) return 'Enter your setup token, or hide it for a normal signup.';
  return null;
}

export interface SignupFormInput {
  name: string;
  email: string;
  password: string;
  /** True when the token field is shown (a blank token is rejected upstream). */
  tokenVisible: boolean;
  setupToken: string;
}

export interface SignupRequestPayload {
  name: string;
  email: string;
  password: string;
  setupToken?: string;
}

/**
 * Builds the POST /auth/signup body: name/email trimmed, email lowercased,
 * token trimmed and included ONLY when its field is shown. A hidden field
 * omits the key entirely (never an empty string — the backend rejects those).
 */
export function buildSignupPayload(input: SignupFormInput): SignupRequestPayload {
  const payload: SignupRequestPayload = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
  };
  if (input.tokenVisible) {
    payload.setupToken = input.setupToken.trim();
  }
  return payload;
}
