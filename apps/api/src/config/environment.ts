export function isPayMongoEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.PAYMONGO_ENABLED === 'true';
}

function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 255;
}

export function validateEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): void {
  const errors: string[] = [];

  function requireValue(name: string): string | undefined {
    const value = env[name];

    if (!value?.trim()) {
      errors.push(`${name} is required`);
      return undefined;
    }

    return value;
  }

  function validateUrl(
    name: string,
    value: string | undefined,
    protocols: string[],
    originOnly = false,
  ) {
    if (!value) return;

    try {
      const url = new URL(value);

      if (!protocols.includes(url.protocol) || !url.hostname) {
        throw new Error();
      }

      if (
        originOnly &&
        (url.username ||
          url.password ||
          url.pathname !== '/' ||
          url.search ||
          url.hash)
      ) {
        throw new Error();
      }
    } catch {
      errors.push(`${name} must be a valid ${originOnly ? 'origin' : 'URL'}`);
    }
  }

  requireValue('JWT_SECRET');

  validateUrl('DATABASE_URL', requireValue('DATABASE_URL'), [
    'postgres:',
    'postgresql:',
  ]);

  validateUrl('WEB_URL', requireValue('WEB_URL'), ['http:', 'https:'], true);

  if (
    env.PAYMONGO_ENABLED !== undefined &&
    !['true', 'false'].includes(env.PAYMONGO_ENABLED)
  ) {
    errors.push('PAYMONGO_ENABLED must be true or false');
  }

  if (
    env.PAYMONGO_MODE !== undefined &&
    !['test', 'live'].includes(env.PAYMONGO_MODE)
  ) {
    errors.push('PAYMONGO_MODE must be test or live');
  }

  if (isPayMongoEnabled(env)) {
    requireValue('PAYMONGO_SECRET_KEY');
    requireValue('PAYMONGO_WEBHOOK_SECRET');
    requireValue('PAYMONGO_MODE');
  }

  if (env.PAYMONGO_API_URL !== undefined) {
    validateUrl(
      'PAYMONGO_API_URL',
      env.PAYMONGO_API_URL,
      ['http:', 'https:'],
      true,
    );

    if (!env.PAYMONGO_API_URL.trim()) {
      errors.push('PAYMONGO_API_URL cannot be empty');
    }
  }

  if (
    env.AUTH_CLIENT_IP_SOURCE !== undefined &&
    !['socket', 'render-cloudflare'].includes(env.AUTH_CLIENT_IP_SOURCE)
  ) {
    errors.push('AUTH_CLIENT_IP_SOURCE must be socket or render-cloudflare');
  }
  if (
    env.AUTH_CLIENT_IP_SOURCE === 'render-cloudflare' &&
    (env.RENDER !== 'true' || env.RENDER_SERVICE_TYPE !== 'web')
  ) {
    errors.push(
      'AUTH_CLIENT_IP_SOURCE=render-cloudflare requires a Render web service',
    );
  }

  if (
    isPayMongoEnabled(env) &&
    (env.NODE_ENV === 'production' || env.PAYMONGO_MODE === 'live') &&
    env.PAYMONGO_API_URL
  ) {
    try {
      if (new URL(env.PAYMONGO_API_URL).protocol !== 'https:') {
        errors.push(
          'PAYMONGO_API_URL must use HTTPS in production or live mode',
        );
      }
    } catch {
      // The general URL validator above already reports malformed values.
    }
  }

  if (
    env.COFFEE_IMAGE_UPLOAD_ENABLED !== undefined &&
    !['true', 'false'].includes(env.COFFEE_IMAGE_UPLOAD_ENABLED)
  ) {
    errors.push('COFFEE_IMAGE_UPLOAD_ENABLED must be true or false');
  }
  if (env.COFFEE_IMAGE_UPLOAD_ENABLED === 'true') {
    const cloud = requireValue('CLOUDINARY_CLOUD_NAME');
    requireValue('CLOUDINARY_API_KEY');
    requireValue('CLOUDINARY_API_SECRET');
    if (cloud && !/^[a-z0-9_-]+$/.test(cloud))
      errors.push('CLOUDINARY_CLOUD_NAME is invalid');
  }

  if (
    env.TURNSTILE_ENABLED !== undefined &&
    !['true', 'false'].includes(env.TURNSTILE_ENABLED)
  ) {
    errors.push('TURNSTILE_ENABLED must be true or false');
  }
  if (
    env.EMAIL_VERIFICATION_ENABLED !== undefined &&
    !['true', 'false'].includes(env.EMAIL_VERIFICATION_ENABLED)
  )
    errors.push('EMAIL_VERIFICATION_ENABLED must be true or false');
  const emailConfigured = [
    'BREVO_API_KEY',
    'EMAIL_FROM_ADDRESS',
    'EMAIL_FROM_NAME',
  ].some((name) => Boolean(env[name]?.trim()));
  if (env.EMAIL_VERIFICATION_ENABLED === 'true' || emailConfigured) {
    requireValue('BREVO_API_KEY');
    const sender = requireValue('EMAIL_FROM_ADDRESS');
    const name = requireValue('EMAIL_FROM_NAME');
    if (sender && !isEmailAddress(sender))
      errors.push('EMAIL_FROM_ADDRESS must be an email address');
    if (name && (name.length > 100 || /[\r\n]/.test(name)))
      errors.push('EMAIL_FROM_NAME is invalid');
  }

  const alertEmail = env.ORDER_ALERT_EMAIL?.trim();
  if (alertEmail) {
    if (!isEmailAddress(alertEmail))
      errors.push('ORDER_ALERT_EMAIL must be an email address');
    if (!emailConfigured)
      errors.push('ORDER_ALERT_EMAIL requires the Brevo email settings');
  }

  if (env.TURNSTILE_ENABLED === 'true') {
    requireValue('TURNSTILE_SITE_KEY');
    requireValue('TURNSTILE_SECRET_KEY');
  }

  if (env.PORT !== undefined) {
    const port = Number(env.PORT);

    if (
      !/^\d+$/.test(env.PORT) ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      errors.push('PORT must be an integer between 1 and 65535');
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid API configuration:\n- ${errors.join('\n- ')}`);
  }
}
