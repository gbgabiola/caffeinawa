import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// findBy* and waitFor default to 1s, which parallel jsdom workers can exceed on
// a busy machine. Matches testTimeout's purpose: absorb load, not hide hangs.
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
});
