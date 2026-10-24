ALTER TABLE projects ADD COLUMN reply_synthesis TEXT;
ALTER TABLE projects ADD COLUMN reply_idea_adjustment TEXT;
ALTER TABLE projects ADD COLUMN reply_synthesis_count INTEGER NOT NULL DEFAULT 0;
