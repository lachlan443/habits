// Per-device unlock for the installed app, with optional Face ID.
//
// One entry is kept in the key-cache IndexedDB (keyCache.js, id DEVICE_UNLOCK_ID):
//   remember: { mode, userId, key }                     installed app, Face ID off
//   lock:     { mode, userId, key, credentialId }       Face ID prompt guards the stored key
//   prf:      { mode, userId, credentialId, prfSalt, wrapped }
//             master key encrypted with a key derived from the passkey's PRF
//             output, so the stored data is useless without Face ID.
// `key` is always a non-extractable CryptoKey: usable, but its bytes can't be read
// by script. Nothing here talks to the server, and normal browser tabs are not
// affected unless the user turns Face ID on. See ARCHITECTURE.md (Key Cache).

import { idbGet, idbPut, idbDelete, DEVICE_UNLOCK_ID } from './keyCache';
import { importNonExtractableKey } from './encryption';

const ENTRY_VERSION = 1;
const HKDF_INFO = new TextEncoder().encode('habits-master-key-wrap-v1');
const IV_LENGTH = 12;
const UNLOCKED_FLAG = 'habits_device_unlocked';

// Re-lock Face ID modes after the app has been hidden this long.
export const RELOCK_AFTER_MS = 5 * 60 * 1000;

export function isInstalled() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone
  );
}

export async function isBiometricAvailable() {
  if (typeof window === 'undefined' || !window.isSecureContext) return false;
  if (!window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

// "Face ID" on Apple devices, a generic name elsewhere. Cosmetic only.
export function biometricLabel() {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  return 'biometric unlock';
}

function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

// --- Pure crypto helpers (exported for tests) ---

export async function deriveWrappingKey(prfOutput, salt) {
  const material = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: HKDF_INFO },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapMasterKey(masterKeyBytes, wrappingKey) {
  const iv = randomBytes(IV_LENGTH);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, masterKeyBytes);
  const out = new Uint8Array(IV_LENGTH + ct.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ct), IV_LENGTH);
  return out;
}

export async function unwrapMasterKey(wrapped, wrappingKey) {
  const bytes = new Uint8Array(wrapped);
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, IV_LENGTH) },
    wrappingKey,
    bytes.slice(IV_LENGTH)
  );
  return new Uint8Array(raw);
}

// A key safe to store on the device: non-extractable.
async function toStorableKey(key) {
  if (!key.extractable) return key;
  const raw = await crypto.subtle.exportKey('raw', key);
  return importNonExtractableKey(raw);
}

// --- Entry storage ---

// Returns the entry for this user, deleting one that belongs to someone else.
export async function getEntry(userId) {
  let entry;
  try {
    entry = await idbGet(DEVICE_UNLOCK_ID);
  } catch {
    return null;
  }
  if (!entry) return null;
  if (entry.version !== ENTRY_VERSION || entry.userId !== userId) {
    await idbDelete(DEVICE_UNLOCK_ID).catch(() => {});
    return null;
  }
  return entry;
}

// Called after login/unlock. In the installed app, keep the key so the next
// launch opens without the password. Never replaces this user's Face ID entry.
export async function rememberKey(masterKey, userId) {
  if (!isInstalled()) return false;
  const existing = await getEntry(userId);
  if (existing && existing.mode !== 'remember') return false;
  await idbPut(DEVICE_UNLOCK_ID, {
    version: ENTRY_VERSION,
    mode: 'remember',
    userId,
    key: await toStorableKey(masterKey),
  });
  return true;
}

// Turns Face ID off. The installed app falls back to "remember"; a browser tab
// goes back to the normal session-only behaviour.
export async function disable(masterKey, userId) {
  await idbDelete(DEVICE_UNLOCK_ID).catch(() => {});
  clearUnlockedFlag();
  if (masterKey) await rememberKey(masterKey, userId);
}

// --- WebAuthn ---

function prfFirst(credential) {
  const results = credential?.getClientExtensionResults?.().prf?.results;
  return results?.first ? new Uint8Array(results.first) : null;
}

// User-verified flag (UV, bit 2) in authenticatorData.
function userVerified(assertion) {
  const data = assertion?.response?.authenticatorData;
  if (!data) return false;
  return (new Uint8Array(data)[32] & 0x04) !== 0;
}

async function getAssertion(credentialId, prfSalt) {
  const publicKey = {
    challenge: randomBytes(32),
    allowCredentials: [{ type: 'public-key', id: credentialId }],
    userVerification: 'required',
    timeout: 60000,
  };
  if (prfSalt) publicKey.extensions = { prf: { eval: { first: prfSalt } } };
  const assertion = await navigator.credentials.get({ publicKey });
  if (!assertion || !userVerified(assertion)) {
    throw new Error('Face ID was not verified');
  }
  return assertion;
}

// Registers a passkey and stores the key protected by it. Needs the master key's
// raw bytes, which the caller gets from the password (Settings asks for it).
// Returns 'prf' when the device supports key protection, otherwise 'lock'.
export async function enroll({ masterKeyBytes, userId, username }) {
  const prfSalt = randomBytes(32);
  const credential = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Habits' },
      user: { id: randomBytes(16), name: username, displayName: username },
      challenge: randomBytes(32),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'required',
      },
      timeout: 60000,
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  });
  if (!credential) throw new Error('Face ID setup was cancelled');
  const credentialId = new Uint8Array(credential.rawId);

  let prfOutput = prfFirst(credential);
  const prfEnabled = credential.getClientExtensionResults?.().prf?.enabled === true;
  if (!prfOutput && prfEnabled) {
    // Some platforms only return PRF output on get(), not on create().
    prfOutput = prfFirst(await getAssertion(credentialId, prfSalt));
  }

  if (prfOutput) {
    const wrappingKey = await deriveWrappingKey(prfOutput, prfSalt);
    await idbPut(DEVICE_UNLOCK_ID, {
      version: ENTRY_VERSION,
      mode: 'prf',
      userId,
      credentialId,
      prfSalt,
      wrapped: await wrapMasterKey(masterKeyBytes, wrappingKey),
    });
    markUnlocked();
    return 'prf';
  }

  await idbPut(DEVICE_UNLOCK_ID, {
    version: ENTRY_VERSION,
    mode: 'lock',
    userId,
    credentialId,
    key: await importNonExtractableKey(masterKeyBytes),
  });
  markUnlocked();
  return 'lock';
}

// Prompts for Face ID (prf/lock) and returns { key, rawBytes? }. rawBytes is
// only returned for prf, where the caller can refill the session cache.
export async function unlock(entry) {
  if (entry.mode === 'remember') return { key: entry.key };
  if (entry.mode === 'lock') {
    await getAssertion(entry.credentialId);
    markUnlocked();
    return { key: entry.key };
  }
  if (entry.mode === 'prf') {
    const prfOutput = prfFirst(await getAssertion(entry.credentialId, entry.prfSalt));
    if (!prfOutput) throw new Error('This device did not return the Face ID key');
    const wrappingKey = await deriveWrappingKey(prfOutput, entry.prfSalt);
    const rawBytes = await unwrapMasterKey(entry.wrapped, wrappingKey);
    markUnlocked();
    return { key: await importNonExtractableKey(rawBytes), rawBytes };
  }
  throw new Error(`Unknown unlock mode: ${entry.mode}`);
}

// --- "Already unlocked in this session" flag ---
// Lock mode keeps a non-extractable key, which can't go into the session cache,
// so this flag stops a page refresh from prompting for Face ID again. It is
// cleared when the tab/app closes, on re-lock and on logout.

export function markUnlocked() {
  try {
    sessionStorage.setItem(UNLOCKED_FLAG, '1');
  } catch {
    // ignore
  }
}

export function isMarkedUnlocked() {
  try {
    return sessionStorage.getItem(UNLOCKED_FLAG) === '1';
  } catch {
    return false;
  }
}

export function clearUnlockedFlag() {
  try {
    sessionStorage.removeItem(UNLOCKED_FLAG);
  } catch {
    // ignore
  }
}
