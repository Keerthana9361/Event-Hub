import { Router, type IRouter } from "express";
import { db, eventsTable, registrationsTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

const eventInputSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  date: z.string().min(1),
  venue: z.string().min(1),
  fee: z.coerce.number().int().min(0),
  maxSeats: z.coerce.number().int().min(1),
  description: z.string().optional().default(""),
});

function generateEventCode() {
  return "EVT-" + Date.now().toString(36).toUpperCase();
}

router.get("/events", async (_req, res) => {
  const events = await db.select().from(eventsTable);
  const counts = await db
    .select({
      eventId: registrationsTable.eventId,
      total: count(),
    })
    .from(registrationsTable)
    .groupBy(registrationsTable.eventId);
  const countMap = new Map(counts.map((c) => [c.eventId, Number(c.total)]));
  res.json(
    events.map((e) => ({ ...e, registeredCount: countMap.get(e.id) ?? 0 })),
  );
});

router.post("/events", requireAdmin, async (req, res) => {
  try {
    const parsed = eventInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid event data", issues: parsed.error });
      return;
    }
    const [created] = await db
      .insert(eventsTable)
      .values({ ...parsed.data, eventCode: generateEventCode() })
      .returning();
    if (!created) {
      res.status(500).json({ error: "Failed to create event" });
      return;
    }
    res.status(201).json(created);
  } catch (err: any) {
    console.error("Event creation error:", err);
    res.status(500).json({ error: "Failed to create event: " + err.message });
  }
});

router.put("/events/:id", requireAdmin, async (req, res) => {
  const id = String(req.params["id"]);
  const parsed = eventInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid event data", issues: parsed.error });
    return;
  }
  const [updated] = await db
    .update(eventsTable)
    .set(parsed.data)
    .where(eq(eventsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  res.json(updated);
});

router.delete("/events/:id", requireAdmin, async (req, res) => {
  const id = String(req.params["id"]);
  await db.delete(registrationsTable).where(eq(registrationsTable.eventId, id));
  const deleted = await db
    .delete(eventsTable)
    .where(eq(eventsTable.id, id))
    .returning();
  if (deleted.length === 0) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  res.json({ ok: true });
});

export default router;
