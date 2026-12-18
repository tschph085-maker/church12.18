CREATE TABLE `game_members` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`name` text NOT NULL,
	`role_id` text,
	`ready` integer DEFAULT 0 NOT NULL,
	`joined_at` integer NOT NULL,
	`last_seen` integer NOT NULL,
	FOREIGN KEY (`room_id`) REFERENCES `game_rooms`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `game_member_token` ON `game_members` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `game_member_role` ON `game_members` (`room_id`,`role_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `game_member_name` ON `game_members` (`room_id`,`name`);--> statement-breakpoint
CREATE INDEX `game_member_room` ON `game_members` (`room_id`);--> statement-breakpoint
CREATE TABLE `game_notes` (
	`room_id` text NOT NULL,
	`member_id` text NOT NULL,
	`round` integer NOT NULL,
	`body` text NOT NULL,
	`evidence` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`room_id`, `member_id`, `round`),
	FOREIGN KEY (`room_id`) REFERENCES `game_rooms`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `game_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `game_progress` (
	`room_id` text NOT NULL,
	`member_id` text NOT NULL,
	`kind` text NOT NULL,
	`round` integer NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`room_id`, `member_id`, `kind`, `round`),
	FOREIGN KEY (`room_id`) REFERENCES `game_rooms`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `game_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `game_rate` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `game_rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`capacity` integer NOT NULL,
	`phase` text DEFAULT 'lobby' NOT NULL,
	`round` integer DEFAULT 0 NOT NULL,
	`step` text DEFAULT 'share' NOT NULL,
	`hint` integer DEFAULT 0 NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`changed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `game_rooms_code` ON `game_rooms` (`code`);