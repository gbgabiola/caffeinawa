import type { Customer } from '@caffeinawa/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export class AuthRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly verificationTicket?: string,
  ) {
    super(message);
    this.name = 'AuthRequestError';
  }
}

export interface RegisterResponse extends Customer {
  verificationTicket?: string;
}

export interface RegisterInput {
  turnstileToken?: string;
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  turnstileToken?: string;
  email: string;
  password: string;
}

export interface LoginCustomer extends Customer {
  role: 'CUSTOMER' | 'ADMIN';
  emailVerified?: boolean;
  emailVerificationRequired?: boolean;
  emailVerificationAvailable?: boolean;
}

export interface LoginResponse {
  accessToken: string;
  customer: LoginCustomer;
}

export interface UpdateCustomerInput {
  name?: string;
  email?: string;
}

async function checkChallengeError(response: Response) {
  if (![400, 403, 503].includes(response.status)) return;
  const data: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  if (!data || typeof data !== 'object' || !('code' in data)) return;
  if (
    data.code === 'EMAIL_VERIFICATION_REQUIRED' &&
    'verificationTicket' in data &&
    typeof data.verificationTicket === 'string' &&
    data.verificationTicket.length <= 2048
  )
    throw new AuthRequestError(
      403,
      'Verify your email before signing in.',
      data.verificationTicket,
    );
  if (data.code === 'CAPTCHA_FAILED')
    throw new AuthRequestError(
      response.status,
      'Please complete the security check and try again.',
    );
  if (data.code === 'CAPTCHA_UNAVAILABLE')
    throw new AuthRequestError(
      response.status,
      'The security check is unavailable. Please try again.',
    );
}

export async function register(
  input: RegisterInput,
): Promise<RegisterResponse> {
  const response = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (response.status === 429) {
    throw new AuthRequestError(
      429,
      'Too many attempts. Please wait a minute and try again.',
    );
  }

  await checkChallengeError(response);
  if (!response.ok) {
    throw new Error('Failed to register');
  }

  return response.json();
}

export async function login(input: LoginInput): Promise<LoginResponse> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (response.status === 429) {
    throw new AuthRequestError(
      429,
      'Too many attempts. Please wait a minute and try again.',
    );
  }

  await checkChallengeError(response);
  if (!response.ok) {
    throw new Error('Invalid email or password');
  }

  return response.json();
}

export async function getCurrentCustomer(
  accessToken: string,
  signal?: AbortSignal,
): Promise<LoginCustomer> {
  const timeout = AbortSignal.timeout(15_000);
  const response = await fetch(`${API_URL}/auth/me`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new AuthRequestError(
      response.status,
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : 'Unable to check your account right now.',
    );
  }

  return response.json();
}

export async function updateCurrentCustomer(
  accessToken: string,
  input: UpdateCustomerInput,
): Promise<Customer> {
  const response = await fetch(`${API_URL}/customers/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error('Failed to update customer');
  }

  return response.json();
}

async function emailRequest(
  path: string,
  input: object,
  accessToken?: string,
): Promise<{ verificationTicket?: string; alreadyVerified?: boolean }> {
  const response = await fetch(`${API_URL}/auth/email/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(input),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'This link is invalid, expired or already used. Try signing in or request a new link.',
      401: 'Your password or verification session is invalid. Please sign in again.',
      409: 'Unable to use that email address. Please try another.',
      429: 'Please wait before requesting another link. Requests are limited to five per hour.',
      503: 'Unable to confirm email delivery. Check your inbox before requesting another link.',
    };
    throw new AuthRequestError(
      response.status,
      messages[response.status] ??
        'Unable to complete email verification. Please try again.',
    );
  }
  const result: unknown = await response.json().catch(() => null);
  if (!result || typeof result !== 'object')
    throw new Error(
      'Unable to confirm the response. Check your inbox or try signing in.',
    );
  if (
    path === 'confirm' &&
    (!('verified' in result) || result.verified !== true)
  )
    throw new Error(
      'Unable to confirm verification. Try signing in or request a new link.',
    );
  if (
    path === 'ticket' &&
    (!('verificationTicket' in result) ||
      typeof result.verificationTicket !== 'string' ||
      !result.verificationTicket ||
      result.verificationTicket.length > 2048)
  )
    throw new Error('Unable to start email verification.');
  if (
    ['request', 'change'].includes(path) &&
    !('requested' in result && result.requested === true) &&
    !('alreadyVerified' in result && result.alreadyVerified === true)
  )
    throw new Error(
      'Unable to confirm the response. Check your inbox before requesting another link.',
    );
  return result;
}
export const requestVerificationEmail = (ticket: string) =>
  emailRequest('request', { ticket });
export const confirmEmail = (token: string) =>
  emailRequest('confirm', { token });
export const getVerificationTicket = (accessToken: string) =>
  emailRequest('ticket', {}, accessToken);
export const requestEmailChange = (
  accessToken: string,
  email: string,
  password: string,
) => emailRequest('change', { email, password }, accessToken);

async function passwordRequest(
  path: 'forgot' | 'reset',
  input: object,
  messages: Record<number, string>,
): Promise<unknown> {
  const response = await fetch(`${API_URL}/auth/password/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    cache: 'no-store',
    signal: AbortSignal.timeout(75_000),
  });
  if (response.status === 429)
    throw new AuthRequestError(
      429,
      'Too many attempts. Please wait a minute and try again.',
    );
  await checkChallengeError(response);
  if (!response.ok)
    throw new AuthRequestError(
      response.status,
      messages[response.status] ?? 'Something went wrong. Please try again.',
    );
  return response.json().catch(() => null);
}

export async function requestPasswordReset(input: {
  email: string;
  turnstileToken?: string;
}): Promise<void> {
  await passwordRequest('forgot', input, {
    400: 'Enter a valid email address.',
    503: 'Password reset is unavailable right now. Please try again later.',
  });
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<void> {
  const result = await passwordRequest(
    'reset',
    { token, password },
    {
      400: 'This link is invalid, expired or already used. Request a new link.',
    },
  );
  if (
    !result ||
    typeof result !== 'object' ||
    !('reset' in result) ||
    result.reset !== true
  )
    throw new Error(
      'We couldn’t confirm the change. Try signing in with your new password.',
    );
}
