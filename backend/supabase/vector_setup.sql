-- ==========================================================
-- Vector Setup for Office AI Copilot
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)
-- ==========================================================

-- 1. Enable the pgvector extension to work with embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Add embedding columns to existing tables
ALTER TABLE public.hospital ADD COLUMN IF NOT EXISTS embedding vector(768);
ALTER TABLE public.school ADD COLUMN IF NOT EXISTS embedding vector(768);
ALTER TABLE public.office ADD COLUMN IF NOT EXISTS embedding vector(768);

-- 3. Create a generic function to match documents across different tables
-- This function uses dynamic SQL to query the correct table based on companyId
CREATE OR REPLACE FUNCTION match_company_data (
  query_embedding vector(768),
  match_threshold float,
  match_count int,
  table_name text
)
RETURNS TABLE (
  id int,
  data jsonb,
  company_name text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY EXECUTE format(
    'SELECT id, data, company_name, 1 - (embedding <=> %L::vector) as similarity
     FROM %I
     WHERE 1 - (embedding <=> %L::vector) > %L
     ORDER BY similarity DESC
     LIMIT %L',
    query_embedding,
    table_name,
    query_embedding,
    match_threshold,
    match_count
  );
END;
$$;
