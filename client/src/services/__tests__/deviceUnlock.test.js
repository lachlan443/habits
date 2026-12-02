import 'fake-indexeddb/auto';
import { describe, test, expect, beforeEach, vi } from 'vitest';
import {
  deriveWrappingKey,
  wrapMasterKey,
  unwrapMasterKey,
  enroll,
  unlock,
  getEntry,
  rememberKey,
  disable,
  isMarkedUnlocked,
} from '../deviceUnlock';
import { idbGet, idbPut, clearCache, DEVICE_UNLOCK_ID } from '../keyCache';
import { importRawKey } from '../encryption';

// --- Browser stand-ins ---

const store = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

let standalone = false;
globalThis.window = globalThis;
globalThis.matchMedia = () => ({ matches: standalone });

// Fake platform authenticator. prfSupported controls whether PRF output is
// returned; the PRF output is SHA-256(secret || salt), so it is stable per salt.
const authenticator = { prfSupported: true, secret: new Uint8Array(32).fill(7), verified: true };

async function prf(salt) {
  const buf = new Uint8Array(authenticator.secret.length + salt.length);
  buf.set(authenticator.secret, 0);
  buf.set(new Uint8Array(salt), authenticator.secret.length);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
}

function authData() {
  const data = new Uint8Array(37);
  data[32] = authenticator.verified ? 0x05 : 0x01; // UP + UV, or UP only
  return data.buffer;
}

const credentials = {
  create: vi.fn(async ({ publicKey }) => ({
    rawId: new Uint8Array([1, 2, 3, 4]).buffer,
    getClientExtensionResults: () =>
      authenticator.prfSupported ? { prf: { enabled: true } } : {},
    _salt: publicKey.extensions.prf.eval.first,
  })),
  get: vi.fn(async ({ publicKey }) => {
    const salt = publicKey.extensions?.prf?.eval?.first;
    const results = authenticator.prfSupported && salt ? { first: (await prf(salt)).buffer } : undefined;
    return {
      response: { authenticatorData: authData() },
      getClientExtensionResults: () => (results ? { prf: { results } } : {}),
    };
  }),
};
Object.defineProperty(globalThis.navigator, 'credentials', { value: credentials, configurable: true });

const masterKeyBytes = crypto.getRandomValues(new Uint8Array(32));

async function encryptsSame(keyA, keyB) {
  const iv = new Uint8Array(12);
  const msg = new TextEncoder().encode('habit');
  const a = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyA, msg));
  const b = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyB, msg));
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

beforeEach(async () => {
  store.clear();
  standalone = false;
  authenticator.prfSupported = true;
  authenticator.verified = true;
  credentials.create.mockClear();
  credentials.get.mockClear();
  await clearCache();
});

describe('PRF key wrapping', () => {
  test('round-trips the master key', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const key = await deriveWrappingKey(await prf(salt), salt);
    const wrapped = await wrapMasterKey(masterKeyBytes, key);
    expect(await unwrapMasterKey(wrapped, key)).toEqual(masterKeyBytes);
  });

  test('a different PRF output cannot unwrap it', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const wrapped = await wrapMasterKey(masterKeyBytes, await deriveWrappingKey(await prf(salt), salt));
    const wrong = await deriveWrappingKey(crypto.getRandomValues(new Uint8Array(32)), salt);
    await expect(unwrapMasterKey(wrapped, wrong)).rejects.toThrow();
  });
});

describe('enroll', () => {
  test('uses prf mode when the device returns PRF output, storing no usable key', async () => {
    const mode = await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    expect(mode).toBe('prf');
    const entry = await idbGet(DEVICE_UNLOCK_ID);
    expect(entry.mode).toBe('prf');
    expect(entry.key).toBeUndefined();
    expect(entry.wrapped).toBeInstanceOf(Uint8Array);
    expect(isMarkedUnlocked()).toBe(true);
  });

  test('falls back to lock mode without PRF', async () => {
    authenticator.prfSupported = false;
    const mode = await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    expect(mode).toBe('lock');
    const entry = await idbGet(DEVICE_UNLOCK_ID);
    expect(entry.key.extractable).toBe(false);
  });
});

describe('unlock', () => {
  test('prf mode returns the same master key after Face ID', async () => {
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    const { key, rawBytes } = await unlock(await getEntry(1));
    expect(rawBytes).toEqual(masterKeyBytes);
    expect(await encryptsSame(key, await importRawKey(masterKeyBytes))).toBe(true);
  });

  test('lock mode returns the stored key after Face ID', async () => {
    authenticator.prfSupported = false;
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    const { key } = await unlock(await getEntry(1));
    expect(await encryptsSame(key, await importRawKey(masterKeyBytes))).toBe(true);
  });

  test('fails when the authenticator did not verify the user', async () => {
    authenticator.prfSupported = false;
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    authenticator.verified = false;
    await expect(unlock(await getEntry(1))).rejects.toThrow();
  });
});

describe('entries', () => {
  test("another user's entry is deleted, not used", async () => {
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    expect(await getEntry(2)).toBeNull();
    expect(await idbGet(DEVICE_UNLOCK_ID)).toBeUndefined();
  });

  test('remember only applies in the installed app', async () => {
    const key = await importRawKey(masterKeyBytes);
    expect(await rememberKey(key, 1)).toBe(false);
    expect(await getEntry(1)).toBeNull();

    standalone = true;
    expect(await rememberKey(key, 1)).toBe(true);
    const entry = await getEntry(1);
    expect(entry.mode).toBe('remember');
    expect(entry.key.extractable).toBe(false);
  });

  test("remember does not replace this user's Face ID entry", async () => {
    standalone = true;
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    expect(await rememberKey(await importRawKey(masterKeyBytes), 1)).toBe(false);
    expect((await getEntry(1)).mode).toBe('prf');
  });

  test('disable falls back to remember when installed', async () => {
    standalone = true;
    await enroll({ masterKeyBytes, userId: 1, username: 'a' });
    await disable(await importRawKey(masterKeyBytes), 1);
    expect((await getEntry(1)).mode).toBe('remember');
  });

  test('logout (clearCache) removes the device entry', async () => {
    await idbPut(DEVICE_UNLOCK_ID, { version: 1, mode: 'remember', userId: 1 });
    await clearCache();
    expect(await idbGet(DEVICE_UNLOCK_ID)).toBeUndefined();
  });
});
