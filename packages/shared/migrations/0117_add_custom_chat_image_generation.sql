ALTER TABLE "assistant" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "image_generation_limit" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "character" ALTER COLUMN "image_generation_limit" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "learning_scenario" ADD COLUMN "is_image_generation_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_scenario" ADD COLUMN "image_generation_limit" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_scenario" ALTER COLUMN "image_generation_limit" DROP DEFAULT;