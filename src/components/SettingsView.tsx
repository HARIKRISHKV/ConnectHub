import { useState, type FormEvent } from 'react';
import { Shield, KeyRound, UserCog, Trash2, Check } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { AuthUser } from '../types';

interface SettingsViewProps {
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onAccountDeleted: () => void;
  onOpenProfile: () => void;
}

export function SettingsView({
  currentUser,
  onUserUpdated,
  onAccountDeleted,
  onOpenProfile,
}: SettingsViewProps) {
  // Account & privacy form
  const [username, setUsername] = useState(currentUser.username);
  const [email, setEmail] = useState(currentUser.email);
  const [isPrivate, setIsPrivate] = useState(currentUser.isPrivate);
  const [showOnlineStatus, setShowOnlineStatus] = useState(currentUser.showOnlineStatus);
  const [allowMessagesFrom, setAllowMessagesFrom] = useState<string>(
    currentUser.allowMessagesFrom
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Delete account form
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsError('');
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/users/me/settings', {
        method: 'PATCH',
        body: { username, email, isPrivate, showOnlineStatus, allowMessagesFrom },
      });
      onUserUpdated(res.user);
      setSettingsMsg('Account and privacy settings saved.');
    } catch (err) {
      setSettingsError(err instanceof ApiError ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordMsg('');
    setPasswordError('');
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/users/me/password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setPasswordMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    try {
      await apiRequest('/api/users/me', {
        method: 'DELETE',
        body: { password: deletePassword },
      });
      onAccountDeleted();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Failed to delete account.');
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Account Settings</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage credentials, privacy controls, and security preferences.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
        >
          Edit Public Profile
        </button>
      </div>

      {/* Account & Privacy Card */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <UserCog className="w-4 h-4 text-slate-500" />
          <h2 className="font-display font-semibold text-base text-slate-900">
            Account & Privacy
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="set-username" className="block text-xs font-medium text-slate-700">
              Username
            </label>
            <input
              id="set-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="set-email" className="block text-xs font-medium text-slate-700">
              Email address
            </label>
            <input
              id="set-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-semibold text-slate-800">Privacy Preferences</span>
          </div>

          <label className="flex items-start justify-between gap-4 py-2 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900">Private account</p>
              <p className="text-xs text-slate-500">
                Only people who follow you can view your profile posts.
              </p>
            </div>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="mt-1 h-4 w-4 accent-blue-600 rounded"
            />
          </label>

          <label className="flex items-start justify-between gap-4 py-2 border-t border-slate-100 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900">Show online presence</p>
              <p className="text-xs text-slate-500">
                Let others see when you are actively connected on ConnectHub.
              </p>
            </div>
            <input
              type="checkbox"
              checked={showOnlineStatus}
              onChange={(e) => setShowOnlineStatus(e.target.checked)}
              className="mt-1 h-4 w-4 accent-blue-600 rounded"
            />
          </label>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <div>
              <p className="text-sm font-medium text-slate-900">Direct messages</p>
              <p className="text-xs text-slate-500">Choose who can start a private chat with you.</p>
            </div>
            <select
              value={allowMessagesFrom}
              onChange={(e) => setAllowMessagesFrom(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="EVERYONE">Everyone on ConnectHub</option>
              <option value="FOLLOWING">Only people I follow</option>
            </select>
          </div>
        </div>

        {settingsError ? <p className="text-xs text-red-600">{settingsError}</p> : null}
        {settingsMsg ? (
          <p className="text-xs text-emerald-700 inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" />
            {settingsMsg}
          </p>
        ) : null}

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Password Update Card */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <KeyRound className="w-4 h-4 text-slate-500" />
          <h2 className="font-display font-semibold text-base text-slate-900">Change Password</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">Current password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">New password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">Confirm new</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {passwordError ? <p className="text-xs text-red-600">{passwordError}</p> : null}
        {passwordMsg ? <p className="text-xs text-emerald-700">{passwordMsg}</p> : null}

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>

      {/* Danger Zone */}
      <form
        onSubmit={handleDeleteAccount}
        className="bg-white border border-red-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <Trash2 className="w-4 h-4 text-red-600" />
          <h2 className="font-display font-semibold text-base text-red-700">Delete Account</h2>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Permanently delete your ConnectHub account, posts, comments, bookmarks, and messages. This action cannot be undone.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Confirm with your current password"
            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          />
          <button
            type="submit"
            disabled={deleting || !deletePassword}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
          >
            {deleting ? 'Deleting...' : 'Delete My Account'}
          </button>
        </div>
        {deleteError ? <p className="text-xs text-red-600">{deleteError}</p> : null}
      </form>
    </div>
  );
}
