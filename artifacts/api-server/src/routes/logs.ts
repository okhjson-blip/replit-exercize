import { Router } from "express";
import { db, dispatchLogsTable } from "@workspace/db";
import { desc } from "drizzle-orm";
import { runDispatchPipeline } from "../scheduler";

const router = Router();

router.get("/logs", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 20), 100);
    const rows = await db
      .select()
      .from(dispatchLogsTable)
      .orderBy(desc(dispatchLogsTable.createdAt))
      .limit(limit);

    res.json(
      rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Failed to fetch logs");
    res.status(500).json({ error: "로그를 불러오지 못했습니다" });
  }
});

router.delete("/logs", async (req, res) => {
  try {
    await db.delete(dispatchLogsTable);
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to clear logs");
    res.status(500).json({ error: "로그 삭제에 실패했습니다" });
  }
});

router.post("/logs/run", async (req, res) => {
  try {
    // Fire and forget — respond immediately
    runDispatchPipeline("manual").catch((err) => {
      req.log.error({ err }, "Manual dispatch pipeline error");
    });
    res.json({ ok: true, message: "수동 발송이 시작됐습니다" });
  } catch (err) {
    req.log.error({ err }, "Failed to trigger manual dispatch");
    res.status(500).json({ error: "수동 발송 시작에 실패했습니다" });
  }
});

export default router;
