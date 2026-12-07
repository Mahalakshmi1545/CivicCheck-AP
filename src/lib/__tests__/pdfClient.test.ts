import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeSha256 } from '../pdfClient';

describe('computeSha256', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the JavaScript fallback when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', {});

    await expect(computeSha256(new Blob(['abc']))).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });
});