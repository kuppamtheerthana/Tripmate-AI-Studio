import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { tripMessages, trips, users, workflowCheckpoints } from './schema.ts';
import type {
  AgentStepRecord,
  SavedTripRecord,
  TravelPlan,
  TripMessageRecord,
} from '../types/travel.ts';

function toSavedTripRecord(row: typeof trips.$inferSelect): SavedTripRecord {
  return {
    id: row.id,
    threadId: row.threadId,
    title: row.title,
    destination: row.destination,
    origin: row.origin,
    startDate: row.startDate,
    endDate: row.endDate,
    days: row.days,
    travelers: row.travelers,
    budgetTarget: Number(row.budgetTarget),
    estimatedTotal: Number(row.estimatedTotal),
    currency: row.currency,
    preferences: Array.isArray(row.preferences) ? row.preferences : [],
    prompt: row.prompt,
    status: row.status,
    plan: row.planJson as TravelPlan,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to sync user profile right now.', { cause: error });
  }
}

export async function listTripsForUid(uid: string): Promise<SavedTripRecord[]> {
  try {
    const rows = await db
      .select({ trip: trips })
      .from(trips)
      .innerJoin(users, eq(trips.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(trips.updatedAt));
    return rows.map((r) => toSavedTripRecord(r.trip));
  } catch (error) {
    console.error('Database listTrips failed:', error);
    throw new Error('Unable to load saved trips right now.', { cause: error });
  }
}

export async function getTripByThreadForUid(
  uid: string,
  threadId: string,
): Promise<{
  trip: SavedTripRecord;
  messages: TripMessageRecord[];
  checkpoints: AgentStepRecord[];
} | null> {
  try {
    const rows = await db
      .select({ trip: trips })
      .from(trips)
      .innerJoin(users, eq(trips.userId, users.id))
      .where(and(eq(users.uid, uid), eq(trips.threadId, threadId)))
      .limit(1);

    if (!rows.length) return null;
    const tripRow = rows[0].trip;

    const msgRows = await db
      .select()
      .from(tripMessages)
      .where(eq(tripMessages.tripId, tripRow.id))
      .orderBy(tripMessages.id);

    const cpRows = await db
      .select()
      .from(workflowCheckpoints)
      .where(eq(workflowCheckpoints.tripId, tripRow.id))
      .orderBy(workflowCheckpoints.stepIndex, workflowCheckpoints.id);

    return {
      trip: toSavedTripRecord(tripRow),
      messages: msgRows.map((m) => ({
        id: m.id,
        threadId: m.threadId,
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content,
        changesSummary: m.changesSummary ?? null,
        createdAt: m.createdAt.toISOString(),
      })),
      checkpoints: cpRows.map((c) => ({
        agentName: c.agentName,
        stepIndex: c.stepIndex,
        status: c.status as AgentStepRecord['status'],
        summary: c.summary,
      })),
    };
  } catch (error) {
    console.error('Database getTripByThread failed:', error);
    throw new Error('Unable to load trip details right now.', { cause: error });
  }
}

export async function saveTripForUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
  threadId: string;
  prompt: string;
  plan: TravelPlan;
  checkpoints?: AgentStepRecord[];
}): Promise<SavedTripRecord> {
  try {
    const user = await getOrCreateUser(
      params.uid,
      params.email,
      params.displayName,
      params.photoUrl,
    );

    const [inserted] = await db
      .insert(trips)
      .values({
        threadId: params.threadId,
        userId: user.id,
        title: params.plan.title,
        destination: params.plan.destination,
        origin: params.plan.origin,
        startDate: params.plan.startDate,
        endDate: params.plan.endDate,
        days: params.plan.days,
        travelers: params.plan.travelers,
        budgetTarget: String(Math.round(params.plan.budgetTarget)),
        estimatedTotal: String(Math.round(params.plan.budget.total)),
        currency: params.plan.currency || 'USD',
        preferences: params.plan.preferences ?? [],
        prompt: params.prompt,
        status: 'planned',
        planJson: params.plan,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: trips.threadId,
        set: {
          title: params.plan.title,
          destination: params.plan.destination,
          origin: params.plan.origin,
          startDate: params.plan.startDate,
          endDate: params.plan.endDate,
          days: params.plan.days,
          travelers: params.plan.travelers,
          budgetTarget: String(Math.round(params.plan.budgetTarget)),
          estimatedTotal: String(Math.round(params.plan.budget.total)),
          currency: params.plan.currency || 'USD',
          preferences: params.plan.preferences ?? [],
          planJson: params.plan,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (params.checkpoints && params.checkpoints.length > 0) {
      await db
        .delete(workflowCheckpoints)
        .where(eq(workflowCheckpoints.tripId, inserted.id));

      await db.insert(workflowCheckpoints).values(
        params.checkpoints.map((cp) => ({
          threadId: params.threadId,
          tripId: inserted.id,
          agentName: cp.agentName,
          stepIndex: cp.stepIndex,
          status: cp.status,
          summary: cp.summary,
          stateSnapshot: {
            destination: params.plan.destination,
            days: params.plan.days,
            totalBudget: params.plan.budget.total,
            durationMs: cp.durationMs ?? 0,
          },
        })),
      );
    }

    return toSavedTripRecord(inserted);
  } catch (error) {
    console.error('Database saveTrip failed:', error);
    throw new Error('Unable to save trip right now.', { cause: error });
  }
}

export async function updateTripPlanForUid(params: {
  uid: string;
  threadId: string;
  plan: TravelPlan;
  status?: string;
}): Promise<SavedTripRecord | null> {
  try {
    const existing = await db
      .select({ trip: trips })
      .from(trips)
      .innerJoin(users, eq(trips.userId, users.id))
      .where(and(eq(users.uid, params.uid), eq(trips.threadId, params.threadId)))
      .limit(1);

    if (!existing.length) return null;

    const [updated] = await db
      .update(trips)
      .set({
        title: params.plan.title,
        destination: params.plan.destination,
        origin: params.plan.origin,
        startDate: params.plan.startDate,
        endDate: params.plan.endDate,
        days: params.plan.days,
        travelers: params.plan.travelers,
        budgetTarget: String(Math.round(params.plan.budgetTarget)),
        estimatedTotal: String(Math.round(params.plan.budget.total)),
        preferences: params.plan.preferences ?? [],
        status: params.status ?? existing[0].trip.status,
        planJson: params.plan,
        updatedAt: new Date(),
      })
      .where(eq(trips.id, existing[0].trip.id))
      .returning();

    return toSavedTripRecord(updated);
  } catch (error) {
    console.error('Database updateTripPlan failed:', error);
    throw new Error('Unable to update trip right now.', { cause: error });
  }
}

export async function appendTripMessagesForUid(params: {
  uid: string;
  threadId: string;
  userMessage: string;
  assistantMessage: string;
  changesSummary?: string[];
}): Promise<void> {
  try {
    const existing = await db
      .select({ tripId: trips.id })
      .from(trips)
      .innerJoin(users, eq(trips.userId, users.id))
      .where(and(eq(users.uid, params.uid), eq(trips.threadId, params.threadId)))
      .limit(1);

    if (!existing.length) return;
    const tripId = existing[0].tripId;

    await db.insert(tripMessages).values([
      {
        tripId,
        threadId: params.threadId,
        role: 'user',
        content: params.userMessage,
        changesSummary: null,
      },
      {
        tripId,
        threadId: params.threadId,
        role: 'assistant',
        content: params.assistantMessage,
        changesSummary: params.changesSummary ?? null,
      },
    ]);
  } catch (error) {
    console.error('Database appendTripMessages failed:', error);
    throw new Error('Unable to record conversation history.', { cause: error });
  }
}

export async function deleteTripForUid(uid: string, threadId: string): Promise<boolean> {
  try {
    const existing = await db
      .select({ tripId: trips.id })
      .from(trips)
      .innerJoin(users, eq(trips.userId, users.id))
      .where(and(eq(users.uid, uid), eq(trips.threadId, threadId)))
      .limit(1);

    if (!existing.length) return false;
    await db.delete(trips).where(eq(trips.id, existing[0].tripId));
    return true;
  } catch (error) {
    console.error('Database deleteTrip failed:', error);
    throw new Error('Unable to delete trip right now.', { cause: error });
  }
}
