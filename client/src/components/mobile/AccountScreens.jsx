import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SubPage, Field, inputClass, PrimaryButton, SecondaryButton, Notice } from './MobileUI';
import BiometricSettings from '../settings/BiometricSettings';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { changePassword, validateNewPassword, WrongPasswordError } from '../../services/accountActions';
import { getTimezoneList, detectUserTimezone } from '../../utils/timezoneUtils';

// One screen per setting, each opened from You and returning to it.

const apiError = (err, fallback) => err?.response?.data?.error || fallback;

export function UsernameScreen() {
  const { user, updateUser } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const trimmed = username.trim();
  const unchanged = trimmed === user?.username;

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!trimmed) { setError('Username cannot be empty'); return; }
    setBusy(true);
    try {
      await authService.updateUsername(trimmed);
      updateUser({ ...user, username: trimmed });
      setSuccess('Username saved');
    } catch (err) {
      setError(apiError(err, 'Failed to update username'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage title="Username" backLabel="You" fallback="/you">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Notice kind="error">{error}</Notice>
        <Notice kind="success">{success}</Notice>
        <Field label="Username" hint="You use this to log in.">
          <input
            className={inputClass}
            value={username}
            onChange={e => { setUsername(e.target.value); setSuccess(''); }}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            spellCheck={false}
          />
        </Field>
        <PrimaryButton disabled={busy || unchanged || !trimmed}>{busy ? 'Saving…' : 'Save'}</PrimaryButton>
      </form>
    </SubPage>
  );
}

export function TimezoneScreen() {
  const { user, updateUser } = useAuth();
  const current = user?.timezone || 'Australia/Sydney';
  const [timezone, setTimezone] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const device = detectUserTimezone();
  const zones = getTimezoneList();

  const save = async (tz) => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await authService.updateTimezone(tz);
      updateUser({ ...user, timezone: tz });
      setTimezone(tz);
      setSuccess(`Timezone set to ${tz.replace(/_/g, ' ')}. "Today" now follows this timezone.`);
    } catch (err) {
      setError(apiError(err, 'Failed to update timezone'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage title="Timezone" backLabel="You" fallback="/you">
      <Notice kind="error">{error}</Notice>
      <Notice kind="success">{success}</Notice>
      <p className="m-0 text-sm text-[#6B6B6B]">Decides when a new day starts for your habits.</p>
      {device && device !== current && (
        <SecondaryButton onClick={() => save(device)} disabled={busy}>
          Use this device's timezone ({device.replace(/_/g, ' ')})
        </SecondaryButton>
      )}
      <form onSubmit={e => { e.preventDefault(); save(timezone); }} className="flex flex-col gap-4">
        <Field label="Timezone">
          <select className={`${inputClass} cursor-pointer`} value={timezone} onChange={e => { setTimezone(e.target.value); setSuccess(''); }}>
            {zones.map(z => <option key={z.value} value={z.value}>{z.label}</option>)}
          </select>
        </Field>
        <PrimaryButton disabled={busy || timezone === current}>{busy ? 'Saving…' : 'Save'}</PrimaryButton>
      </form>
    </SubPage>
  );
}

export function PasswordScreen() {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const invalid = validateNewPassword(oldPassword, newPassword, confirmPassword);
    if (invalid) { setError(invalid); return; }
    setBusy(true);
    try {
      await changePassword(oldPassword, newPassword);
      setSuccess('Password changed');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof WrongPasswordError ? err.message : apiError(err, 'Failed to change password'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage title="Password" backLabel="You" fallback="/you">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Notice kind="error">{error}</Notice>
        <Notice kind="success">{success}</Notice>
        <Field label="Current password">
          <input type="password" className={inputClass} value={oldPassword} onChange={e => setOldPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <Field label="New password" hint="At least 8 characters.">
          <input type="password" className={inputClass} value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <input type="password" className={inputClass} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" />
        </Field>
        <PrimaryButton disabled={busy}>{busy ? 'Changing…' : 'Change password'}</PrimaryButton>
        <p className="m-0 text-xs text-[#6B6B6B]">Your habits stay encrypted: the key is re-locked with the new password on this device.</p>
      </form>
    </SubPage>
  );
}

export function SecurityScreen() {
  return (
    <SubPage title="Face ID" backLabel="You" fallback="/you">
      <BiometricSettings variant="mobile" />
    </SubPage>
  );
}

export function DeleteAccountScreen() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmed = typed.trim() === user?.username;

  const remove = async (e) => {
    e.preventDefault();
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      await authService.deleteAccount();
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(apiError(err, 'Failed to delete account'));
      setBusy(false);
    }
  };

  return (
    <SubPage title="Delete account" backLabel="You" fallback="/you">
      <form onSubmit={remove} className="flex flex-col gap-4">
        <Notice kind="error">{error}</Notice>
        <p className="m-0 text-[15px] leading-normal">
          This permanently deletes your account, every habit and all history. It can't be undone.
        </p>
        <Field label={`Type ${user?.username} to confirm`}>
          <input className={inputClass} value={typed} onChange={e => setTyped(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
        <PrimaryButton danger disabled={!confirmed || busy}>{busy ? 'Deleting…' : 'Delete account'}</PrimaryButton>
      </form>
    </SubPage>
  );
}
