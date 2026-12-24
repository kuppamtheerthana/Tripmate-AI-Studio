import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import {
  appendTripMessagesForUid,
  deleteTripForUid,
  getOrCreateUser,
  getTripByThreadForUid,
  listTripsForUid,
  saveTripForUser,
  updateTripPlanForUid,
} from './src/db/trips.ts';
import {
  createPasswordUser,
  createUserSession,
  deleteSessionByToken,
  deleteUserAccountByUid,
  findUserByEmail,
  findUserByUid,
  getUserProfileWithStats,
  updateUserPasswordHash,
  updateUserProfileByUid,
} from './src/db/users.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { createSessionToken, hashPassword, verifyPassword } from './src/server/auth.ts';
import { runTravelAssistantUpdate } from './src/server/agents/assistant.ts';
import { compareDestinations } from './src/server/agents/compare.ts';
import {
  calculateBudgetBreakdown,
  runTravelPlanningWorkflow,
} from './src/server/agents/graph.ts';
import type { TravelPlan } from './src/types/travel.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));

const tripRequestSchema = z.object({
  prompt: z.string().max(1500).optional().default(''),
  destination: z.string().max(120).optional().default(''),
  origin: z.string().max(120).optional().default(''),
  startDate: z.string().max(20).optional(),
  endDate: z.string().max(20).optional(),
  days: z.number().int().min(1).max(14).optional(),
  travelers: z.number().int().min(1).max(12).optional(),
  budget: z.number().min(200).max(100000).optional(),
  preferences: z.array(z.string().max(40)).max(12).optional(),
  threadId: z.string().max(120).optional(),
});

const chatRequestSchema = z.object({
  threadId: z.string().max(120).optional(),
  message: z.string().min(1).max(1000),
  currentPlan: z.any(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(20)
    .optional()
    .default([]),
});

const compareSchema = z.object({
  first: z.string().min(2).max(100),
  second: z.string().min(2).max(100),
  origin: z.string().max(100).optional(),
  travelers: z.number().int().min(1).max(12).optional(),
  budget: z.number().min(200).max(100000).optional(),
  preferences: z.array(z.string().max(40)).max(10).optional(),
});

const selectOptionSchema = z.object({
  threadId: z.string().min(1).max(120),
  selectedFlightId: z.string().max(80).optional(),
  selectedHotelId: z.string().max(80).optional(),
  budgetTarget: z.number().min(200).max(100000).optional(),
});

const registerSchema = z.object({
  displayName: z
    .string({ error: 'Please enter your full name.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be 80 characters or fewer.'),
  email: z
    .string({ error: 'Please enter your email address.' })
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Enter a valid email address.')
    .max(160, 'Email address is too long.'),
  password: z
    .string({ error: 'Please create a password.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
    .regex(/[0-9]/, 'Password must contain at least one number.'),
  homeAirport: z.string().trim().max(80).optional(),
});

const loginSchema = z.object({
  email: z
    .string({ error: 'Please enter your email address.' })
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Enter a valid email address.')
    .max(160, 'Email address is too long.'),
  password: z
    .string({ error: 'Please enter your password.' })
    .min(1, 'Please enter your password.')
    .max(128, 'Password is too long.'),
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
  homeAirport: z.string().trim().max(80).optional(),
  preferredCurrency: z.enum(['USD', 'EUR', 'GBP', 'INR', 'JPY', 'SGD', 'AUD', 'CAD']).optional(),
  travelStyle: z.enum(['Budget', 'Balanced', 'Comfort', 'Luxury']).optional(),
  preferredInterests: z.array(z.string().trim().max(40)).max(12).optional(),
  defaultTravelers: z.number().int().min(1).max(12).optional(),
  defaultBudget: z.number().int().min(400).max(50000).optional(),
  bio: z.string().trim().max(400).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: 'Enter your current password.' })
    .min(1, 'Enter your current password.')
    .max(128),
  newPassword: z
    .string({ error: 'Enter a new password.' })
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Z]/, 'New password must contain at least one uppercase letter.')
    .regex(/[0-9]/, 'New password must contain at least one number.'),
});

function getFastApiBaseUrl(): string | null {
  const raw = process.env.FASTAPI_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function buildFastApiHeaders(userUid?: string): Record<string, string> {
  const token = process.env.INTERNAL_SERVICE_TOKEN?.trim();
  if (!token) {
    throw new Error('INTERNAL_SERVICE_TOKEN is not configured on the Express server.');
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Internal-Service-Token': token,
  };
  if (userUid) {
    headers['X-TripMate-User-Uid'] = userUid;
  }
  return headers;
}

const FASTAPI_HEALTH_CACHE_TTL_MS = 15_000;
let fastApiHealthCache: {
  baseUrl: string;
  available: boolean;
  expiresAt: number;
} | null = null;

async function resolveAvailableFastApiUrl(): Promise<string | null> {
  const baseUrl = getFastApiBaseUrl();
  const token = process.env.INTERNAL_SERVICE_TOKEN?.trim();
  if (!baseUrl || !token) return null;

  const now = Date.now();
  if (
    fastApiHealthCache &&
    fastApiHealthCache.baseUrl === baseUrl &&
    now < fastApiHealthCache.expiresAt
  ) {
    return fastApiHealthCache.available ? baseUrl : null;
  }

  let available = false;
  try {
    const probe = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(1500),
    });
    if (probe.ok) {
      const data = (await probe.json().catch(() => null)) as {
        ok?: boolean;
        service?: string;
      } | null;
      available = data?.ok === true && data?.service === 'tripmate-fastapi';
    }
  } catch {
    available = false;
  }

  fastApiHealthCache = {
    baseUrl,
    available,
    expiresAt: now + FASTAPI_HEALTH_CACHE_TTL_MS,
  };
  return available ? baseUrl : null;
}

async function forwardSseStream(
  res: express.Response,
  upstreamResponse: globalThis.Response,
  onComplete?: (payload: Record<string, unknown>) => Promise<Record<string, unknown> | void>,
) {
  if (!upstreamResponse.body) {
    throw new Error('FastAPI returned an empty stream.');
  }
  const reader = upstreamResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      if (!frame.trim()) continue;
      if (onComplete && frame.includes('event: complete')) {
        let dataLine = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (dataLine) {
          try {
            const parsedPayload = JSON.parse(dataLine) as Record<string, unknown>;
            const enriched = (await onComplete(parsedPayload)) ?? parsedPayload;
            res.write(`event: complete\ndata: ${JSON.stringify(enriched)}\n\n`);
            continue;
          } catch {
            // Fall through to raw frame passthrough
          }
        }
      }
      res.write(`${frame}\n\n`);
    }
  }

  if (buffer.trim()) {
    res.write(`${buffer}\n\n`);
  }
}

// Health endpoint
app.get('/api/health', async (_req, res) => {
  const fastApiConfigured = Boolean(getFastApiBaseUrl());
  const fastApiUrl = await resolveAvailableFastApiUrl();
  res.json({
    ok: true,
    fastApiProxyConfigured: fastApiConfigured,
    fastApiProxyEnabled: Boolean(fastApiUrl),
  });
});

// Session check (used on app load/refresh to restore HttpOnly cookie or Firebase session)
app.get('/api/auth/session', optionalAuth, async (req: AuthRequest, res) => {
  if (!req.user) {
    res.json({ authenticated: false, profile: null, stats: null });
    return;
  }
  try {
    await getOrCreateUser(
      req.user.uid,
      req.user.email ?? '',
      req.user.name ?? null,
      req.user.picture ?? null,
    );
    const data = await getUserProfileWithStats(req.user.uid);
    res.json({
      authenticated: Boolean(data?.profile),
      profile: data?.profile ?? null,
      stats: data?.stats ?? null,
    });
  } catch (err) {
    console.error('Failed to restore session:', err);
    res.status(500).json({ error: 'Unable to check session right now.' });
  }
});

// Email/Password Registration
app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
    return;
  }

  try {
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const uid = `local_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(parsed.data.password);
    const { row, profile } = await createPasswordUser({
      uid,
      email: parsed.data.email,
      displayName: parsed.data.displayName,
      passwordHash,
      homeAirport: parsed.data.homeAirport,
    });

    const { rawToken, tokenHash, expiresAt } = createSessionToken();
    await createUserSession(row.id, tokenHash, expiresAt);

    // Issue HttpOnly, Secure, SameSite=None, Partitioned cookie (never expose raw token to client JS)
    res.setHeader('Set-Cookie', buildSessionCookieHeader(rawToken));
    res.status(201).json({
      profile,
      stats: {
        totalTrips: 0,
        totalDaysPlanned: 0,
        totalEstimatedSpend: 0,
        destinationsCount: 0,
        averageTripCost: 0,
        budgetHeadroom: 0,
      },
    });
  } catch (err) {
    console.error('Registration failed:', err);
    res.status(500).json({ error: 'Unable to create your account right now.' });
  }
});

// Email/Password Login
app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login details.' });
    return;
  }

  try {
    const userRow = await findUserByEmail(parsed.data.email);
    if (!userRow || !userRow.passwordHash) {
      res.status(401).json({
        error: 'Invalid email or password. If you signed up with Google, use Google Sign-In.',
      });
      return;
    }

    const valid = verifyPassword(parsed.data.password, userRow.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { rawToken, tokenHash, expiresAt } = createSessionToken();
    await createUserSession(userRow.id, tokenHash, expiresAt);

    const data = await getUserProfileWithStats(userRow.uid);
    // Issue HttpOnly, Secure, SameSite=None, Partitioned cookie (never expose raw token to client JS)
    res.setHeader('Set-Cookie', buildSessionCookieHeader(rawToken));
    res.json({
      profile: data?.profile,
      stats: data?.stats,
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// Logout (invalidates DB session and clears HttpOnly cookie)
app.post('/api/auth/logout', optionalAuth, async (req: AuthRequest, res) => {
  if (req.user?.provider === 'password' && req.user.rawToken) {
    await deleteSessionByToken(req.user.rawToken);
  }
  res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
  res.json({ ok: true });
});

// User Profile Endpoints (protected for both Google & Email/Password accounts)
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
      req.user!.picture ?? null,
    );
    const data = await getUserProfileWithStats(req.user!.uid);
    if (!data) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch profile:', err);
    res.status(500).json({ error: 'Unable to load your profile right now.' });
  }
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
    return;
  }

  try {
    await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
      req.user!.picture ?? null,
    );
    const profile = await updateUserProfileByUid(req.user!.uid, parsed.data);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ profile });
  } catch (err) {
    console.error('Failed to update profile:', err);
    res.status(500).json({ error: 'Unable to save profile changes right now.' });
  }
});

app.post('/api/profile/password', requireAuth, async (req: AuthRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
    return;
  }

  try {
    const userRow = await findUserByUid(req.user!.uid);
    if (!userRow || userRow.authProvider !== 'password' || !userRow.passwordHash) {
      res.status(400).json({
        error: 'Password changes are only available for email/password accounts.',
      });
      return;
    }

    const ok = verifyPassword(parsed.data.currentPassword, userRow.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    await updateUserPasswordHash(req.user!.uid, nextHash);
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to update password:', err);
    res.status(500).json({ error: 'Unable to update password right now.' });
  }
});

app.delete('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteUserAccountByUid(req.user!.uid);
    res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete account:', err);
    res.status(500).json({ error: 'Unable to delete account right now.' });
  }
});

// Streaming Multi-Agent Trip Generation Endpoint (SSE)
app.post('/api/trips/generate-stream', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = tripRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid trip details.' });
    return;
  }

  const input = parsed.data;
  if (!input.prompt.trim() && !input.destination.trim()) {
    res.status(400).json({ error: 'Enter a travel request or destination to start planning.' });
    return;
  }

  const threadId = input.threadId || `trip_${crypto.randomUUID()}`;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, payload: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const fastApiUrl = await resolveAvailableFastApiUrl();
    if (fastApiUrl) {
      const upstream = await fetch(`${fastApiUrl}/api/trips/generate-stream`, {
        method: 'POST',
        headers: buildFastApiHeaders(req.user?.uid),
        body: JSON.stringify({
          prompt: input.prompt.trim(),
          destination: input.destination.trim(),
          origin: input.origin.trim(),
          startDate: input.startDate,
          endDate: input.endDate,
          days: input.days,
          travelers: input.travelers,
          budget: input.budget,
          preferences: input.preferences,
          threadId,
          ownerUid: req.user?.uid ?? null,
        }),
      });
      if (!upstream.ok || !upstream.body) {
        const errBody = (await upstream.json().catch(() => ({}))) as { detail?: string; error?: string };
        throw new Error(errBody.detail || errBody.error || 'FastAPI generation request failed.');
      }

      await forwardSseStream(res, upstream, async (payload) => {
        const plan = payload.plan as TravelPlan | undefined;
        const checkpoints = (payload.checkpoints as TravelPlan['agentSteps']) ?? [];
        const resolvedThreadId = String(payload.threadId || threadId);
        let savedTrip = null;
        if (req.user && plan?.destination) {
          try {
            savedTrip = await saveTripForUser({
              uid: req.user.uid,
              email: req.user.email ?? '',
              displayName: req.user.name ?? null,
              photoUrl: req.user.picture ?? null,
              threadId: resolvedThreadId,
              prompt: input.prompt.trim() || `Plan a trip to ${plan.destination}`,
              plan,
              checkpoints,
            });
          } catch (dbErr) {
            console.error('Could not persist FastAPI trip to PostgreSQL:', dbErr);
          }
        }
        return {
          ...payload,
          threadId: resolvedThreadId,
          savedTripId: savedTrip?.id ?? null,
          persisted: Boolean(savedTrip),
        };
      });
      res.end();
      return;
    }

    const { plan, checkpoints } = await runTravelPlanningWorkflow(
      {
        prompt: input.prompt.trim(),
        destination: input.destination.trim(),
        origin: input.origin.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        days: input.days,
        travelers: input.travelers,
        budget: input.budget,
        preferences: input.preferences,
      },
      threadId,
      (progress) => sendEvent('progress', progress),
    );

    let savedTrip = null;
    if (req.user) {
      try {
        savedTrip = await saveTripForUser({
          uid: req.user.uid,
          email: req.user.email ?? '',
          displayName: req.user.name ?? null,
          photoUrl: req.user.picture ?? null,
          threadId,
          prompt: input.prompt.trim() || `Plan a trip to ${plan.destination}`,
          plan,
          checkpoints,
        });
      } catch (dbErr) {
        console.error('Could not persist trip to PostgreSQL:', dbErr);
      }
    }

    sendEvent('complete', {
      threadId,
      plan,
      checkpoints,
      savedTripId: savedTrip?.id ?? null,
      persisted: Boolean(savedTrip),
    });
    res.end();
  } catch (err) {
    console.error('Trip generation workflow failed:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to generate your travel plan right now.';
    sendEvent('error', { error: message });
    res.end();
  }
});

// Compare two destinations
app.post('/api/trips/compare', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = compareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter two destinations to compare.' });
    return;
  }

  try {
    const fastApiUrl = await resolveAvailableFastApiUrl();
    if (fastApiUrl) {
      const upstream = await fetch(`${fastApiUrl}/api/trips/compare`, {
        method: 'POST',
        headers: buildFastApiHeaders(req.user?.uid),
        body: JSON.stringify(parsed.data),
      });
      const json = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: String(json.detail || json.error || 'Unable to compare destinations right now.'),
        });
        return;
      }
      res.json(json);
      return;
    }

    const comparison = await compareDestinations(parsed.data);
    res.json({ comparison });
  } catch (err) {
    console.error('Destination comparison failed:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to compare destinations right now.';
    res.status(500).json({ error: message });
  }
});

// AI Chat Assistant updating active trip plan
app.post('/api/trips/chat', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success || !parsed.data.currentPlan?.destination) {
    res.status(400).json({ error: 'An active trip plan and message are required.' });
    return;
  }

  try {
    const fastApiUrl = await resolveAvailableFastApiUrl();
    let result: { reply: string; changesSummary: string[]; updatedPlan: TravelPlan };

    if (fastApiUrl) {
      const upstream = await fetch(`${fastApiUrl}/api/trips/chat`, {
        method: 'POST',
        headers: buildFastApiHeaders(req.user?.uid),
        body: JSON.stringify(parsed.data),
      });
      const json = (await upstream.json().catch(() => ({}))) as {
        reply?: string;
        changesSummary?: string[];
        updatedPlan?: TravelPlan;
        detail?: string;
        error?: string;
      };
      if (!upstream.ok || !json.updatedPlan) {
        res.status(upstream.ok ? 500 : upstream.status).json({
          error: json.detail || json.error || 'Unable to update your travel plan right now.',
        });
        return;
      }
      result = {
        reply: json.reply || 'Updated your travel plan.',
        changesSummary: json.changesSummary ?? [],
        updatedPlan: json.updatedPlan,
      };
    } else {
      result = await runTravelAssistantUpdate({
        message: parsed.data.message.trim(),
        currentPlan: parsed.data.currentPlan as TravelPlan,
        history: parsed.data.history,
      });
    }

    if (req.user && parsed.data.threadId) {
      try {
        await updateTripPlanForUid({
          uid: req.user.uid,
          threadId: parsed.data.threadId,
          plan: result.updatedPlan,
        });
        await appendTripMessagesForUid({
          uid: req.user.uid,
          threadId: parsed.data.threadId,
          userMessage: parsed.data.message.trim(),
          assistantMessage: result.reply,
          changesSummary: result.changesSummary,
        });
      } catch (dbErr) {
        console.error('Could not save chat update to PostgreSQL:', dbErr);
      }
    }

    res.json(result);
  } catch (err) {
    console.error('Assistant update failed:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to update your travel plan right now.';
    res.status(500).json({ error: message });
  }
});

// Protected PostgreSQL CRUD Routes
app.get('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
      req.user!.picture ?? null,
    );
    const trips = await listTripsForUid(req.user!.uid);
    res.json({ trips });
  } catch (err) {
    console.error('Failed to list saved trips:', err);
    res.status(500).json({ error: 'Unable to load saved trips right now.' });
  }
});

app.post('/api/trips/save', requireAuth, async (req: AuthRequest, res) => {
  const { threadId, prompt, plan, checkpoints } = req.body as {
    threadId?: string;
    prompt?: string;
    plan?: TravelPlan;
    checkpoints?: TravelPlan['agentSteps'];
  };

  if (!plan?.destination) {
    res.status(400).json({ error: 'Valid travel plan required to save.' });
    return;
  }

  try {
    const saved = await saveTripForUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      displayName: req.user!.name ?? null,
      photoUrl: req.user!.picture ?? null,
      threadId: threadId || `trip_${crypto.randomUUID()}`,
      prompt: prompt || plan.title,
      plan,
      checkpoints,
    });
    res.json({ trip: saved });
  } catch (err) {
    console.error('Failed to save trip:', err);
    res.status(500).json({ error: 'Unable to save trip right now.' });
  }
});

app.get('/api/trips/:threadId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getTripByThreadForUid(req.user!.uid, String(req.params.threadId));
    if (!data) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json(data);
  } catch (err) {
    console.error('Failed to load trip:', err);
    res.status(500).json({ error: 'Unable to load trip right now.' });
  }
});

app.patch('/api/trips/:threadId/selection', requireAuth, async (req: AuthRequest, res) => {
  const parsed = selectOptionSchema.safeParse({
    threadId: req.params.threadId,
    ...req.body,
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid selection payload.' });
    return;
  }

  try {
    const existing = await getTripByThreadForUid(req.user!.uid, parsed.data.threadId);
    if (!existing) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const plan = { ...existing.trip.plan };
    if (parsed.data.selectedFlightId) plan.selectedFlightId = parsed.data.selectedFlightId;
    if (parsed.data.selectedHotelId) plan.selectedHotelId = parsed.data.selectedHotelId;
    if (parsed.data.budgetTarget) plan.budgetTarget = parsed.data.budgetTarget;

    plan.budget = calculateBudgetBreakdown({
      travelers: plan.travelers,
      days: plan.days,
      budgetTarget: plan.budgetTarget,
      selectedFlight:
        plan.flights.find((f) => f.id === plan.selectedFlightId) ?? plan.flights[0],
      selectedHotel:
        plan.hotels.find((h) => h.id === plan.selectedHotelId) ?? plan.hotels[0],
      itinerary: plan.itinerary,
      savingsTips: plan.budget.savingsTips,
    });

    const updated = await updateTripPlanForUid({
      uid: req.user!.uid,
      threadId: parsed.data.threadId,
      plan,
    });
    res.json({ trip: updated });
  } catch (err) {
    console.error('Failed to update selection:', err);
    res.status(500).json({ error: 'Unable to update trip selection right now.' });
  }
});

app.get('/api/trips/:threadId/checkpoints', requireAuth, async (req: AuthRequest, res) => {
  const threadId = String(req.params.threadId);
  try {
    const existing = await getTripByThreadForUid(req.user!.uid, threadId);
    const fastApiUrl = await resolveAvailableFastApiUrl();

    if (fastApiUrl) {
      const upstream = await fetch(
        `${fastApiUrl}/api/trips/${encodeURIComponent(threadId)}/checkpoints`,
        {
          headers: buildFastApiHeaders(req.user!.uid),
        },
      );
      if (upstream.ok) {
        const json = await upstream.json();
        res.json(json);
        return;
      }
      // Always enforce ownership/auth denials from FastAPI strictly
      if (upstream.status === 401 || upstream.status === 403) {
        const errBody = (await upstream.json().catch(() => ({}))) as { detail?: string; error?: string };
        res.status(upstream.status).json({
          error: errBody.detail || errBody.error || 'Forbidden: You do not have access to this thread.',
        });
        return;
      }
      if (!existing) {
        const errBody = (await upstream.json().catch(() => ({}))) as { detail?: string; error?: string };
        res.status(upstream.status === 404 ? 404 : upstream.status).json({
          error: errBody.detail || errBody.error || 'Workflow checkpoints not found.',
        });
        return;
      }
    }

    if (!existing) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    res.json({
      threadId,
      checkpoints: existing.checkpoints,
      source: 'postgres-summary',
    });
  } catch (err) {
    console.error('Failed to load checkpoints:', err);
    res.status(500).json({ error: 'Unable to load workflow checkpoints right now.' });
  }
});

app.post('/api/trips/:threadId/resume', requireAuth, async (req: AuthRequest, res) => {
  const threadId = String(req.params.threadId);
  const fastApiUrl = await resolveAvailableFastApiUrl();
  if (!fastApiUrl) {
    res.status(503).json({
      error: 'Workflow resumption requires the Python FastAPI backend (FASTAPI_URL).',
    });
    return;
  }

  try {
    const existing = await getTripByThreadForUid(req.user!.uid, threadId);

    const upstream = await fetch(
      `${fastApiUrl}/api/trips/${encodeURIComponent(threadId)}/resume`,
      {
        method: 'POST',
        headers: buildFastApiHeaders(req.user!.uid),
        body: JSON.stringify({ checkpointId: req.body?.checkpointId ?? null }),
      },
    );
    if (!upstream.ok || !upstream.body) {
      const errBody = (await upstream.json().catch(() => ({}))) as { detail?: string; error?: string };
      res.status(upstream.ok ? 500 : upstream.status).json({
        error: errBody.detail || errBody.error || 'Unable to resume workflow.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    await forwardSseStream(res, upstream, async (payload) => {
      const plan = payload.plan as TravelPlan | undefined;
      const checkpoints = (payload.checkpoints as TravelPlan['agentSteps']) ?? [];
      const resolvedThreadId = String(payload.threadId || threadId);
      const prompt =
        existing?.trip.prompt ||
        String(payload.prompt || '') ||
        (plan?.destination ? `Plan a trip to ${plan.destination}` : 'Resumed trip plan');

      let savedTrip = null;
      if (plan?.destination) {
        try {
          savedTrip = await saveTripForUser({
            uid: req.user!.uid,
            email: req.user!.email ?? '',
            displayName: req.user!.name ?? null,
            photoUrl: req.user!.picture ?? null,
            threadId: resolvedThreadId,
            prompt,
            plan,
            checkpoints,
          });
        } catch (dbErr) {
          console.error('Could not persist resumed FastAPI trip to PostgreSQL:', dbErr);
        }
      }

      return {
        ...payload,
        threadId: resolvedThreadId,
        savedTripId: savedTrip?.id ?? null,
        persisted: Boolean(savedTrip),
      };
    });
    res.end();
  } catch (err) {
    console.error('Failed to resume workflow:', err);
    res.status(500).json({ error: 'Unable to resume workflow right now.' });
  }
});

app.delete('/api/trips/:threadId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const deleted = await deleteTripForUid(req.user!.uid, String(req.params.threadId));
    if (!deleted) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete trip:', err);
    res.status(500).json({ error: 'Unable to delete trip right now.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`TripMate AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
