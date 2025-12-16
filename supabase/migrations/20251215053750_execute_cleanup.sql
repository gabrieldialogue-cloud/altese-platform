-- Migration: Execute cleanup of old WhatsApp tables
-- This creates a function to safely execute the cleanup

-- Create function to execute cleanup
CREATE OR REPLACE FUNCTION public.execute_cleanup_old_tables()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  -- Step 1: Drop the old meta_whatsapp_numbers table
  DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;
  
  -- Step 2: Remove Evolution API columns from config_vendedores
  ALTER TABLE public.config_vendedores
    DROP COLUMN IF EXISTS evolution_instance_name,
    DROP COLUMN IF EXISTS evolution_phone_number,
    DROP COLUMN IF EXISTS evolution_status;
  
  -- Update comment
  COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';
  
  RETURN json_build_object(
    'success', true,
    'message', 'Cleanup executado com sucesso'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;

-- Execute the cleanup
SELECT public.execute_cleanup_old_tables();

-- Drop the function after execution (optional)
DROP FUNCTION IF EXISTS public.execute_cleanup_old_tables();

