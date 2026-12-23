ALTER TABLE "audit_events" ADD COLUMN "idempotency_hash" text;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_idempotency_hash_unique" UNIQUE("idempotency_hash");