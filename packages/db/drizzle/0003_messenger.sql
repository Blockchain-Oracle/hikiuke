CREATE TABLE "agent_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"run_id" uuid,
	"thread_id" uuid,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"connection_id" uuid,
	"message_id" text NOT NULL,
	"thread_ref" text,
	"from_name" text,
	"from_address" text,
	"subject" text NOT NULL,
	"bucket" text NOT NULL,
	"category" text NOT NULL,
	"reason" text NOT NULL,
	"decided_by" text NOT NULL,
	"run_id" uuid,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_items_user_message" UNIQUE("user_id","message_id")
);
--> statement-breakpoint
CREATE TABLE "run_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"text" text NOT NULL,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"avatar" text DEFAULT 'job' NOT NULL,
	"routine_id" uuid,
	"pinned_at" timestamp with time zone,
	"muted" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "appearance" jsonb;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "is_anonymous" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "agent_notes" ADD CONSTRAINT "agent_notes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_notes" ADD CONSTRAINT "agent_notes_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_notes" ADD CONSTRAINT "agent_notes_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_items" ADD CONSTRAINT "mail_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_items" ADD CONSTRAINT "mail_items_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_items" ADD CONSTRAINT "mail_items_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_notes" ADD CONSTRAINT "run_notes_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_notes" ADD CONSTRAINT "run_notes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_routine_id_routines_id_fk" FOREIGN KEY ("routine_id") REFERENCES "public"."routines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_notes_user_idx" ON "agent_notes" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "mail_items_user_idx" ON "mail_items" USING btree ("user_id","received_at");--> statement-breakpoint
CREATE INDEX "run_notes_run_idx" ON "run_notes" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "threads_user_activity_idx" ON "threads" USING btree ("user_id","last_activity_at");--> statement-breakpoint
CREATE INDEX "threads_routine_idx" ON "threads" USING btree ("routine_id");--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "runs_thread_idx" ON "runs" USING btree ("thread_id","created_at");--> statement-breakpoint
-- Backfill (messenger.md §3). The agent's own thread for every user.
INSERT INTO "threads" ("user_id", "kind", "title", "avatar", "pinned_at", "last_activity_at")
SELECT "id", 'agent', 'Hikiuke', 'hikiuke', now(), now() FROM "user";--> statement-breakpoint
-- A channel per routine.
INSERT INTO "threads" ("user_id", "kind", "title", "avatar", "routine_id", "last_activity_at", "created_at")
SELECT r."user_id", 'routine', r."name",
  CASE WHEN r."trigger"->>'kind' IN ('pull_request', 'check_failed') THEN 'github'
       WHEN r."trigger"->>'kind' = 'email' THEN 'gmail'
       ELSE 'hikiuke' END,
  r."id",
  COALESCE((SELECT max(x."created_at") FROM "runs" x WHERE x."routine_id" = r."id"), r."created_at"),
  r."created_at"
FROM "routines" r;--> statement-breakpoint
-- Scheduled routine runs post into their channel.
UPDATE "runs" SET "thread_id" = t."id"
FROM "threads" t, "routines" r
WHERE t."kind" = 'routine' AND t."routine_id" = "runs"."routine_id" AND r."id" = "runs"."routine_id"
  AND r."trigger"->>'kind' IN ('schedule', 'once');--> statement-breakpoint
-- Every other run gets its own job thread, carrying the run id so the two can be joined once.
ALTER TABLE "threads" ADD COLUMN "backfill_run_id" uuid;--> statement-breakpoint
INSERT INTO "threads" ("user_id", "kind", "title", "avatar", "routine_id", "last_activity_at", "last_read_at", "created_at", "backfill_run_id")
SELECT "user_id", 'job', left(regexp_replace("trigger_summary", '\s+', ' ', 'g'), 60),
  CASE WHEN "source" = 'voice' THEN 'voice'
       WHEN "trigger_summary" ILIKE 'email from%' THEN 'gmail'
       WHEN "trigger_summary" ILIKE '%pull request%' OR "trigger_summary" ILIKE '%PR #%' OR "trigger_summary" ILIKE '%build%' THEN 'github'
       ELSE 'job' END,
  "routine_id", COALESCE("ended_at", "created_at"), COALESCE("ended_at", "created_at"), "created_at", "id"
FROM "runs" WHERE "thread_id" IS NULL;--> statement-breakpoint
UPDATE "runs" SET "thread_id" = t."id" FROM "threads" t WHERE t."backfill_run_id" = "runs"."id";--> statement-breakpoint
ALTER TABLE "threads" DROP COLUMN "backfill_run_id";--> statement-breakpoint
-- Mail that should never have been surfaced (one-time codes, the owner's own sign-ins) is archived,
-- not deleted: the audit trail stays.
UPDATE "threads" SET "archived_at" = now()
WHERE "kind" = 'job' AND "title" ~* '(verification|sign[- ]?in|login|one[- ]time|security|confirmation) code|\mOTP\M|new sign-in|new login|signed in|shared some google account data|access to your google account';
