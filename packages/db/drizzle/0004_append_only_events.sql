-- The audit trail is append-only, enforced by the database (SAFETY.md, Audit trail).
-- Allowed: inserting events; changing only user_id (Keep it moves a trial into a real account);
-- deleting events because their run was deleted (account deletion, trial expiry), which reaches
-- this table through the foreign key's cascade, one trigger level down.
-- Refused: editing what an event says, and deleting events directly.
CREATE OR REPLACE FUNCTION run_events_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.run_id IS DISTINCT FROM OLD.run_id
      OR NEW.seq IS DISTINCT FROM OLD.seq
      OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.payload IS DISTINCT FROM OLD.payload
      OR NEW.untrusted IS DISTINCT FROM OLD.untrusted
      OR NEW.cost_micros IS DISTINCT FROM OLD.cost_micros
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'run_events is append-only: an event can''t be changed';
    END IF;
    RETURN NEW;
  END IF;
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'run_events is append-only: events go only when their run is deleted';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS run_events_append_only ON run_events;
--> statement-breakpoint
CREATE TRIGGER run_events_append_only
  BEFORE UPDATE OR DELETE ON run_events
  FOR EACH ROW EXECUTE FUNCTION run_events_append_only();
