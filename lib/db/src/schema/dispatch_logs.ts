import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const dispatchLogsTable = pgTable("dispatch_logs", {
  id: serial("id").primaryKey(),
  status: text("status").notNull(),          // "success" | "failed" | "partial"
  failedStep: text("failed_step"),           // "weather" | "message" | "send" | null
  keyword: text("keyword"),
  city: text("city"),
  tone: text("tone"),
  messagePreview: text("message_preview"),   // first 80 chars of generated message
  recipientCount: integer("recipient_count").default(0),
  successCount: integer("success_count").default(0),
  errorMessage: text("error_message"),
  triggeredBy: text("triggered_by").notNull().default("scheduler"), // "scheduler" | "manual"
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const DispatchLogStatus = z.enum(["success", "failed", "partial"]);
export type DispatchLog = typeof dispatchLogsTable.$inferSelect;
