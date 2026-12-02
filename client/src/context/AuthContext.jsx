import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { authService } from '../services/authService';
import {
  generateSalt,
  generateMasterKey,
  derivePasswordKey,
  encryptMasterKey,
  decryptMasterKey,
  importRawKey
} from '../services/encryption';
import { writeCache, readCache, clearCache, clearSessionCache } from '../services/keyCache';
import {
  getEntry,
  rememberKey,
  enroll,
  unlock,
  disable,
  isInstalled,
  markUnlocked,
  isMarkedUnlocked,
  clearUnlockedFlag,
  RELOCK_AFTER_MS
} from '../services/deviceUnlock';
import { DEFAULT_PREFERENCES } from '../config/preferences';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [masterKey, setMasterKey] = useState(null);
  const [needsKeyRestore, setNeedsKeyRestore] = useState(false);
  const [needsBiometricUnlock, setNeedsBiometricUnlock] = useState(false);
  // Per-device unlock mode: null (session only), 'remember', 'lock' or 'prf'.
  const [deviceMode, setDeviceMode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);

  useEffect(() => {
    checkAuth();
  }, []);

  // After a password login/unlock: keep the key for this tab session, and in
  // the installed app remember it for the next launch.
  const storeUnlockedKey = async (masterCryptoKey, userId) => {
    await writeCache(masterCryptoKey);
    markUnlocked();
    try {
      await rememberKey(masterCryptoKey, userId);
    } catch {
      // Remembering is a convenience; never block login on it.
    }
    const entry = await getEntry(userId);
    setDeviceMode(entry?.mode ?? null);
  };

  const checkAuth = async () => {
    try {
      const [meData, prefs] = await Promise.all([
        authService.getMe(),
        authService.getPreferences()
      ]);
      setUser(meData.user);
      setPreferences(prefs);

      const entry = await getEntry(meData.user.id);
      setDeviceMode(entry?.mode ?? null);

      const cachedKey = await readCache();
      if (cachedKey) {
        setMasterKey(cachedKey);
      } else if (entry?.mode === 'remember' && isInstalled()) {
        setMasterKey(entry.key);
      } else if (entry?.mode === 'lock' && isMarkedUnlocked()) {
        setMasterKey(entry.key);
      } else if (entry?.mode === 'lock' || entry?.mode === 'prf') {
        setNeedsBiometricUnlock(true);
      } else {
        setNeedsKeyRestore(true);
      }
    } catch {
      // No active session — stay logged out
    } finally {
      setLoading(false);
    }
  };

  // Re-lock Face ID modes when the app comes back after a while in the background.
  useEffect(() => {
    if (!masterKey || (deviceMode !== 'lock' && deviceMode !== 'prf')) return undefined;
    let hiddenAt = null;
    const onVisibility = async () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_MS) {
        hiddenAt = null;
        await clearSessionCache();
        clearUnlockedFlag();
        setMasterKey(null);
        setNeedsBiometricUnlock(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [masterKey, deviceMode]);

  const login = async (username, password) => {
    const data = await authService.login(username, password);
    const passwordKey = await derivePasswordKey(password, data.encryption_salt);
    const masterKeyBytes = await decryptMasterKey(data.encrypted_master_key, passwordKey);
    const masterCryptoKey = await importRawKey(masterKeyBytes);
    await storeUnlockedKey(masterCryptoKey, data.user.id);
    setMasterKey(masterCryptoKey);
    setUser(data.user);
    setNeedsKeyRestore(false);
    setNeedsBiometricUnlock(false);
    const prefs = await authService.getPreferences();
    setPreferences(prefs);
    return data;
  };

  const signup = async (username, password, timezone) => {
    const salt = generateSalt();
    const masterKeyBytes = generateMasterKey();
    const passwordKey = await derivePasswordKey(password, salt);
    const encryptedKey = await encryptMasterKey(masterKeyBytes, passwordKey);
    const data = await authService.signup(username, password, timezone, salt, encryptedKey);
    const masterCryptoKey = await importRawKey(masterKeyBytes);
    await storeUnlockedKey(masterCryptoKey, data.user.id);
    setMasterKey(masterCryptoKey);
    setUser(data.user);
    setNeedsKeyRestore(false);
    setNeedsBiometricUnlock(false);
    const prefs = await authService.getPreferences();
    setPreferences(prefs);
    return data;
  };

  const logout = async () => {
    await authService.logout();
    await clearCache();
    clearUnlockedFlag();
    setMasterKey(null);
    setUser(null);
    setPreferences(DEFAULT_PREFERENCES);
    setNeedsKeyRestore(false);
    setNeedsBiometricUnlock(false);
    setDeviceMode(null);
  };

  const updatePreferences = async (patch) => {
    const updated = await authService.updatePreferences(patch);
    setPreferences(updated);
    return updated;
  };

  // Recovers the master key bytes from the password (throws if it is wrong).
  const masterKeyBytesFromPassword = async (password) => {
    const keyData = await authService.getKey();
    const passwordKey = await derivePasswordKey(password, keyData.encryption_salt);
    return decryptMasterKey(keyData.encrypted_master_key, passwordKey);
  };

  const unlockWithPassword = async (password) => {
    const masterKeyBytes = await masterKeyBytesFromPassword(password);
    const masterCryptoKey = await importRawKey(masterKeyBytes);
    await storeUnlockedKey(masterCryptoKey, user.id);
    setMasterKey(masterCryptoKey);
    setNeedsKeyRestore(false);
    setNeedsBiometricUnlock(false);
  };

  const unlockWithBiometric = async () => {
    const entry = await getEntry(user.id);
    if (!entry) {
      setNeedsBiometricUnlock(false);
      setNeedsKeyRestore(true);
      return;
    }
    const { key, rawBytes } = await unlock(entry);
    if (rawBytes) await writeCache(await importRawKey(rawBytes));
    setMasterKey(key);
    setNeedsBiometricUnlock(false);
  };

  const usePasswordInstead = () => {
    setNeedsBiometricUnlock(false);
    setNeedsKeyRestore(true);
  };

  // Settings: turn Face ID on, in two steps. iOS only shows the Face ID prompt
  // straight after a tap, and checking the password takes about a second, so
  // the password is checked first and the passkey is created on a second tap.
  const pendingEnrollBytes = useRef(null);

  const prepareBiometric = async (password) => {
    try {
      pendingEnrollBytes.current = await masterKeyBytesFromPassword(password);
    } catch {
      throw new Error('Incorrect password');
    }
  };

  const enableBiometric = async () => {
    const masterKeyBytes = pendingEnrollBytes.current;
    if (!masterKeyBytes) throw new Error('Confirm your password first');
    try {
      const mode = await enroll({ masterKeyBytes, userId: user.id, username: user.username });
      setDeviceMode(mode);
      return mode;
    } finally {
      masterKeyBytes.fill(0);
      pendingEnrollBytes.current = null;
    }
  };

  const cancelBiometric = () => {
    pendingEnrollBytes.current?.fill(0);
    pendingEnrollBytes.current = null;
  };

  const disableBiometric = async () => {
    await disable(masterKey, user.id);
    const entry = await getEntry(user.id);
    setDeviceMode(entry?.mode ?? null);
  };

  const updateUser = (updatedUser) => setUser(updatedUser);

  const value = {
    user,
    masterKey,
    needsKeyRestore,
    needsBiometricUnlock,
    deviceMode,
    loading,
    login,
    signup,
    logout,
    unlockWithPassword,
    unlockWithBiometric,
    usePasswordInstead,
    prepareBiometric,
    enableBiometric,
    cancelBiometric,
    disableBiometric,
    updateUser,
    preferences,
    updatePreferences,
    timezone: user?.timezone || 'Australia/Sydney'
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
