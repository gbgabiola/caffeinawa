import { describe, expect, it } from 'vitest';

import { isPayMongoEnabled, validateEnvironment } from './environment.js';

function makeEnvironment(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    JWT_SECRET: 'test-jwt-secret',
    DATABASE_URL: 'postgresql://user:password@localhost:5432/caffeinawa_test',
    WEB_URL: 'http://localhost:3000',
    PAYMONGO_ENABLED: 'false',
    ...overrides,
  };
}

describe('validateEnvironment', () => {
  it('allows cash-only configuration without PayMongo secrets', () => {
    expect(() => validateEnvironment(makeEnvironment())).not.toThrow();
  });

  it('defaults PayMongo to disabled', () => {
    expect(isPayMongoEnabled({})).toBe(false);
  });

  it.each(['JWT_SECRET', 'DATABASE_URL', 'WEB_URL'])(
    'rejects missing %s',
    (name) => {
      expect(() =>
        validateEnvironment(makeEnvironment({ [name]: undefined })),
      ).toThrow(`${name} is required`);
    },
  );

  it.each([
    { DATABASE_URL: 'https://example.com' },
    { WEB_URL: 'not-a-url' },
    { WEB_URL: 'https://example.com/store' },
    { WEB_URL: 'https://example.com?preview=true' },
    { PAYMONGO_ENABLED: 'yes' },
    { PAYMONGO_MODE: 'production' },
    { PORT: '0' },
    { PORT: '65536' },
    { PORT: '3001.5' },
    { PORT: '' },
  ])('rejects invalid configuration: %o', (overrides) => {
    expect(() => validateEnvironment(makeEnvironment(overrides))).toThrow(
      'Invalid API configuration',
    );
  });

  it.each(['PAYMONGO_SECRET_KEY', 'PAYMONGO_WEBHOOK_SECRET', 'PAYMONGO_MODE'])(
    'requires %s when PayMongo is enabled',
    (name) => {
      const env = makeEnvironment({
        PAYMONGO_ENABLED: 'true',
        PAYMONGO_SECRET_KEY: 'test-provider-key',
        PAYMONGO_WEBHOOK_SECRET: 'test-webhook-secret',
        PAYMONGO_MODE: 'test',
        [name]: undefined,
      });

      expect(() => validateEnvironment(env)).toThrow(`${name} is required`);
    },
  );

  it('accepts complete PayMongo configuration', () => {
    expect(() =>
      validateEnvironment(
        makeEnvironment({
          PAYMONGO_ENABLED: 'true',
          PAYMONGO_SECRET_KEY: 'test-provider-key',
          PAYMONGO_WEBHOOK_SECRET: 'test-webhook-secret',
          PAYMONGO_MODE: 'test',
        }),
      ),
    ).not.toThrow();
  });

  it('accepts explicit socket mode', () => {
    expect(() =>
      validateEnvironment(makeEnvironment({ AUTH_CLIENT_IP_SOURCE: 'socket' })),
    ).not.toThrow();
  });

  it('accepts edge mode on a Render web service', () => {
    expect(() =>
      validateEnvironment(
        makeEnvironment({
          AUTH_CLIENT_IP_SOURCE: 'render-cloudflare',
          RENDER: 'true',
          RENDER_SERVICE_TYPE: 'web',
        }),
      ),
    ).not.toThrow();
  });

  it.each([
    { AUTH_CLIENT_IP_SOURCE: 'true' },
    { AUTH_CLIENT_IP_SOURCE: '' },
    { AUTH_CLIENT_IP_SOURCE: 'render-cloudflare' },
    {
      AUTH_CLIENT_IP_SOURCE: 'render-cloudflare',
      RENDER: 'true',
      RENDER_SERVICE_TYPE: 'pserv',
    },
  ])('rejects unsafe auth client-IP configuration: %o', (overrides) => {
    expect(() => validateEnvironment(makeEnvironment(overrides))).toThrow(
      'AUTH_CLIENT_IP_SOURCE',
    );
  });

  it.each([
    ['production', 'test'],
    ['test', 'live'],
  ])(
    'requires HTTPS for enabled %s / %s PayMongo requests',
    (nodeEnv, mode) => {
      const env = makeEnvironment({
        NODE_ENV: nodeEnv,
        PAYMONGO_ENABLED: 'true',
        PAYMONGO_MODE: mode,
        PAYMONGO_SECRET_KEY: 'synthetic-provider-key',
        PAYMONGO_WEBHOOK_SECRET: 'synthetic-webhook-key',
        PAYMONGO_API_URL: 'http://localhost:3009',
      });
      expect(() => validateEnvironment(env)).toThrow(
        'PAYMONGO_API_URL must use HTTPS in production',
      );
      env.NODE_ENV = 'test';
      env.PAYMONGO_MODE = 'test';
      expect(() => validateEnvironment(env)).not.toThrow();
    },
  );

  it('does not expose invalid values in validation errors', () => {
    const sensitiveValue = 'private-database-connection-value';

    try {
      validateEnvironment(makeEnvironment({ DATABASE_URL: sensitiveValue }));
      throw new Error('Expected validation to fail');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('DATABASE_URL');
      expect((error as Error).message).not.toContain(sensitiveValue);
    }
  });
});

describe('Coffee upload configuration', () => {
  const base = {
    JWT_SECRET: 'test-secret',
    DATABASE_URL: 'postgresql://user:pass@localhost/caffeinawa',
    WEB_URL: 'http://localhost:3000',
  };
  it('allows uploads to remain disabled without provider credentials', () => {
    expect(() => validateEnvironment(base)).not.toThrow();
  });
  it('requires credentials when enabled', () => {
    expect(() =>
      validateEnvironment({ ...base, COFFEE_IMAGE_UPLOAD_ENABLED: 'true' }),
    ).toThrow(/CLOUDINARY_CLOUD_NAME is required/);
  });
  it('accepts valid enabled configuration', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        COFFEE_IMAGE_UPLOAD_ENABLED: 'true',
        CLOUDINARY_CLOUD_NAME: 'test-cloud',
        CLOUDINARY_API_KEY: 'test-key',
        CLOUDINARY_API_SECRET: 'private-test-secret',
      }),
    ).not.toThrow();
  });
  it('rejects invalid flag and cloud names without echoing secrets', () => {
    expect(() =>
      validateEnvironment({ ...base, COFFEE_IMAGE_UPLOAD_ENABLED: 'yes' }),
    ).toThrow(/must be true or false/);
    expect(() =>
      validateEnvironment({
        ...base,
        COFFEE_IMAGE_UPLOAD_ENABLED: 'true',
        CLOUDINARY_CLOUD_NAME: 'https://untrusted.example',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'private-test-secret',
      }),
    ).toThrow(/CLOUDINARY_CLOUD_NAME is invalid/);
  });
});

describe('Turnstile configuration', () => {
  it('rejects invalid switches', () => {
    expect(() =>
      validateEnvironment(makeEnvironment({ TURNSTILE_ENABLED: 'yes' })),
    ).toThrow('TURNSTILE_ENABLED');
  });
  it.each(['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'])(
    'requires %s when enabled',
    (name) => {
      expect(() =>
        validateEnvironment(
          makeEnvironment({
            TURNSTILE_ENABLED: 'true',
            TURNSTILE_SITE_KEY: 'public',
            TURNSTILE_SECRET_KEY: 'private',
            [name]: '',
          }),
        ),
      ).toThrow(name);
    },
  );
});

describe('Email verification configuration', () => {
  const configured = {
    EMAIL_VERIFICATION_ENABLED: 'true',
    BREVO_API_KEY: 'test-key',
    EMAIL_FROM_NAME: 'Caffeinawa',
    EMAIL_FROM_ADDRESS: 'sender@example.test',
  };
  it('accepts a complete configuration', () =>
    expect(() =>
      validateEnvironment(makeEnvironment(configured)),
    ).not.toThrow());
  it.each(['BREVO_API_KEY', 'EMAIL_FROM_NAME', 'EMAIL_FROM_ADDRESS'])(
    'requires %s before enforcement',
    (name) => {
      expect(() =>
        validateEnvironment(makeEnvironment({ ...configured, [name]: '' })),
      ).toThrow(name);
    },
  );
  it.each([
    { EMAIL_VERIFICATION_ENABLED: 'yes' },
    { EMAIL_FROM_ADDRESS: 'invalid' },
    { EMAIL_FROM_NAME: 'invalid\nname' },
    { ORDER_ALERT_EMAIL: 'invalid' },
  ])('rejects invalid email configuration', (overrides) => {
    expect(() =>
      validateEnvironment(makeEnvironment({ ...configured, ...overrides })),
    ).toThrow();
  });
  it('accepts an order alert address only when email can be sent', () => {
    const ORDER_ALERT_EMAIL = 'store@example.test';
    expect(() =>
      validateEnvironment(
        makeEnvironment({ ...configured, ORDER_ALERT_EMAIL }),
      ),
    ).not.toThrow();
    expect(() =>
      validateEnvironment(makeEnvironment({ ORDER_ALERT_EMAIL })),
    ).toThrow('ORDER_ALERT_EMAIL requires the Brevo email settings');
  });
});
