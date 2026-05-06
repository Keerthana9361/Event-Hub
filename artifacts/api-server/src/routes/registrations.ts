import { Router, type IRouter } from "express";
import {
  db,
  registrationsTable,
  eventsTable,
} from "@workspace/db";
import { eq, count, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

const registrationInputSchema = z.object({
  eventId: z.string().uuid(),
  studentName: z.string().min(1),
  studentEmail: z.string().email(),
  studentRoll: z.string().min(1),
  studentDept: z.string().min(1),
  studentPhone: z.string().min(1),
});

function generateTicketId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let id = "";
  for (let i = 0; i < 8; i++)
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  return id;
}

router.get("/registrations", requireAdmin, async (_req, res) => {
  const rows = await db
    .select({
      registration: registrationsTable,
      event: eventsTable,
    })
    .from(registrationsTable)
    .leftJoin(eventsTable, eq(registrationsTable.eventId, eventsTable.id))
    .orderBy(desc(registrationsTable.registrationDate));
  res.json(
    rows.map((r) => ({
      ...r.registration,
      event: r.event,
    })),
  );
});

router.get("/registrations/by-roll/:roll", async (req, res) => {
  const roll = String(req.params["roll"]);
  const rows = await db
    .select({
      registration: registrationsTable,
      event: eventsTable,
    })
    .from(registrationsTable)
    .leftJoin(eventsTable, eq(registrationsTable.eventId, eventsTable.id))
    .where(eq(registrationsTable.studentRoll, roll))
    .orderBy(desc(registrationsTable.registrationDate));
  res.json(
    rows.map((r) => ({
      ...r.registration,
      event: r.event,
    })),
  );
});

router.post("/registrations", async (req, res) => {
  const parsed = registrationInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Invalid registration data", issues: parsed.error });
    return;
  }
  const [event] = await db
    .select()
    .from(eventsTable)
    .where(eq(eventsTable.id, parsed.data.eventId));
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const [{ total }] = await db
    .select({ total: count() })
    .from(registrationsTable)
    .where(eq(registrationsTable.eventId, parsed.data.eventId));
  if (Number(total) >= event.maxSeats) {
    res.status(400).json({ error: "Event is full" });
    return;
  }
  const paymentStatus = event.fee > 0 ? "Pending" : "Free";
  const [created] = await db
    .insert(registrationsTable)
    .values({
      ...parsed.data,
      ticketId: generateTicketId(),
      paymentStatus,
    })
    .returning();
  res.status(201).json({ ...created, event });
});

router.patch("/registrations/:id/payment", requireAdmin, async (req, res) => {
  const id = String(req.params["id"]);
  const status = z
    .enum(["Pending", "Paid", "Free"])
    .safeParse(req.body?.paymentStatus);
  if (!status.success) {
    res.status(400).json({ error: "Invalid payment status" });
    return;
  }
  const [updated] = await db
    .update(registrationsTable)
    .set({ paymentStatus: status.data })
    .where(eq(registrationsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Registration not found" });
    return;
  }
  res.json(updated);
});

export default router;
