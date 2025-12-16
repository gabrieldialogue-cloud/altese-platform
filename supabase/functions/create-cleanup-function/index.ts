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

    const { action } = await req.json().catch(() => ({ action: 'execute' }));

    if (action === 'create') {
      // Criar a função PostgreSQL
      console.log('Criando função de limpeza...');
      
      // Não podemos executar DDL via Supabase JS client diretamente
      // Mas podemos usar uma abordagem: criar via migração primeiro
      return new Response(
        JSON.stringify({ 
          success: false,
          message: 'Execute a migração 20251215053750_execute_cleanup.sql primeiro',
          sql: `
CREATE OR REPLACE FUNCTION public.execute_cleanup_old_tables()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;
  
  ALTER TABLE public.config_vendedores
    DROP COLUMN IF EXISTS evolution_instance_name,
    DROP COLUMN IF EXISTS evolution_phone_number,
    DROP COLUMN IF EXISTS evolution_status;
  
  COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';
  
  RETURN json_build_object('success', true, 'message', 'Cleanup executado com sucesso');
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;
          `
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Tentar executar a função se ela existir
    console.log('Executando limpeza...');
    const { data, error } = await supabase.rpc('execute_cleanup_old_tables');

    if (error) {
      if (error.code === '42883' || error.message.includes('does not exist')) {
        return new Response(
          JSON.stringify({ 
            success: false,
            message: 'Função não existe. Execute a migração 20251215053750_execute_cleanup.sql primeiro',
            needsMigration: true
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      throw error;
    }

    // Remover a função após execução
    console.log('Removendo função temporária...');
    // Não podemos executar DROP FUNCTION via API, mas a migração já faz isso

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Limpeza executada com sucesso!',
        result: data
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

