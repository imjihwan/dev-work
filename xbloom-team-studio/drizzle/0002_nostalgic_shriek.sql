CREATE TABLE `front` (
	`id` integer PRIMARY KEY NOT NULL,
	`code` text,
	`until_ms` integer DEFAULT 0 NOT NULL,
	`token` text,
	`seen` integer DEFAULT 0 NOT NULL,
	`snapshot` text,
	`task` text,
	`expires` integer DEFAULT 0 NOT NULL,
	`result` text
);
