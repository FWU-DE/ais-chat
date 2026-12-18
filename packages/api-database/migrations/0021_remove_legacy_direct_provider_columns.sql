ALTER TABLE "llm_model" DROP COLUMN "provider";--> statement-breakpoint
ALTER TABLE "llm_model" DROP COLUMN "settings";--> statement-breakpoint
ALTER TABLE "llm_model" DROP COLUMN "use_bifrost";--> statement-breakpoint
-- TODO(TD-1484): Rename models and review upstream mappings through admin save/sync before the prefix-helper removal PR; do not rename them in a migration.
UPDATE "llm_provider_key" SET "settings" = "settings" - 'provider' WHERE "settings" ? 'provider';
