ALTER TABLE "assistant" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant" ADD COLUMN "image_generation_limit" integer;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "image_generation_limit" integer;--> statement-breakpoint
ALTER TABLE "learning_scenario" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_scenario" ADD COLUMN "image_generation_limit" integer;