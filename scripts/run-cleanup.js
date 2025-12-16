/**
 * Script para executar limpeza de tabelas antigas
 * Cria uma função PostgreSQL e a executa via RPC
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function runCleanup() {
  console.log('🧹 Executando limpeza de tabelas antigas...\n');
  
  try {
    // Primeiro, criar a função PostgreSQL via migração
    // Como não podemos executar DDL via API, vamos tentar chamar a função se ela já existir
    // ou mostrar o SQL para executar
    
    console.log('📋 Executando limpeza...\n');
    
    // Tentar chamar a função se ela existir
    const { data, error } = await supabase.rpc('execute_cleanup_old_tables');
    
    if (error) {
      if (error.code === '42883' || error.message.includes('does not exist')) {
        console.log('⚠️  Função ainda não existe. Execute primeiro a migração:');
        console.log('   supabase/migrations/20251215053750_execute_cleanup.sql\n');
        console.log('📋 Ou execute este SQL no Supabase Dashboard:\n');
        console.log('─'.repeat(80));
        const cleanupSQL = `
BEGIN;

-- Drop the old meta_whatsapp_numbers table
DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;

-- Remove Evolution API columns from config_vendedores
ALTER TABLE public.config_vendedores
  DROP COLUMN IF EXISTS evolution_instance_name,
  DROP COLUMN IF EXISTS evolution_phone_number,
  DROP COLUMN IF EXISTS evolution_status;

COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';

COMMIT;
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
    
    // Remover a função após execução
    console.log('\n🗑️  Removendo função temporária...');
    // Não podemos executar DROP FUNCTION via API, então vamos deixar comentado
    // A função será removida automaticamente pela migração
    
    return { success: true, data };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

runCleanup().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsManualExecution) {
    console.log('\n✅ Execute o SQL acima no Supabase Dashboard.');
  }
}).catch(console.error);

