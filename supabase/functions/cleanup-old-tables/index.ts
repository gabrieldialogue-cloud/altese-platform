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

    console.log('Iniciando limpeza de tabelas antigas...');

    // Step 1: Verificar se a tabela meta_whatsapp_numbers existe e tem dados
    const { data: metaNumbers, error: metaCheckError } = await supabase
      .from('meta_whatsapp_numbers')
      .select('id')
      .limit(1);

    if (metaCheckError && metaCheckError.code !== 'PGRST116') {
      // PGRST116 = table not found, o que é esperado se já foi removida
      throw metaCheckError;
    }

    if (metaNumbers && metaNumbers.length > 0) {
      console.log('⚠️  A tabela meta_whatsapp_numbers ainda contém dados!');
      console.log('   Verifique se todos os dados foram migrados antes de remover.');
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'A tabela meta_whatsapp_numbers ainda contém dados. Verifique a migração antes de remover.',
          hasData: true
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Step 2: Remover colunas Evolution de config_vendedores
    console.log('Removendo colunas Evolution de config_vendedores...');
    
    // Verificar se as colunas existem antes de tentar remover
    const { data: configColumns, error: columnsError } = await supabase
      .rpc('get_table_columns', { table_name: 'config_vendedores' })
      .catch(() => ({ data: null, error: null }));

    // Como não podemos executar DDL diretamente via Supabase JS, vamos usar uma abordagem diferente
    // Vamos retornar instruções para executar via SQL Editor
    
    console.log('⚠️  Limpeza requer execução de DDL (DROP TABLE, ALTER TABLE)');
    console.log('   Isso não pode ser feito via API. Execute via SQL Editor.');

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Limpeza requer execução manual via SQL Editor',
        instructions: {
          step1: 'DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;',
          step2: 'ALTER TABLE public.config_vendedores DROP COLUMN IF EXISTS evolution_instance_name, DROP COLUMN IF EXISTS evolution_phone_number, DROP COLUMN IF EXISTS evolution_status;'
        },
        sql: `
BEGIN;

-- Drop the old meta_whatsapp_numbers table
DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;

-- Remove Evolution API columns from config_vendedores
ALTER TABLE public.config_vendedores
  DROP COLUMN IF EXISTS evolution_instance_name,
  DROP COLUMN IF EXISTS evolution_phone_number,
  DROP COLUMN IF EXISTS evolution_status;

COMMIT;
        `
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Erro na limpeza:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

