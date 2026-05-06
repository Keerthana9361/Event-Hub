import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { signAdminToken } from "../middlewares/admin";

const router: IRouter = Router();

const ADMIN_EMAIL = "admin@college.edu";
const ADMIN_PASSWORD = "password123";

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/auth/admin/login", (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid credentials" });
    return;
  }
  if (
    parsed.data.email !== ADMIN_EMAIL ||
    parsed.data.password !== ADMIN_PASSWORD
  ) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const token = signAdminToken(parsed.data.email);
  res.json({ token, email: parsed.data.email });
});

export default router;
