import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from './index.ts';
import { sessions, trips, users } from './schema.ts';
import { hashSessionToken } from '../server/auth.ts';
import type { UserProfile, UserProfileStats } from '../types/travel.ts';

function toUserProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName || row.email.split('@')[0] || 'Traveler',
    photoUrl: row.photoUrl ?? null,
    authProvider: row.authProvider === 'password' ? 'password' : 'google',
    homeAirport: row.homeAirport ?? '',
    preferredCurrency: row.preferredCurrency || 'USD',
    travelStyle: row.travelStyle || 'Balanced',
    preferredInterests: Array.isArray(row.preferredInterests) ? row.preferredInterests : [],
    defaultTravelers: row.defaultTravelers ?? 2,
    defaultBudget: row.defaultBudget ?? 3200,
    bio: row.bio ?? '',
    createdAt: row.createdAt.toISOString(),
  };
}

export async function findUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database findUserByEmail failed:', error);
    throw new Error('Unable to access account right now.', { cause: error });
  }
}

export async function findUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database findUserByUid failed:', error);
    throw new Error('Unable to access account right now.', { cause: error });
  }
}

export async function createPasswordUser(params: {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  homeAirport?: string;
}): Promise<{ row: typeof users.$inferSelect; profile: UserProfile }> {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        displayName: params.displayName.trim(),
        passwordHash: params.passwordHash,
        authProvider: 'password',
        homeAirport: params.homeAirport?.trim() || null,
        updatedAt: new Date(),
      })
      .returning();
    return { row, profile: toUserProfile(row) };
  } catch (error) {
    console.error('Database createPasswordUser failed:', error);
    throw new Error('Unable to create account right now.', { cause: error });
  }
}

export async function createUserSession(
  userId: number,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  try {
    await db.insert(sessions).values({
      userId,
      tokenHash,
      expiresAt,
    });
  } catch (error) {
    console.error('Database createUserSession failed:', error);
    throw new Error('Unable to start session right now.', { cause: error });
  }
}

export async function findActiveSessionUser(rawToken: string) {
  try {
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    const rows = await db
      .select({ user: users, sessionId: sessions.id })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);
    return rows[0]?.user ?? null;
  } catch (error) {
    console.error('Database findActiveSessionUser failed:', error);
    return null;
  }
}

export async function deleteSessionByToken(rawToken: string): Promise<void> {
  try {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  } catch (error) {
    console.error('Database deleteSessionByToken failed:', error);
  }
}

export async function getUserProfileWithStats(
  uid: string,
): Promise<{ profile: UserProfile; stats: UserProfileStats } | null> {
  try {
    const userRow = await findUserByUid(uid);
    if (!userRow) return null;

    const userTrips = await db
      .select()
      .from(trips)
      .where(eq(trips.userId, userRow.id))
      .orderBy(desc(trips.updatedAt));

    const totalTrips = userTrips.length;
    const totalDaysPlanned = userTrips.reduce((sum, t) => sum + (t.days || 0), 0);
    const totalEstimatedSpend = userTrips.reduce(
      (sum, t) => sum + (Number(t.estimatedTotal) || 0),
      0,
    );
    const totalTargetSpend = userTrips.reduce(
      (sum, t) => sum + (Number(t.budgetTarget) || 0),
      0,
    );
    const uniqueDestinations = new Set(userTrips.map((t) => t.destination.trim().toLowerCase()));
    const averageTripCost = totalTrips > 0 ? Math.round(totalEstimatedSpend / totalTrips) : 0;
    const budgetHeadroom = Math.round(totalTargetSpend - totalEstimatedSpend);

    return {
      profile: toUserProfile(userRow),
      stats: {
        totalTrips,
        totalDaysPlanned,
        totalEstimatedSpend: Math.round(totalEstimatedSpend),
        destinationsCount: uniqueDestinations.size,
        averageTripCost,
        budgetHeadroom,
      },
    };
  } catch (error) {
    console.error('Database getUserProfileWithStats failed:', error);
    throw new Error('Unable to load user profile right now.', { cause: error });
  }
}

export async function updateUserProfileByUid(
  uid: string,
  updates: {
    displayName?: string;
    homeAirport?: string;
    preferredCurrency?: string;
    travelStyle?: string;
    preferredInterests?: string[];
    defaultTravelers?: number;
    defaultBudget?: number;
    bio?: string;
  },
): Promise<UserProfile | null> {
  try {
    const [updated] = await db
      .update(users)
      .set({
        ...(updates.displayName !== undefined ? { displayName: updates.displayName.trim() } : {}),
        ...(updates.homeAirport !== undefined
          ? { homeAirport: updates.homeAirport.trim() || null }
          : {}),
        ...(updates.preferredCurrency !== undefined
          ? { preferredCurrency: updates.preferredCurrency }
          : {}),
        ...(updates.travelStyle !== undefined ? { travelStyle: updates.travelStyle } : {}),
        ...(updates.preferredInterests !== undefined
          ? { preferredInterests: updates.preferredInterests }
          : {}),
        ...(updates.defaultTravelers !== undefined
          ? { defaultTravelers: updates.defaultTravelers }
          : {}),
        ...(updates.defaultBudget !== undefined ? { defaultBudget: updates.defaultBudget } : {}),
        ...(updates.bio !== undefined ? { bio: updates.bio.trim() || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    return updated ? toUserProfile(updated) : null;
  } catch (error) {
    console.error('Database updateUserProfileByUid failed:', error);
    throw new Error('Unable to update profile right now.', { cause: error });
  }
}

export async function updateUserPasswordHash(uid: string, passwordHash: string): Promise<boolean> {
  try {
    const updated = await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning({ id: users.id });
    return updated.length > 0;
  } catch (error) {
    console.error('Database updateUserPasswordHash failed:', error);
    throw new Error('Unable to update password right now.', { cause: error });
  }
}

export async function deleteUserAccountByUid(uid: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(users)
      .where(eq(users.uid, uid))
      .returning({ id: users.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteUserAccountByUid failed:', error);
    throw new Error('Unable to delete account right now.', { cause: error });
  }
}
