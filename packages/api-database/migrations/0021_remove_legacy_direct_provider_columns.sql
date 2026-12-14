ALTER TABLE "llm_model" DROP COLUMN "provider";--> statement-breakpoint
ALTER TABLE "llm_model" DROP COLUMN "settings";--> statement-breakpoint
ALTER TABLE "llm_model" DROP COLUMN "use_bifrost";--> statement-breakpoint
UPDATE "llm_provider_key" SET "settings" = "settings" - 'provider' WHERE "settings" ? 'provider';--> statement-breakpoint
UPDATE "llm_model" SET "name" = regexp_replace("name", '^anthropic/', '') WHERE "name" LIKE 'anthropic/%';--> statement-breakpoint
UPDATE "llm_model_provider_key_mapping" SET "upstream_model_name" = regexp_replace("upstream_model_name", '^anthropic/', '') WHERE "upstream_model_name" LIKE 'anthropic/%';
