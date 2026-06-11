import { Router } from "express";
import { db, recipientsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { CreateRecipientBody, UpdateRecipientBody, UpdateRecipientParams, DeleteRecipientParams } from "@workspace/api-zod";

const router = Router();

router.get("/recipients", async (req, res) => {
  try {
    const recipients = await db
      .select()
      .from(recipientsTable)
      .orderBy(recipientsTable.createdAt);
    res.json(
      recipients.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))
    );
  } catch (err) {
    req.log.error({ err }, "Failed to list recipients");
    res.status(500).json({ error: "Failed to list recipients" });
  }
});

router.post("/recipients", async (req, res) => {
  const parsed = CreateRecipientBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  try {
    const [recipient] = await db
      .insert(recipientsTable)
      .values(parsed.data)
      .returning();
    res.status(201).json({ ...recipient, createdAt: recipient.createdAt.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Failed to create recipient");
    res.status(500).json({ error: "Failed to create recipient" });
  }
});

router.put("/recipients/:id", async (req, res) => {
  const paramsParsed = UpdateRecipientParams.safeParse({ id: Number(req.params.id) });
  const bodyParsed = UpdateRecipientBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  try {
    const [updated] = await db
      .update(recipientsTable)
      .set(bodyParsed.data)
      .where(eq(recipientsTable.id, paramsParsed.data.id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Recipient not found" });
      return;
    }
    res.json({ ...updated, createdAt: updated.createdAt.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Failed to update recipient");
    res.status(500).json({ error: "Failed to update recipient" });
  }
});

router.delete("/recipients/:id", async (req, res) => {
  const parsed = DeleteRecipientParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  try {
    await db.delete(recipientsTable).where(eq(recipientsTable.id, parsed.data.id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete recipient");
    res.status(500).json({ error: "Failed to delete recipient" });
  }
});

export default router;
