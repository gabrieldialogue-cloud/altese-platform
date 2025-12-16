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

    console.log('Executando limpeza via função PostgreSQL...');

    // Primeiro, criar a função se ela não existir
    // Usar uma função que executa SQL dinâmico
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
    `;

    // Não podemos executar DDL via Supabase JS client
    // Mas podemos tentar chamar a função se ela já existir
    const { data, error } = await supabase.rpc('execute_cleanup_old_tables');

    if (error) {
      if (error.code === '42883' || error.message.includes('does not exist')) {
        return new Response(
          JSON.stringify({ 
            success: false,
            message: 'Função não existe. Execute a migração primeiro.',
            sql: createFunctionSQL + '\n\nSELECT public.execute_cleanup_old_tables();\n\nDROP FUNCTION IF EXISTS public.execute_cleanup_old_tables();',
            url: 'https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new'
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      throw error;
    }

    // Remover a função após execução
    await supabase.rpc('execute_sql', { 
      sql: 'DROP FUNCTION IF EXISTS public.execute_cleanup_old_tables();' 
    }).catch(() => {
      // Ignorar erro se a função de execução SQL não existir
    });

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

