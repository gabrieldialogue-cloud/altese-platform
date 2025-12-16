-- Migration: Cleanup old WhatsApp tables after data migration
-- This migration removes old tables and columns that are no longer needed
-- after migrating to the unified whatsapp_numbers structure.
-- 
-- WARNING: This migration should only be run AFTER verifying that:
-- 1. All data has been successfully migrated to whatsapp_numbers
-- 2. The new system is working correctly
-- 3. You have a backup of the database

-- Step 1: Drop the old meta_whatsapp_numbers table
-- (Data should already be migrated to whatsapp_numbers)
DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;

-- Step 2: Remove Evolution API columns from config_vendedores
-- These are now stored in whatsapp_numbers table
-- Note: We keep the table itself as it still has other important fields
ALTER TABLE public.config_vendedores
  DROP COLUMN IF EXISTS evolution_instance_name,
  DROP COLUMN IF EXISTS evolution_phone_number,
  DROP COLUMN IF EXISTS evolution_status;

-- Add comment for documentation
COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';

