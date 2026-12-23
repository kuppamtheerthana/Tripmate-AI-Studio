import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Compass, LogIn, Menu, User as UserIcon, X } from 'lucide-react';
import { AgentProgressView } from './components/AgentProgressView';
import { BudgetView } from './components/BudgetView';
import { CompareView } from './components/CompareView';
import { DashboardView } from './components/DashboardView';
import { HomeView } from './components/HomeView';
import { LoginView } from './components/LoginView';
import { OverviewDashboardView } from './components/OverviewDashboardView';
import { ProfileView } from './components/ProfileView';
import { SavedTripsView } from './components/SavedTripsView';
import { SignupView } from './components/SignupView';
import {
  auth,
  authFetch,
  logOut,
  optionalAuthFetch,
  signInWithGoogle,
} from './lib/firebase';
import type {
  AgentStepRecord,
  SavedTripRecord,
  TravelPlan,
  TripMessageRecord,
  TripRequestPayload,
  UserProfile,
  UserProfileStats,
} from './types/travel';

type ViewId =
  | 'home'
  | 'dashboard'
  | 'itinerary'
  | 'budget'
  | 'compare'
  | 'saved'
  | 'profile'
  | 'login'
  | 'signup';

const VIEW_TO_PATH: Record<ViewId, string> = {
  home: '/',
  dashboard: '/dashboard',
  itinerary: '/itinerary',
  budget: '/budget',
  compare: '/compare',
  saved: '/saved',
  profile: '/profile',
  login: '/login',
  signup: '/signup',
};

const PATH_TO_VIEW: Record<string, ViewId> = {
  '/': 'home',
  '/dashboard': 'dashboard',
  '/itinerary': 'itinerary',
  '/budget': 'budget',
  '/compare': 'compare',
  '/saved': 'saved',
  '/profile': 'profile',
  '/login': 'login',
  '/signup': 'signup',
};

function pathToView(pathname: string): ViewId {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PATH_TO_VIEW[normalized.toLowerCase()] ?? 'home';
}

function recalculateClientBudget(plan: TravelPlan, overrides?: Partial<TravelPlan>): TravelPlan {
  const next = { ...plan, ...overrides };
  const travelers = Math.max(1, next.travelers);
  const days = Math.max(1, next.days);
  const nights = Math.max(1, days - 1);
  const rooms = Math.max(1, Math.ceil(travelers / 2));

  const selectedFlight =
    next.flights.find((f) => f.id === next.selectedFlightId) ?? next.flights[0];
  const selectedHotel =
    next.hotels.find((h) => h.id === next.selectedHotelId) ?? next.hotels[0];

  const transportation = Math.round((selectedFlight?.pricePerPerson ?? 450) * travelers);
  const accommodation = Math.round((selectedHotel?.pricePerNight ?? 140) * nights * rooms);

  let itineraryCost = 0;
  let foodSum = 0;
  for (const day of next.itinerary) {
    for (const act of day.activities) {
      const cat = (act.category || '').toLowerCase();
      if (cat.includes('food') || cat.includes('dining') || cat.includes('cafe')) {
        foodSum += Math.max(0, act.estimatedCost || 0) * travelers;
      } else {
        itineraryCost += Math.max(0, act.estimatedCost || 0) * travelers;
      }
    }
  }

  const baseDailyFood =
    selectedHotel?.tier === 'Luxury'
      ? 95
      : selectedHotel?.tier === 'Boutique'
        ? 68
        : selectedHotel?.tier === 'Budget'
          ? 34
          : 52;

  const food = Math.round(Math.max(foodSum, baseDailyFood * days * travelers));
  const sightseeing = Math.round(Math.max(itineraryCost, 35 * days * travelers));
  const localTransport = Math.round(18 * days * travelers);
  const other = Math.round(
    (transportation + accommodation + food + sightseeing + localTransport) * 0.06,
  );
  const total = transportation + accommodation + food + sightseeing + localTransport + other;
  const perPerson = Math.round(total / travelers);

  let status: TravelPlan['budget']['status'] = 'On Budget';
  if (total < next.budgetTarget * 0.94) status = 'Under Budget';
  else if (total > next.budgetTarget * 1.04) status = 'Over Budget';

  return {
    ...next,
    budget: {
      ...next.budget,
      transportation,
      accommodation,
      food,
      sightseeing,
      localTransport,
      other,
      total,
      perPerson,
      budgetTarget: next.budgetTarget,
      status,
    },
  };
}

export default function App() {
  const [view, setView] = useState<ViewId>(() =>
    typeof window !== 'undefined' ? pathToView(window.location.pathname) : 'home',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Unified authentication state (Firebase Google OR PostgreSQL email/password session)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileStats, setProfileStats] = useState<UserProfileStats | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const isAuthenticated = Boolean(firebaseUser || profile);

  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
  const [currentPrompt, setCurrentPrompt] = useState('');
  const [currentPlan, setCurrentPlan] = useState<TravelPlan | null>(null);
  const [messages, setMessages] = useState<TripMessageRecord[]>([]);
  const [checkpoints, setCheckpoints] = useState<AgentStepRecord[]>([]);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [activeAgentStep, setActiveAgentStep] = useState<number | null>(null);
  const [liveSteps, setLiveSteps] = useState<AgentStepRecord[]>([]);
  const [generateDestinationLabel, setGenerateDestinationLabel] = useState('');
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isChatSending, setIsChatSending] = useState(false);

  const [savedTrips, setSavedTrips] = useState<SavedTripRecord[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const fetchProfileAndStats = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await authFetch('/api/profile');
      if (!res.ok) return;
      const json = (await res.json()) as {
        profile?: UserProfile;
        stats?: UserProfileStats;
      };
      if (json.profile) setProfile(json.profile);
      if (json.stats) setProfileStats(json.stats);
    } catch (err) {
      console.error('Could not load user profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  const fetchSavedTrips = useCallback(async () => {
    setLoadingSaved(true);
    setSavedError(null);
    try {
      const res = await authFetch('/api/trips');
      const json = (await res.json()) as { trips?: SavedTripRecord[]; error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not load saved trips.');
      setSavedTrips(json.trips ?? []);
    } catch (err) {
      setSavedError(err instanceof Error ? err.message : 'Unable to load saved trips.');
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  const restoreServerSession = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await optionalAuthFetch('/api/auth/session');
      if (!res.ok) return;
      const json = (await res.json()) as {
        authenticated?: boolean;
        profile?: UserProfile | null;
        stats?: UserProfileStats | null;
      };
      if (json.authenticated && json.profile) {
        setProfile(json.profile);
        setProfileStats(json.stats ?? null);
        fetchSavedTrips();
      } else if (!auth.currentUser) {
        setProfile(null);
        setProfileStats(null);
        setSavedTrips([]);
      }
    } catch (err) {
      console.error('Could not restore session:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, [fetchSavedTrips]);

  useEffect(() => {
    const handlePopState = () => {
      setView(pathToView(window.location.pathname));
      setMobileMenuOpen(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setFirebaseUser(nextUser);
      if (nextUser) {
        fetchProfileAndStats();
        fetchSavedTrips();
      } else {
        restoreServerSession();
      }
    });
    return unsub;
  }, [fetchProfileAndStats, fetchSavedTrips, restoreServerSession]);

  useEffect(() => {
    if ((view === 'saved' || view === 'dashboard') && isAuthenticated) {
      fetchSavedTrips();
      fetchProfileAndStats();
    } else if (view === 'profile' && isAuthenticated) {
      fetchProfileAndStats();
    }
  }, [view, isAuthenticated, fetchSavedTrips, fetchProfileAndStats]);

  const navigate = useCallback((nextView: ViewId, options?: { replace?: boolean }) => {
    const targetPath = VIEW_TO_PATH[nextView];
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      if (options?.replace) {
        window.history.replaceState({ view: nextView }, '', targetPath);
      } else {
        window.history.pushState({ view: nextView }, '', targetPath);
      }
    }
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePasswordAuthSuccess = (payload: {
    profile: UserProfile;
    stats: UserProfileStats;
  }) => {
    setProfile(payload.profile);
    setProfileStats(payload.stats);
    showToast(`Welcome, ${payload.profile.displayName}!`);
    navigate('dashboard');
    fetchSavedTrips();
  };

  const handleGoogleSignIn = async () => {
    await signInWithGoogle();
    showToast('Signed in with Google.');
    navigate('dashboard');
  };

  const handleSignOut = async () => {
    try {
      await optionalAuthFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network hiccup and clear client state anyway
    }
    try {
      await logOut();
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
    setProfile(null);
    setProfileStats(null);
    setSavedTrips([]);
    setIsSaved(false);
    showToast('Signed out.');
    navigate('home');
  };

  const handleSaveProfile = async (updates: Partial<UserProfile>) => {
    const res = await authFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const json = (await res.json()) as { profile?: UserProfile; error?: string };
    if (!res.ok || !json.profile) {
      throw new Error(json.error || 'Could not save profile changes.');
    }
    setProfile(json.profile);
    showToast('Profile updated.');
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    const res = await authFetch('/api/profile/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(json.error || 'Could not change password.');
    }
    showToast('Password updated.');
  };

  const handleDeleteAccount = async () => {
    const res = await authFetch('/api/profile', { method: 'DELETE' });
    if (!res.ok) {
      showToast('Unable to delete account right now.');
      return;
    }
    await handleSignOut();
    showToast('Account deleted.');
  };

  const handleGenerateTrip = async (payload: TripRequestPayload) => {
    setIsGenerating(true);
    setGenerateError(null);
    setLiveSteps([]);
    setActiveAgentStep(1);
    setGenerateDestinationLabel(payload.destination || 'custom');
    setCurrentPrompt(payload.prompt);
    setMessages([]);
    setIsChatOpen(false);

    try {
      const response = await optionalAuthFetch('/api/trips/generate-stream', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Unable to generate your travel plan.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventType = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine) as Record<string, unknown>;
          if (eventType === 'progress') {
            const pType = parsed.type as string;
            const stepIndex = Number(parsed.stepIndex);
            const agentName = String(parsed.agentName);
            const summary = String(parsed.summary);
            const status = (parsed.status as AgentStepRecord['status']) ?? 'completed';

            if (pType === 'agent_start') {
              setActiveAgentStep(stepIndex);
            } else if (pType === 'agent_complete') {
              setLiveSteps((prev) => {
                const without = prev.filter((s) => s.stepIndex !== stepIndex);
                return [...without, { agentName, stepIndex, status, summary }].sort(
                  (a, b) => a.stepIndex - b.stepIndex,
                );
              });
            }
          } else if (eventType === 'complete') {
            const plan = parsed.plan as TravelPlan;
            const cps = (parsed.checkpoints as AgentStepRecord[]) ?? [];
            setCurrentThreadId(String(parsed.threadId));
            setCurrentPlan(plan);
            setCheckpoints(cps);
            setIsSaved(Boolean(parsed.persisted));
            navigate('itinerary');
            completed = true;
            if (parsed.persisted) {
              fetchSavedTrips();
              fetchProfileAndStats();
              showToast('Trip generated and saved to your account.');
            } else {
              showToast('Trip ready. Sign in anytime to save it.');
            }
          } else if (eventType === 'error') {
            throw new Error(String(parsed.error || 'Workflow error occurred.'));
          }
        }
      }

      if (!completed) {
        throw new Error('The planner stream ended before finishing. Please try again.');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate your travel plan.';
      setGenerateError(message);
      navigate('home', { replace: true });
      showToast(message);
    } finally {
      setIsGenerating(false);
      setActiveAgentStep(null);
    }
  };

  const handleSaveTrip = async () => {
    if (!currentPlan) return;
    if (!isAuthenticated) {
      showToast('Please sign in to save your trip.');
      navigate('login');
      return;
    }

    setIsSaving(true);
    try {
      const res = await authFetch('/api/trips/save', {
        method: 'POST',
        body: JSON.stringify({
          threadId: currentThreadId,
          prompt: currentPrompt,
          plan: currentPlan,
          checkpoints,
        }),
      });
      const json = (await res.json()) as { trip?: SavedTripRecord; error?: string };
      if (!res.ok || !json.trip) throw new Error(json.error || 'Unable to save trip.');
      setCurrentThreadId(json.trip.threadId);
      setIsSaved(true);
      fetchSavedTrips();
      fetchProfileAndStats();
      showToast('Trip saved to PostgreSQL.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save trip.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenSavedTrip = async (threadId: string) => {
    try {
      const res = await authFetch(`/api/trips/${encodeURIComponent(threadId)}`);
      const json = (await res.json()) as {
        trip?: SavedTripRecord;
        messages?: TripMessageRecord[];
        checkpoints?: AgentStepRecord[];
        error?: string;
      };
      if (!res.ok || !json.trip) throw new Error(json.error || 'Unable to load trip.');
      setCurrentThreadId(json.trip.threadId);
      setCurrentPrompt(json.trip.prompt);
      setCurrentPlan(json.trip.plan);
      setMessages(json.messages ?? []);
      setCheckpoints(json.checkpoints ?? []);
      setIsSaved(true);
      navigate('itinerary');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load trip.');
    }
  };

  const handleDeleteSavedTrip = async (threadId: string) => {
    try {
      const res = await authFetch(`/api/trips/${encodeURIComponent(threadId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Unable to delete trip.');
      setSavedTrips((prev) => prev.filter((t) => t.threadId !== threadId));
      if (currentThreadId === threadId) {
        setIsSaved(false);
      }
      fetchProfileAndStats();
      showToast('Trip removed from saved library.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete trip.');
    }
  };

  const persistSelectionUpdate = async (
    overrides: Partial<Pick<TravelPlan, 'selectedFlightId' | 'selectedHotelId' | 'budgetTarget'>>,
  ) => {
    if (!currentPlan) return;
    const updated = recalculateClientBudget(currentPlan, overrides);
    setCurrentPlan(updated);

    if (isAuthenticated && currentThreadId && isSaved) {
      try {
        await authFetch(`/api/trips/${encodeURIComponent(currentThreadId)}/selection`, {
          method: 'PATCH',
          body: JSON.stringify(overrides),
        });
      } catch (err) {
        console.error('Failed to sync selection to DB:', err);
      }
    }
  };

  const handleSendChat = async (message: string) => {
    if (!currentPlan || isChatSending) return;
    setIsChatSending(true);

    const optimisticUserMsg: TripMessageRecord = {
      id: Date.now(),
      threadId: currentThreadId || 'temp',
      role: 'user',
      content: message,
      changesSummary: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await optionalAuthFetch('/api/trips/chat', {
        method: 'POST',
        body: JSON.stringify({
          threadId: currentThreadId ?? undefined,
          message,
          currentPlan,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json = (await res.json()) as {
        reply?: string;
        changesSummary?: string[];
        updatedPlan?: TravelPlan;
        error?: string;
      };
      if (!res.ok || !json.updatedPlan) {
        throw new Error(json.error || 'Could not apply your request.');
      }

      setCurrentPlan(json.updatedPlan);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          threadId: currentThreadId || 'temp',
          role: 'assistant',
          content: json.reply || 'Updated your travel plan.',
          changesSummary: json.changesSummary ?? null,
          createdAt: new Date().toISOString(),
        },
      ]);
      showToast('Travel plan updated.');
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Unable to update your travel plan.';
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          threadId: currentThreadId || 'temp',
          role: 'assistant',
          content: errText,
          changesSummary: null,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsChatSending(false);
    }
  };

  const navItems: Array<{ id: ViewId; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'itinerary', label: 'Itinerary' },
    { id: 'budget', label: 'Budget' },
    { id: 'compare', label: 'Compare' },
    { id: 'saved', label: 'Saved Trips' },
  ];

  const accountLabel =
    profile?.displayName || firebaseUser?.displayName || firebaseUser?.email || '';

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F9FC] text-[#0F172A]">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href={VIEW_TO_PATH.home}
            onClick={(e) => {
              e.preventDefault();
              navigate('home');
            }}
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <Compass className="h-5 w-5 text-[#0B63E5]" />
            <span>TripMate AI</span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden items-center gap-5 lg:flex xl:gap-6" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <a
                  key={item.id}
                  href={VIEW_TO_PATH[item.id]}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#0B63E5]' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-[21px] left-0 h-0.5 bg-[#0B63E5]" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Auth Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated ? (
              <a
                href={VIEW_TO_PATH.profile}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('profile');
                }}
                aria-current={view === 'profile' ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  view === 'profile'
                    ? 'border-[#0B63E5] bg-sky-50 text-[#0B63E5]'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <UserIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Profile</span>
                {accountLabel && (
                  <span className="hidden max-w-[100px] truncate font-normal text-slate-500 xl:inline">
                    · {accountLabel}
                  </span>
                )}
              </a>
            ) : (
              <>
                <a
                  href={VIEW_TO_PATH.login}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('login');
                  }}
                  aria-current={view === 'login' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    view === 'login'
                      ? 'bg-sky-50 text-[#0B63E5]'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign In</span>
                </a>
                <a
                  href={VIEW_TO_PATH.signup}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('signup');
                  }}
                  aria-current={view === 'signup' ? 'page' : undefined}
                  className="hidden sm:inline-flex items-center rounded-lg bg-[#0B63E5] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
                >
                  Sign Up
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = view === item.id;
                return (
                  <a
                    key={item.id}
                    href={VIEW_TO_PATH[item.id]}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(item.id);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                      active ? 'bg-sky-50 text-[#0B63E5]' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
              <div className="my-1 border-t border-slate-100" />
              {isAuthenticated ? (
                <a
                  href={VIEW_TO_PATH.profile}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('profile');
                  }}
                  aria-current={view === 'profile' ? 'page' : undefined}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                    view === 'profile'
                      ? 'bg-sky-50 text-[#0B63E5]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Profile{accountLabel ? ` (${accountLabel})` : ''}
                </a>
              ) : (
                <>
                  <a
                    href={VIEW_TO_PATH.login}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('login');
                    }}
                    aria-current={view === 'login' ? 'page' : undefined}
                    className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                      view === 'login'
                        ? 'bg-sky-50 text-[#0B63E5]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Sign In
                  </a>
                  <a
                    href={VIEW_TO_PATH.signup}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('signup');
                    }}
                    aria-current={view === 'signup' ? 'page' : undefined}
                    className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${
                      view === 'signup'
                        ? 'bg-sky-50 text-[#0B63E5]'
                        : 'text-[#0B63E5] hover:bg-sky-50'
                    }`}
                  >
                    Sign Up
                  </a>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {isGenerating ? (
          <AgentProgressView
            destinationLabel={generateDestinationLabel}
            activeStep={activeAgentStep}
            completedSteps={liveSteps}
          />
        ) : view === 'login' ? (
          <LoginView
            onSuccess={handlePasswordAuthSuccess}
            onGoogleSignIn={handleGoogleSignIn}
            onGoSignup={() => navigate('signup')}
            onGoHome={() => navigate('home')}
          />
        ) : view === 'signup' ? (
          <SignupView
            onSuccess={handlePasswordAuthSuccess}
            onGoogleSignIn={handleGoogleSignIn}
            onGoLogin={() => navigate('login')}
            onGoHome={() => navigate('home')}
          />
        ) : view === 'profile' ? (
          <ProfileView
            profile={profile}
            stats={profileStats}
            isAuthenticated={isAuthenticated}
            loading={loadingProfile}
            onSaveProfile={handleSaveProfile}
            onChangePassword={handleChangePassword}
            onDeleteAccount={handleDeleteAccount}
            onSignOut={handleSignOut}
            onGoLogin={() => navigate('login')}
            onGoSignup={() => navigate('signup')}
          />
        ) : view === 'dashboard' ? (
          <OverviewDashboardView
            isAuthenticated={isAuthenticated}
            profile={profile}
            stats={profileStats}
            savedTrips={savedTrips}
            loadingTrips={loadingSaved}
            activePlan={currentPlan}
            onOpenTrip={handleOpenSavedTrip}
            onOpenActivePlan={() => navigate('itinerary')}
            onQuickPlan={(destination, prompt, budget) => {
              handleGenerateTrip({
                prompt,
                destination,
                origin: profile?.homeAirport || 'New York',
                travelers: profile?.defaultTravelers || 2,
                budget,
                preferences: profile?.preferredInterests || [],
              });
            }}
            onGoHome={() => navigate('home')}
            onGoBudget={() => navigate('budget')}
            onGoCompare={() => navigate('compare')}
            onGoSaved={() => navigate('saved')}
            onGoProfile={() => navigate('profile')}
            onGoLogin={() => navigate('login')}
            onGoSignup={() => navigate('signup')}
          />
        ) : view === 'home' ? (
          <HomeView
            onGenerate={handleGenerateTrip}
            isGenerating={isGenerating}
            error={generateError}
            defaultOrigin={profile?.homeAirport || undefined}
            defaultTravelers={profile?.defaultTravelers}
            defaultBudget={profile?.defaultBudget}
            defaultPreferences={profile?.preferredInterests}
          />
        ) : view === 'itinerary' ? (
          <DashboardView
            plan={currentPlan}
            messages={messages}
            checkpoints={checkpoints}
            isSaved={isSaved}
            isSaving={isSaving}
            isChatOpen={isChatOpen}
            isChatSending={isChatSending}
            onToggleChat={setIsChatOpen}
            onSendChat={handleSendChat}
            onSelectFlight={(flightId) => persistSelectionUpdate({ selectedFlightId: flightId })}
            onSelectHotel={(hotelId) => persistSelectionUpdate({ selectedHotelId: hotelId })}
            onSaveTrip={handleSaveTrip}
            onOpenBudget={() => navigate('budget')}
            onOpenCompare={() => navigate('compare')}
            onGoHome={() => navigate('home')}
          />
        ) : view === 'budget' ? (
          <BudgetView
            plan={currentPlan}
            onUpdateTarget={(budgetTarget) => persistSelectionUpdate({ budgetTarget })}
            onOptimizeViaAssistant={() => {
              navigate('itinerary');
              setIsChatOpen(true);
              handleSendChat('Reduce my travel budget and suggest cheaper stays.');
            }}
            onGoHome={() => navigate('home')}
          />
        ) : view === 'compare' ? (
          <CompareView
            defaultOrigin={currentPlan?.origin || profile?.homeAirport || 'New York'}
            onPlanDestination={(destination) => {
              handleGenerateTrip({
                prompt: `Plan a balanced 5-day trip to ${destination}`,
                destination,
                origin: currentPlan?.origin || profile?.homeAirport || 'New York',
                days: 5,
                travelers: currentPlan?.travelers || profile?.defaultTravelers || 2,
                budget: currentPlan?.budgetTarget || profile?.defaultBudget || 3200,
              });
            }}
          />
        ) : (
          <SavedTripsView
            isAuthenticated={isAuthenticated}
            trips={savedTrips}
            loading={loadingSaved}
            error={savedError}
            onSignIn={() => navigate('login')}
            onOpenTrip={handleOpenSavedTrip}
            onDeleteTrip={handleDeleteSavedTrip}
            onGoHome={() => navigate('home')}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="mt-16 border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>TripMate AI · Multi-Agent Travel Planning</span>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href={VIEW_TO_PATH.home}
              onClick={(e) => {
                e.preventDefault();
                navigate('home');
              }}
              className="hover:text-slate-900"
            >
              Home
            </a>
            <a
              href={VIEW_TO_PATH.dashboard}
              onClick={(e) => {
                e.preventDefault();
                navigate('dashboard');
              }}
              className="hover:text-slate-900"
            >
              Dashboard
            </a>
            <a
              href={VIEW_TO_PATH.compare}
              onClick={(e) => {
                e.preventDefault();
                navigate('compare');
              }}
              className="hover:text-slate-900"
            >
              Compare
            </a>
            <a
              href={VIEW_TO_PATH.saved}
              onClick={(e) => {
                e.preventDefault();
                navigate('saved');
              }}
              className="hover:text-slate-900"
            >
              Saved Trips
            </a>
            {isAuthenticated ? (
              <a
                href={VIEW_TO_PATH.profile}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('profile');
                }}
                className="hover:text-slate-900"
              >
                Profile
              </a>
            ) : (
              <>
                <a
                  href={VIEW_TO_PATH.login}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('login');
                  }}
                  className="hover:text-slate-900"
                >
                  Sign In
                </a>
                <a
                  href={VIEW_TO_PATH.signup}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('signup');
                  }}
                  className="hover:text-slate-900"
                >
                  Sign Up
                </a>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
