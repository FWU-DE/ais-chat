ALTER TABLE "assistant" ADD COLUMN "image_generation_limit" integer;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "image_generation_limit" integer;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "image_generation_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_scenario" ADD COLUMN "image_generation_limit" integer;--> statement-breakpoint
ALTER TABLE "shared_chat_conversation" ADD COLUMN "image_generation_count" integer DEFAULT 0 NOT NULL;