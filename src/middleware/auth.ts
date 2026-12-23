import type { Request, Response, NextFunction } from 'express';
import { findActiveSessionUser } from '../db/users.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const SESSION_COOKIE_NAME = 'tripmate_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AuthPrincipal {
  uid: string;
  email: string;
  name: string | null;
  picture: string | null;
  provider: 'google' | 'password';
  authMethod: 'bearer' | 'cookie';
  rawToken?: string;
}

export interface AuthRequest extends Request {
  user?: AuthPrincipal;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function buildSessionCookieHeader(rawToken: string): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function isCsrfSafe(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  // Custom header cannot be attached by cross-site simple HTML forms
  if (req.headers['x-requested-with'] === 'TripMateAI') {
    return true;
  }

  const origin = req.headers.origin;
  if (!origin) {
    return false;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const directHost = String(req.headers.host || '').toLowerCase();
    return Boolean(
      (forwardedHost && originHost === forwardedHost) || (directHost && originHost === directHost),
    );
  } catch {
    return false;
  }
}

async function resolveBearerToken(token: string): Promise<AuthPrincipal | null> {
  if (!token) return null;

  if (token.startsWith('tm_')) {
    const dbUser = await findActiveSessionUser(token);
    if (!dbUser) return null;
    return {
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.displayName ?? null,
      picture: dbUser.photoUrl ?? null,
      provider: 'password',
      authMethod: 'bearer',
      rawToken: token,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: decoded.name ?? null,
      picture: decoded.picture ?? null,
      provider: 'google',
      authMethod: 'bearer',
      rawToken: token,
    };
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}

async function resolveRequestPrincipal(req: Request): Promise<AuthPrincipal | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    const principal = await resolveBearerToken(bearer);
    if (principal) return principal;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.startsWith('tm_')) {
    const dbUser = await findActiveSessionUser(cookieToken);
    if (dbUser) {
      return {
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.displayName ?? null,
        picture: dbUser.photoUrl ?? null,
        provider: 'password',
        authMethod: 'cookie',
        rawToken: cookieToken,
      };
    }
  }

  return null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const principal = await resolveRequestPrincipal(req);
  if (!principal) {
    res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
    return;
  }

  if (principal.authMethod === 'cookie' && !isCsrfSafe(req)) {
    res.status(403).json({ error: 'Forbidden: Cross-site request verification failed.' });
    return;
  }

  req.user = principal;
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const principal = await resolveRequestPrincipal(req);
  if (principal) {
    if (principal.authMethod === 'cookie' && !isCsrfSafe(req)) {
      next();
      return;
    }
    req.user = principal;
  }
  next();
};
