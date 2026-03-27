-- ==========================================================
-- Supabase Seed File for Office AI Copilot
-- 3 Separate Tables: hospital, school, office
-- Run this in Supabase SQL Editor to reset and re-setup tables
-- ==========================================================

-- Drop existing tables (clean slate)
DROP TABLE IF EXISTS public.hospital CASCADE;
DROP TABLE IF EXISTS public.school CASCADE;
DROP TABLE IF EXISTS public.office CASCADE;

-- ==========================================================
-- 1. HOSPITAL TABLE
-- ==========================================================
CREATE TABLE public.hospital (
    id SERIAL PRIMARY KEY,
    company_id TEXT,
    company_name TEXT,
    data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
ALTER TABLE public.hospital ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to hospital" ON public.hospital;
CREATE POLICY "Allow public read access to hospital" ON public.hospital FOR SELECT USING (true);

-- ==========================================================
-- 2. SCHOOL TABLE
-- ==========================================================
CREATE TABLE public.school (
    id SERIAL PRIMARY KEY,
    company_id TEXT,
    company_name TEXT,
    data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
ALTER TABLE public.school ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to school" ON public.school;
CREATE POLICY "Allow public read access to school" ON public.school FOR SELECT USING (true);

-- ==========================================================
-- 3. OFFICE TABLE
-- ==========================================================
CREATE TABLE public.office (
    id SERIAL PRIMARY KEY,
    company_id TEXT,
    company_name TEXT,
    data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
ALTER TABLE public.office ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to office" ON public.office;
CREATE POLICY "Allow public read access to office" ON public.office FOR SELECT USING (true);
