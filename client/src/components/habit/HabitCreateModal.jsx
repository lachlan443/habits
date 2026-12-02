import React, { useState } from 'react';
import ColorPicker from './ColorPicker';
import FrequencySelector from './FrequencySelector';
import { habitService } from '../../services/habitService';
import { DEFAULT_COLOR } from '../../utils/colorPalette';
import { useAuth } from '../../context/AuthContext';

function HabitCreateModal({ onClose, onCreated }) {
  const { masterKey } = useAuth();
  const MAX_STORAGE = 128;
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [frequencyType, setFrequencyType] = useState('daily');
  const [frequencyDays, setFrequencyDays] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Habit name is required');
      return;
    }

    if (frequencyType === 'custom' && frequencyDays.length === 0) {
      setError('Please select at least one day');
      return;
    }

    setLoading(true);

    try {
      const habitData = {
        name: name.trim(),
        color,
        frequency_type: frequencyType,
        frequency_days: frequencyType === 'custom' ? frequencyDays : null
      };

      const newHabit = await habitService.createHabit(masterKey, habitData);
      onCreated(newHabit);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create habit');
    } finally {
      setLoading(false);
    }
  };

  const fieldLabelClass = "block mb-1.5 text-ink-muted text-sm font-medium";
  const inputClass = "w-full px-3 py-3 sm:py-2.5 border border-line rounded-lg sm:rounded text-base sm:text-sm box-border transition-colors focus:outline-none focus:border-brand";

  return (
    <div
      className="fixed inset-0 bg-black/50 flex justify-center items-end sm:items-center z-[2000]"
      onClick={onClose}
    >
      <div
        className="bg-white px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] sm:p-8 rounded-t-2xl sm:rounded-lg shadow-[0_8px_32px_rgba(0,0,0,0.2)] w-full max-w-[500px] max-h-[92vh] sm:max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden mx-auto mb-4 w-10 h-1 rounded-full bg-[#DDDDDD]" aria-hidden="true" />
        <h2 className="m-0 mb-5 sm:mb-6 text-xl sm:text-2xl font-semibold sm:font-normal text-ink">New Habit</h2>

        <form onSubmit={handleSubmit}>
          {error && (
            <div className="bg-danger-bg text-danger-text px-3 py-3 rounded mb-5 text-sm">
              {error}
            </div>
          )}

          <div className="mb-5">
            <label className={fieldLabelClass}>Habit Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, MAX_STORAGE))}
              placeholder="e.g., Exercise, Read, Meditate"
              maxLength={MAX_STORAGE}
              autoFocus
              className={inputClass}
            />
          </div>

          <div className="mb-5">
            <label className={fieldLabelClass}>Color</label>
            <ColorPicker selectedColor={color} onChange={setColor} />
          </div>

          <div className="mb-5">
            <label className={fieldLabelClass}>Frequency</label>
            <FrequencySelector
              frequencyType={frequencyType}
              frequencyDays={frequencyDays}
              onFrequencyTypeChange={setFrequencyType}
              onFrequencyDaysChange={setFrequencyDays}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-white text-ink-soft border border-line rounded-lg sm:rounded text-[15px] sm:text-sm cursor-pointer transition-all hover:bg-surface-hover hover:border-line-dark"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-brand-dark sm:bg-brand text-white border-none rounded-lg sm:rounded text-[15px] sm:text-sm font-medium cursor-pointer transition-colors hover:bg-brand-hover disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create Habit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default HabitCreateModal;
