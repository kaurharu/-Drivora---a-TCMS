-- 010: run sheets, profile photos and invoice PDFs live in Supabase Storage.
-- Neon keeps only each file's path (its address inside the bucket).

ALTER TABLE run_sheets ADD COLUMN storage_path TEXT;
ALTER TABLE run_sheets ALTER COLUMN data DROP NOT NULL;   -- old rows keep bytes until moved

ALTER TABLE users ADD COLUMN photo_path TEXT;
ALTER TABLE users ADD COLUMN photo_updated_at TIMESTAMPTZ;

ALTER TABLE invoices ADD COLUMN pdf_path TEXT;
