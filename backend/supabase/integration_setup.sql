-- ==========================================================
-- Integration Details Setup
-- Store metadata about the software the AI is integrated with
-- ==========================================================

CREATE TABLE IF NOT EXISTS public.integration_details (
    id SERIAL PRIMARY KEY,
    company_id TEXT UNIQUE NOT NULL,
    software_name TEXT,
    description TEXT,
    technical_specs JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Example Insertion:
-- INSERT INTO public.integration_details (company_id, software_name, description)
-- VALUES ('hospital', 'HMS Plus v2', 'Hospital Management System with patient records and billing integration.');
