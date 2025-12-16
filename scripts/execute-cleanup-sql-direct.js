/**
 * Script para executar limpeza diretamente via SQL
 * Usa a service role key para executar via edge function que cria e executa a função
 */

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function executeCleanupSQL() {
  console.log('🧹 Executando limpeza via SQL direto...\n');
  
  try {
    // Primeiro, vamos tentar executar a função se ela existir
    // Se não existir, vamos criar via edge function que executa SQL
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    console.log('📝 Tentando executar função de limpeza...');
    const { data, error } = await supabase.rpc('execute_cleanup_old_tables');

    if (error) {
      if (error.code === '42883' || error.message.includes('does not exist')) {
        console.log('⚠️  Função não existe. Criando via migração...\n');
        console.log('📋 Execute este SQL no Supabase Dashboard para criar e executar a função:\n');
        console.log('─'.repeat(80));
        const cleanupSQL = `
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

SELECT public.execute_cleanup_old_tables();

DROP FUNCTION IF EXISTS public.execute_cleanup_old_tables();
        `;
        console.log(cleanupSQL.trim());
        console.log('─'.repeat(80));
        console.log('\n💡 URL: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
        return { success: false, needsManualExecution: true };
      } else {
        throw error;
      }
    }

    console.log('✅ Limpeza executada com sucesso!');
    console.log('📊 Resultado:', JSON.stringify(data, null, 2));
    
    return { success: true, data };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

executeCleanupSQL().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsManualExecution) {
    console.log('\n✅ Execute o SQL acima no Supabase Dashboard.');
  }
}).catch(console.error);

