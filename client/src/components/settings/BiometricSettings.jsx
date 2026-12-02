import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { isBiometricAvailable, biometricLabel } from '../../services/deviceUnlock';

const DESKTOP = {
  fieldLabelClass: "block mb-1.5 text-ink-muted text-sm font-medium",
  inputClass: "w-full px-3 py-2.5 border border-line rounded text-sm box-border transition-colors focus:outline-none focus:border-brand",
  sectionClass: "bg-white rounded-sm p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] mb-4",
  btnSave: "px-5 py-2.5 bg-brand text-white border-none rounded text-sm font-medium cursor-pointer transition-colors hover:bg-brand-hover disabled:opacity-60 disabled:cursor-not-allowed",
  btnSecondary: "px-5 py-2.5 bg-white text-ink border border-line rounded text-sm font-medium cursor-pointer transition-colors hover:bg-surface-hover disabled:opacity-60 disabled:cursor-not-allowed"
};

// Phone layout: same section, styled like the rest of the You screens.
const MOBILE = {
  fieldLabelClass: "block mb-1.5 text-[13px] font-semibold text-[#6B6B6B]",
  inputClass: "w-full h-12 px-3.5 rounded-xl border border-[#DDDDDD] bg-white text-base box-border focus:outline-none focus:border-[#2E7D32]",
  sectionClass: "bg-white border border-[#E5E5E5] rounded-2xl p-4",
  btnSave: "h-12 px-5 rounded-xl border-0 bg-[#2E7D32] text-white text-[15px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-default",
  btnSecondary: "h-12 px-5 rounded-xl border border-[#DDDDDD] bg-white text-[#1B1B1B] text-[15px] font-semibold cursor-pointer disabled:opacity-50"
};

// Settings section for Face ID unlock on this device. Hidden when the device
// has no platform authenticator or the page is not served over HTTPS.
function BiometricSettings({ variant = 'desktop' }) {
  const { fieldLabelClass, inputClass, sectionClass, btnSave, btnSecondary } = variant === 'mobile' ? MOBILE : DESKTOP;
  const { deviceMode, prepareBiometric, enableBiometric, cancelBiometric, disableBiometric } = useAuth();
  const [available, setAvailable] = useState(false);
  // idle -> password -> confirm (password checked, waiting for the Face ID tap)
  const [step, setStep] = useState('idle');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const label = biometricLabel();

  useEffect(() => {
    isBiometricAvailable().then(setAvailable);
  }, []);

  if (!available) return null;

  const enabled = deviceMode === 'lock' || deviceMode === 'prf';

  const handlePassword = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await prepareBiometric(password);
      setStep('confirm');
    } catch {
      setError('Incorrect password');
    } finally {
      setBusy(false);
      setPassword('');
    }
  };

  const handleEnable = async () => {
    setError('');
    setBusy(true);
    try {
      const mode = await enableBiometric();
      setStep('idle');
      setMessage(mode === 'prf'
        ? `${label} unlock is on. Your key on this device is protected by ${label}.`
        : `${label} lock is on. This device doesn't support key protection, so ${label} only guards opening the app.`);
    } catch (err) {
      setStep('idle');
      setError(`Couldn't set up ${label}. ${err?.message || ''}`.trim());
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    cancelBiometric();
    setStep('idle');
    setPassword('');
  };

  const handleDisable = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await disableBiometric();
      setMessage(`${label} unlock is off on this device.`);
    } catch {
      setError(`Couldn't turn off ${label}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={sectionClass}>
      <h3 className="m-0 mb-1 text-lg font-semibold text-ink">{label} unlock</h3>
      <p className="mt-1 mb-4 text-sm text-ink-soft">
        {deviceMode === 'prf' && `On. Your encryption key on this device can only be unlocked with ${label}.`}
        {deviceMode === 'lock' && `On (lock only). This device doesn't support key protection, so ${label} guards opening the app but the key is still stored on the device.`}
        {!enabled && `Unlock Habits on this device with ${label} instead of your password. Your password still works as a fallback.`}
      </p>

      {error && <p className="m-0 mb-3 text-danger text-sm">{error}</p>}
      {message && <p className="m-0 mb-3 text-brand text-sm">{message}</p>}

      {enabled && (
        <button type="button" onClick={handleDisable} disabled={busy} className={btnSecondary}>
          Turn off {label}
        </button>
      )}

      {!enabled && step === 'idle' && (
        <button type="button" onClick={() => setStep('password')} className={btnSave}>
          Turn on {label}
        </button>
      )}

      {!enabled && step === 'password' && (
        <form onSubmit={handlePassword}>
          <div className="mb-4">
            <label className={fieldLabelClass}>Confirm your password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              autoFocus
              className={inputClass}
            />
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !password} className={btnSave}>
              {busy ? 'Checking...' : 'Continue'}
            </button>
            <button type="button" onClick={handleCancel} className={btnSecondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {!enabled && step === 'confirm' && (
        <div className="flex gap-3">
          <button type="button" onClick={handleEnable} disabled={busy} className={btnSave}>
            {busy ? 'Setting up...' : `Set up ${label}`}
          </button>
          <button type="button" onClick={handleCancel} disabled={busy} className={btnSecondary}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

export default BiometricSettings;
