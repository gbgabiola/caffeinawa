import type { Customer } from '@caffeinawa/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export class AuthRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthRequestError';
  }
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
  if (![400, 503].includes(response.status)) return;
  const data: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  if (!data || typeof data !== 'object' || !('code' in data)) return;
  if (data.code === 'CAPTCHA_FAILED')
    throw new AuthRequestError(response.status, 'Please complete the security check and try again.');
  if (data.code === 'CAPTCHA_UNAVAILABLE')
    throw new AuthRequestError(response.status, 'The security check is unavailable. Please try again.');
}

export async function register(input: RegisterInput): Promise<Customer> {
  const response = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (response.status === 429) {
    throw new AuthRequestError(429, 'Too many attempts. Please wait a minute and try again.');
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
    throw new AuthRequestError(429, 'Too many attempts. Please wait a minute and try again.');
  }

  await checkChallengeError(response);
  if (!response.ok) {
    throw new Error('Invalid email or password');
  }

  return response.json();
}

export async function getCurrentCustomer(accessToken: string, signal?: AbortSignal): Promise<LoginCustomer> {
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

export async function updateCurrentCustomer(accessToken: string, input: UpdateCustomerInput): Promise<Customer> {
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
