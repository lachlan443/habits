import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { biometricLabel } from '../../services/deviceUnlock';

// Shown on launch when this device has Face ID unlock turned on. iOS only
// allows the Face ID prompt from a tap, so it waits for the button.
function BiometricUnlockScreen() {
  const { unlockWithBiometric, usePasswordInstead, logout, user } = useAuth();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const label = biometricLabel();

  const handleUnlock = async () => {
    setError('');
    setLoading(true);
    try {
      await unlockWithBiometric();
    } catch {
      setError(`${label} didn't work. Try again or use your password.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-screen flex-col gap-4 px-6">
      <h2 className="m-0 text-xl font-semibold text-ink">Habits is locked</h2>
      {user?.username && (
        <p className="m-0 text-sm text-ink-soft">Signed in as <span className="font-medium text-ink">{user.username}</span></p>
      )}
      <div className="flex flex-col gap-3 w-full max-w-[280px]">
        <button
          type="button"
          onClick={handleUnlock}
          disabled={loading}
          className="py-2.5 rounded border-none bg-brand text-white text-base cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed hover:bg-brand-hover"
        >
          {loading ? 'Unlocking...' : `Unlock with ${label}`}
        </button>
        {error && <p className="m-0 text-danger text-sm text-center">{error}</p>}
        <button
          type="button"
          onClick={usePasswordInstead}
          className="bg-transparent border-none text-ink-soft cursor-pointer text-sm hover:text-ink"
        >
          Use password instead
        </button>
        <button
          type="button"
          onClick={logout}
          className="bg-transparent border-none text-ink-soft cursor-pointer text-sm hover:text-ink"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}

export default BiometricUnlockScreen;
