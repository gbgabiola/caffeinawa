export type CustomerRole = 'CUSTOMER' | 'ADMIN';

export interface JwtPayload {
  sub: string;
  email: string;
  role: CustomerRole;
  /** Issued at, in seconds. */
  iat?: number;
}
