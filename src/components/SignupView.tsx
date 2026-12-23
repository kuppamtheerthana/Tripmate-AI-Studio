import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Plane,
  User,
} from 'lucide-react';
import { POPULAR_DESTINATIONS } from '../data/destinations';
import type { UserProfile, UserProfileStats } from '../types/travel';

interface SignupViewProps {
  onSuccess: (payload: { profile: UserProfile; stats: UserProfileStats }) => void;
  onGoogleSignIn: () => Promise<void>;
  onGoLogin: () => void;
  onGoHome: () => void;
}

interface SignupErrors {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function SignupView({
  onSuccess,
  onGoogleSignIn,
  onGoLogin,
  onGoHome,
}: SignupViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [homeAirport, setHomeAirport] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const validate = () => {
    const next: SignupErrors = {};
    if (displayName.trim().length < 2) {
      next.displayName = 'Enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!hasMinLen || !hasUpper || !hasNumber) {
      next.password = 'Password must meet all requirements below.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TripMateAI',
        },
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: email.trim().toLowerCase(),
          password,
          homeAirport: homeAirport.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        profile?: UserProfile;
        stats?: UserProfileStats;
        error?: string;
      };
      if (!res.ok || !json.profile) {
        throw new Error(json.error || 'Unable to create your account.');
      }
      onSuccess({
        profile: json.profile,
        stats: json.stats ?? {
          totalTrips: 0,
          totalDaysPlanned: 0,
          totalEstimatedSpend: 0,
          destinationsCount: 0,
          averageTripCost: 0,
          budgetHeadroom: 0,
        },
      });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to register right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    setGoogleLoading(true);
    try {
      await onGoogleSignIn();
    } catch {
      setServerError('Google Sign-In was cancelled or unavailable.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const sideImage = POPULAR_DESTINATIONS[2]?.image ?? POPULAR_DESTINATIONS[0].image;

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 lg:py-14 animate-fade-in">
      <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left Visual Column */}
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-sky-700 to-[#0B63E5] lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
          <img
            src={sideImage}
            alt="Alpine lake and mountains under bright blue sky"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-slate-900/25" />

          <div className="relative z-10 p-8">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-2 text-lg font-bold text-white"
            >
              <Compass className="h-5 w-5 text-sky-300" />
              <span>TripMate AI</span>
            </button>
          </div>

          <div className="relative z-10 p-8 text-white">
            <h2 className="text-2xl font-bold leading-snug">
              Build a personalized travel workspace in seconds
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-100">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <span>Save unlimited multi-agent itineraries to PostgreSQL</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <span>Store your home airport, budget, and travel interests</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <span>Refine trips anytime with conversation history preserved</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7 lg:p-12">
          <div className="mx-auto w-full max-w-md">
            <p className="text-xs font-medium text-[#0B63E5]">Get Started</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Join TripMate AI to save plans, track budgets, and customize travel defaults.
            </p>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={googleLoading || submitting}
              className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#0B63E5]" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>Sign up with Google</span>
            </button>

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              <span>or register with email</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="signup-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (errors.displayName) setErrors((p) => ({ ...p, displayName: undefined }));
                      }}
                      placeholder="Aarav Nair"
                      className={`w-full rounded-xl border bg-slate-50/70 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
                        errors.displayName
                          ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                          : 'border-slate-200 focus:border-[#0B63E5] focus:ring-[#0B63E5]/15'
                      }`}
                    />
                  </div>
                  {errors.displayName && (
                    <p className="mt-1 text-xs text-red-600">{errors.displayName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="signup-airport" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Home city (optional)
                  </label>
                  <div className="relative">
                    <Plane className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      id="signup-airport"
                      type="text"
                      value={homeAirport}
                      onChange={(e) => setHomeAirport(e.target.value)}
                      placeholder="New York"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="signup-email" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                    }}
                    placeholder="you@example.com"
                    className={`w-full rounded-xl border bg-slate-50/70 py-2.5 pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
                      errors.email
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-slate-200 focus:border-[#0B63E5] focus:ring-[#0B63E5]/15'
                    }`}
                  />
                </div>
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>

              <div>
                <label htmlFor="signup-password" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    placeholder="Create a strong password"
                    className={`w-full rounded-xl border bg-slate-50/70 py-2.5 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
                      errors.password
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-slate-200 focus:border-[#0B63E5] focus:ring-[#0B63E5]/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-2.5 right-3 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <span className={hasMinLen ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                    {hasMinLen ? '✓ ' : '· '}8+ characters
                  </span>
                  <span className={hasUpper ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                    {hasUpper ? '✓ ' : '· '}1 uppercase letter
                  </span>
                  <span className={hasNumber ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                    {hasNumber ? '✓ ' : '· '}1 number
                  </span>
                </div>
                {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
              </div>

              <div>
                <label htmlFor="signup-confirm" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    id="signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) {
                        setErrors((p) => ({ ...p, confirmPassword: undefined }));
                      }
                    }}
                    placeholder="Re-enter your password"
                    className={`w-full rounded-xl border bg-slate-50/70 py-2.5 pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
                      errors.confirmPassword
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-slate-200 focus:border-[#0B63E5] focus:ring-[#0B63E5]/15'
                    }`}
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-600">{errors.confirmPassword}</p>
                )}
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
                >
                  {serverError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onGoLogin}
                className="font-semibold text-[#0B63E5] hover:underline"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
