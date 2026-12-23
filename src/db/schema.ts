import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('google'),
  homeAirport: text('home_airport'),
  preferredCurrency: text('preferred_currency').notNull().default('USD'),
  travelStyle: text('travel_style').notNull().default('Balanced'),
  preferredInterests: jsonb('preferred_interests').$type<string[]>().notNull().default([]),
  defaultTravelers: integer('default_travelers').notNull().default(2),
  defaultBudget: integer('default_budget').notNull().default(3200),
  bio: text('bio'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  threadId: text('thread_id').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  destination: text('destination').notNull(),
  origin: text('origin').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  days: integer('days').notNull(),
  travelers: integer('travelers').notNull(),
  budgetTarget: numeric('budget_target', { precision: 12, scale: 2 }).notNull(),
  estimatedTotal: numeric('estimated_total', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  preferences: jsonb('preferences').$type<string[]>().notNull().default([]),
  prompt: text('prompt').notNull().default(''),
  status: text('status').notNull().default('planned'),
  planJson: jsonb('plan_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tripMessages = pgTable('trip_messages', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  threadId: text('thread_id').notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  changesSummary: jsonb('changes_summary').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workflowCheckpoints = pgTable('workflow_checkpoints', {
  id: serial('id').primaryKey(),
  threadId: text('thread_id').notNull(),
  tripId: integer('trip_id').references(() => trips.id, { onDelete: 'cascade' }),
  agentName: text('agent_name').notNull(),
  stepIndex: integer('step_index').notNull(),
  status: text('status').notNull(), // 'completed' | 'skipped' | 'fallback' | 'error'
  summary: text('summary').notNull(),
  stateSnapshot: jsonb('state_snapshot').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  trips: many(trips),
  sessions: many(sessions),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  owner: one(users, {
    fields: [trips.userId],
    references: [users.id],
  }),
  messages: many(tripMessages),
  checkpoints: many(workflowCheckpoints),
}));

export const tripMessagesRelations = relations(tripMessages, ({ one }) => ({
  trip: one(trips, {
    fields: [tripMessages.tripId],
    references: [trips.id],
  }),
}));

export const workflowCheckpointsRelations = relations(workflowCheckpoints, ({ one }) => ({
  trip: one(trips, {
    fields: [workflowCheckpoints.tripId],
    references: [trips.id],
  }),
}));
