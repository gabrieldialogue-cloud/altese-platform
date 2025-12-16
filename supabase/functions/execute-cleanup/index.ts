import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('Executando limpeza de tabelas antigas...');

    // Criar função temporária para executar DDL
    const createFunctionSQL = `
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
    `;

    // Executar criação da função via RPC usando pg_execute ou similar
    // Como não temos acesso direto, vamos tentar uma abordagem diferente
    
    // Tentar executar via query direta (não funciona para DDL)
    // Vamos retornar o SQL para execução manual
    
    return new Response(
      JSON.stringify({ 
        success: false,
        message: 'DDL não pode ser executado via API. Execute o SQL manualmente.',
        sql: `
BEGIN;

-- Drop the old meta_whatsapp_numbers table
DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;

-- Remove Evolution API columns from config_vendedores
ALTER TABLE public.config_vendedores
  DROP COLUMN IF EXISTS evolution_instance_name,
  DROP COLUMN IF EXISTS evolution_phone_number,
  DROP COLUMN IF EXISTS evolution_status;

-- Update comment
COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';

COMMIT;
        `,
        url: 'https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Erro:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

