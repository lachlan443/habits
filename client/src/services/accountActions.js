import { authService } from './authService';
import {
  generateSalt,
  derivePasswordKey,
  encryptMasterKey,
  decryptMasterKey
} from './encryption';

export class WrongPasswordError extends Error {}

/**
 * Change the account password. The master key is unwrapped with the old
 * password and re-wrapped with the new one in the browser, so the server
 * never sees the key or any habit name. Throws WrongPasswordError when the
 * current password doesn't unlock the key.
 */
export async function changePassword(oldPassword, newPassword) {
  const keyData = await authService.getKey();
  const oldPasswordKey = await derivePasswordKey(oldPassword, keyData.encryption_salt);
  let masterKeyBytes;
  try {
    masterKeyBytes = await decryptMasterKey(keyData.encrypted_master_key, oldPasswordKey);
  } catch {
    throw new WrongPasswordError('Current password is incorrect');
  }
  const newSalt = generateSalt();
  const newPasswordKey = await derivePasswordKey(newPassword, newSalt);
  const newEncryptedMasterKey = await encryptMasterKey(masterKeyBytes, newPasswordKey);
  await authService.changePassword(oldPassword, newPassword, newSalt, newEncryptedMasterKey);
}

/** Same rules as the desktop settings form. Returns an error message or ''. */
export function validateNewPassword(oldPassword, newPassword, confirmPassword) {
  if (!oldPassword || !newPassword || !confirmPassword) return 'Please fill in all password fields';
  if (newPassword !== confirmPassword) return 'Passwords do not match';
  if (newPassword.length < 8) return 'Password must be at least 8 characters';
  return '';
}
