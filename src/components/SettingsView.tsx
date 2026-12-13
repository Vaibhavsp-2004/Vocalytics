import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteAllUserData, updateUserProfile } from '../services/firestoreService';
import type { ExperienceLevel, ThemeMode, UserProfile } from '../types';

interface SettingsViewProps {
  userProfile: UserProfile;
  sessionCount: number;
  resumeCount: number;
  onProfileUpdated: (updated: UserProfile) => void;
  onDataCleared: () => void;
  onThemeChange: (theme: ThemeMode) => void;
}

const LEVELS: ExperienceLevel[] = [
  'Student',
  'Early Career',
  'Mid-Level',
  'Senior',
  'Executive',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  userProfile,
  sessionCount,
  resumeCount,
  onProfileUpdated,
  onDataCleared,
  onThemeChange,
}) => {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [targetRole, setTargetRole] = useState(userProfile.targetRole);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    userProfile.experienceLevel,
  );
  const [targetWpmMin, setTargetWpmMin] = useState(userProfile.targetWpmMin);
  const [targetWpmMax, setTargetWpmMax] = useState(userProfile.targetWpmMax);
  const [enableWebcamAnalysis, setEnableWebcamAnalysis] = useState(
    userProfile.enableWebcamAnalysis,
  );
  const [saveTranscriptsOnly, setSaveTranscriptsOnly] = useState(
    userProfile.saveTranscriptsOnly,
  );
  const [theme, setTheme] = useState<ThemeMode>(userProfile.theme);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);

    try {
      const safeMin = Math.max(70, Math.min(180, Number(targetWpmMin) || 110));
      const safeMax = Math.max(safeMin + 10, Math.min(220, Number(targetWpmMax) || 145));

      const updates = {
        displayName: displayName.trim().slice(0, 110) || 'Speaker',
        targetRole: targetRole.trim().slice(0, 110) || 'Software Engineer',
        experienceLevel,
        targetWpmMin: safeMin,
        targetWpmMax: safeMax,
        enableWebcamAnalysis,
        saveTranscriptsOnly,
        theme,
      };

      await updateUserProfile(userProfile.uid, updates);
      onThemeChange(theme);
      onProfileUpdated({ ...userProfile, ...updates });
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update preferences.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAllData() {
    setClearing(true);
    setErrorMsg(null);
    try {
      await deleteAllUserData(userProfile.uid);
      setConfirmClear(false);
      onDataCleared();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear user data.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Profile & Privacy Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure coaching targets, theme preference, camera privacy, and stored session data.
        </p>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm">
          {errorMsg}
        </div>
      )}

      {savedNotice && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 text-sm">
          Preferences saved successfully.
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-name"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Display Name
            </label>
            <input
              id="settings-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-role"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Target Role
            </label>
            <input
              id="settings-role"
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-level"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Experience Level
            </label>
            <select
              id="settings-level"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-theme"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Interface Theme
            </label>
            <select
              id="settings-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="light">Light Theme</option>
              <option value="dark">Dark Theme</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-wpm-min"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Target Min Pace (WPM)
            </label>
            <input
              id="settings-wpm-min"
              type="number"
              min={70}
              max={180}
              value={targetWpmMin}
              onChange={(e) => setTargetWpmMin(Number(e.target.value))}
              className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-wpm-max"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Target Max Pace (WPM)
            </label>
            <input
              id="settings-wpm-max"
              type="number"
              min={90}
              max={220}
              value={targetWpmMax}
              onChange={(e) => setTargetWpmMax(Number(e.target.value))}
              className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Privacy Controls
          </div>

          <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={enableWebcamAnalysis}
              onChange={(e) => setEnableWebcamAnalysis(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Enable webcam eye-contact & facial orientation analysis by default</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={saveTranscriptsOnly}
              onChange={(e) => setSaveTranscriptsOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Retain transcripts and telemetry only (never retain raw audio or video)</span>
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Data Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Data Management
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          You currently have {sessionCount} saved coaching sessions and {resumeCount} uploaded resume profiles stored privately under your account ({userProfile.email}).
        </p>

        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete All Session History & Resumes</span>
          </button>
        ) : (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-red-700 dark:text-red-300">
              Confirm permanent deletion of all sessions, resumes, plans, and exercise logs?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAllData}
                disabled={clearing}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {clearing ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
