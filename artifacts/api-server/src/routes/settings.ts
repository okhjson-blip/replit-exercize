import { Router } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";

const router = Router();

router.get("/settings", async (req, res) => {
  try {
    let [settings] = await db.select().from(settingsTable).limit(1);
    if (!settings) {
      [settings] = await db
        .insert(settingsTable)
        .values({ keyword: "응원", sendHour: 8, sendMinute: 0, isActive: true })
        .returning();
    }
    res.json({
      ...settings,
      createdAt: settings.createdAt.toISOString(),
      updatedAt: settings.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get settings");
    res.status(500).json({ error: "Failed to get settings" });
  }
});

router.put("/settings", async (req, res) => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  try {
    let [existing] = await db.select().from(settingsTable).limit(1);
    let updated;
    const now = new Date();
    if (!existing) {
      [updated] = await db
        .insert(settingsTable)
        .values({ ...parsed.data, updatedAt: now })
        .returning();
    } else {
      [updated] = await db
        .update(settingsTable)
        .set({ ...parsed.data, updatedAt: now })
        .where(eq(settingsTable.id, existing.id))
        .returning();
    }
    res.json({
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update settings");
    res.status(500).json({ error: "Failed to update settings" });
  }
});

export default router;
