ALTER TABLE "approvals" ADD COLUMN "sdk_approval_id" text;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "tool_call_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "step_count" integer DEFAULT 0 NOT NULL;