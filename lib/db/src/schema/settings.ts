import { pgTable, text, integer } from "drizzle-orm/pg-core";

export const settingsTable = pgTable("settings", {
  id: integer("id").primaryKey(),
  qrCode: text("qr_code"),
});

export type Settings = typeof settingsTable.$inferSelect;
