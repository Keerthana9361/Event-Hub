import { pgTable, text, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const eventsTable = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventCode: text("event_code").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  date: text("date").notNull(),
  venue: text("venue").notNull(),
  fee: integer("fee").notNull().default(0),
  maxSeats: integer("max_seats").notNull().default(100),
  description: text("description").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertEventSchema = createInsertSchema(eventsTable).omit({
  id: true,
  createdAt: true,
  eventCode: true,
});
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type Event = typeof eventsTable.$inferSelect;
