import { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plane,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { TRAVEL_PREFERENCES } from '../data/destinations';
import type { UserProfile, UserProfileStats } from '../types/travel';

interface ProfileViewProps {
  profile: UserProfile | null;
  stats: UserProfileStats | null;
  isAuthenticated: boolean;
  loading: boolean;
  onSaveProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onGoLogin: () => void;
  onGoSignup: () => void;
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'SGD', 'AUD', 'CAD'];
const TRAVEL_STYLES = ['Budget', 'Balanced', 'Comfort', 'Luxury'];

export function ProfileView({
  profile,
  stats,
  isAuthenticated,
  loading,
  onSaveProfile,
  onChangePassword,
  onDeleteAccount,
  onSignOut,
  onGoLogin,
  onGoSignup,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [homeAirport, setHomeAirport] = useState('');
  const [preferredCurrency, setPreferredCurrency] = useState('USD');
  const [travelStyle, setTravelStyle] = useState('Balanced');
  const [defaultTravelers, setDefaultTravelers] = useState(2);
  const [defaultBudget, setDefaultBudget] = useState(3200);
  const [preferredInterests, setPreferredInterests] = useState<string[]>([]);
  const [bio, setBio] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setHomeAirport(profile.homeAirport || '');
    setPreferredCurrency(profile.preferredCurrency || 'USD');
    setTravelStyle(profile.travelStyle || 'Balanced');
    setDefaultTravelers(profile.defaultTravelers || 2);
    setDefaultBudget(profile.defaultBudget || 3200);
    setPreferredInterests(profile.preferredInterests || []);
    setBio(profile.bio || '');
  }, [profile]);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 animate-fade-in">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-[#0B63E5]">
            <UserIcon className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Your Traveler Profile</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Sign in or create an account to save your home airport, preferred currency, default
            budget, and travel interests across every trip you plan.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoLogin}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE]"
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </button>
            <button
              type="button"
              onClick={onGoSignup}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5]"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !profile) {
    return (
      <div className="mx-auto flex max-w-[1200px] items-center justify-center gap-2 px-4 py-24 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-[#0B63E5]" />
        Loading your profile...
      </div>
    );
  }

  const initials = (profile.displayName || profile.email || 'T')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const toggleInterest = (pref: string) => {
    setPreferredInterests((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSaveSuccess(false);

    if (displayName.trim().length < 2) {
      setProfileError('Display name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        homeAirport: homeAirport.trim(),
        preferredCurrency,
        travelStyle,
        preferredInterests,
        defaultTravelers,
        defaultBudget,
        bio: bio.trim(),
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);

    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwError('New password needs 8+ characters, 1 uppercase letter, and 1 number.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSaving(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwMessage('Password updated successfully.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAccount();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 animate-fade-in">
      {/* Header Summary Card */}
      <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-2xl object-cover border border-slate-200"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#0B63E5] text-xl font-bold text-white">
              {initials}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {profile.displayName}
            </h1>
            <p className="text-sm text-slate-600">{profile.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              Signed in via {profile.authProvider === 'google' ? 'Google' : 'Email & Password'} ·
              Member since {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {/* Real Aggregated Travel Stats */}
      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Saved Trips</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats?.totalTrips ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Destinations</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats?.destinationsCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Days Planned</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats?.totalDaysPlanned ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Planned Budget</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            ${(stats?.totalEstimatedSpend ?? 0).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editable Preferences Form */}
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-8"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900">Traveler Profile & Defaults</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              These defaults automatically pre-fill new trips in the planner.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
              />
            </div>

            <div>
              <label htmlFor="profile-airport" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Plane className="h-3.5 w-3.5 text-slate-400" />
                Default departure city
              </label>
              <input
                id="profile-airport"
                type="text"
                value={homeAirport}
                onChange={(e) => setHomeAirport(e.target.value)}
                placeholder="e.g., New York, London, Bengaluru"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
              />
            </div>

            <div>
              <label htmlFor="profile-currency" className="mb-1.5 block text-xs font-medium text-slate-700">
                Preferred currency
              </label>
              <select
                id="profile-currency"
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B63E5] focus:bg-white focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-style" className="mb-1.5 block text-xs font-medium text-slate-700">
                Travel style
              </label>
              <select
                id="profile-style"
                value={travelStyle}
                onChange={(e) => setTravelStyle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B63E5] focus:bg-white focus:outline-none"
              >
                {TRAVEL_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-travelers" className="mb-1.5 block text-xs font-medium text-slate-700">
                Default travelers
              </label>
              <input
                id="profile-travelers"
                type="number"
                min={1}
                max={12}
                value={defaultTravelers}
                onChange={(e) =>
                  setDefaultTravelers(Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-[#0B63E5] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-budget" className="mb-1.5 block text-xs font-medium text-slate-700">
                Default trip budget (USD)
              </label>
              <input
                id="profile-budget"
                type="number"
                min={400}
                max={50000}
                step={100}
                value={defaultBudget}
                onChange={(e) =>
                  setDefaultBudget(Math.max(400, Math.min(50000, Number(e.target.value) || 400)))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-[#0B63E5] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-700">Favorite travel interests</p>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_PREFERENCES.map((pref) => {
                const active = preferredInterests.includes(pref);
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => toggleInterest(pref)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0B63E5] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {pref}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="profile-bio" className="mb-1.5 block text-xs font-medium text-slate-700">
              Short travel note (optional)
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g., Prefer morning sightseeing, walkable boutique neighborhoods, and vegetarian-friendly dining."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
            />
          </div>

          {profileError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {profileError}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>

            {saveSuccess && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-4 w-4" />
                Saved to profile
              </span>
            )}
          </div>
        </form>

        {/* Security & Account Column */}
        <div className="space-y-6 lg:col-span-4">
          {profile.authProvider === 'password' ? (
            <form
              onSubmit={handlePasswordSubmit}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
            >
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0B63E5]" />
                <h2 className="text-base font-bold text-slate-900">Change Password</h2>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Current password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#0B63E5] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  New password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars, uppercase & number"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#0B63E5] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Confirm new password
                </label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#0B63E5] focus:bg-white focus:outline-none"
                />
              </div>

              {pwError && <p className="text-xs text-red-600">{pwError}</p>}
              {pwMessage && <p className="text-xs font-medium text-emerald-700">{pwMessage}</p>}

              <button
                type="submit"
                disabled={pwSaving}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5] disabled:opacity-50"
              >
                {pwSaving ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0B63E5]" />
                <h2 className="text-base font-bold text-slate-900">Account Security</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Your account is secured through Google Sign-In. Manage your password and
                two-factor security directly in your Google Account settings.
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-red-200/80 bg-white p-6">
            <div className="flex items-center gap-2 text-red-700">
              <Trash2 className="h-4 w-4" />
              <h2 className="text-base font-bold">Delete Account</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Permanently deletes your TripMate AI profile, saved itineraries, and chat history
              from PostgreSQL.
            </p>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="mt-4 w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
              >
                Delete My Account
              </button>
            ) : (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-red-700">
                  Are you sure? This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
