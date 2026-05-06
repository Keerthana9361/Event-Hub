import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

router.get("/qr", async (_req, res) => {
  const [row] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.id, 1));
  res.json({ qrCode: row?.qrCode ?? null });
});

const qrSchema = z.object({
  qrCode: z
    .string()
    .min(1)
    .max(7_000_000),
});

router.post("/qr", requireAdmin, async (req, res) => {
  const parsed = qrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid QR data" });
    return;
  }
  const [existing] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.id, 1));
  if (existing) {
    await db
      .update(settingsTable)
      .set({ qrCode: parsed.data.qrCode })
      .where(eq(settingsTable.id, 1));
  } else {
    await db
      .insert(settingsTable)
      .values({ id: 1, qrCode: parsed.data.qrCode });
  }
  res.json({ ok: true });
});

export default router;
