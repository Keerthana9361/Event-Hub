import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const registrationsTable = pgTable("registrations", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: text("ticket_id").notNull().unique(),
  eventId: uuid("event_id").notNull(),
  studentName: text("student_name").notNull(),
  studentEmail: text("student_email").notNull(),
  studentRoll: text("student_roll").notNull(),
  studentDept: text("student_dept").notNull(),
  studentPhone: text("student_phone").notNull(),
  paymentStatus: text("payment_status").notNull().default("Pending"),
  registrationDate: timestamp("registration_date", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertRegistrationSchema = createInsertSchema(
  registrationsTable,
).omit({
  id: true,
  ticketId: true,
  registrationDate: true,
});
export type InsertRegistration = z.infer<typeof insertRegistrationSchema>;
export type Registration = typeof registrationsTable.$inferSelect;
