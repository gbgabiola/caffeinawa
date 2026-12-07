import { describe, expect, it } from 'vitest';
import * as argon2 from 'argon2';

// Synthetic fixture produced with the previous Argon2 0.45.1 dependency.
const legacyHash =
  '$argon2id$v=19$m=65536,p=4,t=3$EwEpRGQKFlmtqHHDz7lrzw$iGmMlJY/a8fWuCagP3lLoBUu+34COsBDuvfH4Iglbcw';
const password = 'Synthetic compatibility password 42!';

describe('Password hash compatibility', () => {
  it('verifies existing hashes and rejects an incorrect password', async () => {
    await expect(argon2.verify(legacyHash, password)).resolves.toBe(true);
    await expect(argon2.verify(legacyHash, 'incorrect password')).resolves.toBe(
      false,
    );
  });

  it('creates verifiable hashes without weakening the existing parameters', async () => {
    const hash = await argon2.hash(password);
    expect(hash.startsWith('$argon2id$v=19$m=65536,t=3,p=4$')).toBe(true);
    await expect(argon2.verify(hash, password)).resolves.toBe(true);
    await expect(argon2.verify(hash, 'incorrect password')).resolves.toBe(
      false,
    );
  });
});
