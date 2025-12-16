/**
 * Script para executar limpeza diretamente
 * Primeiro cria a função via edge function, depois executa
 */

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function runCleanupDirect() {
  console.log('🧹 Executando limpeza diretamente...\n');
  
  try {
    // Primeiro, criar a função via edge function que executa SQL
    console.log('📝 Criando função de limpeza...');
    
    const createFunctionResponse = await fetch(`${SUPABASE_URL}/functions/v1/create-cleanup-function`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'create' })
    });

    const createResult = await createFunctionResponse.json();
    console.log('Resultado criação:', createResult);

    // Agora tentar executar a função
    console.log('\n🚀 Executando limpeza...');
    const executeResponse = await fetch(`${SUPABASE_URL}/functions/v1/create-cleanup-function`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'execute' })
    });

    if (!executeResponse.ok) {
      const errorText = await executeResponse.text();
      throw new Error(`HTTP ${executeResponse.status}: ${errorText}`);
    }

    const result = await executeResponse.json();
    console.log('✅ Resultado:', JSON.stringify(result, null, 2));
    
    if (result.needsMigration) {
      console.log('\n⚠️  A função precisa ser criada primeiro.');
      console.log('📋 Execute a migração no Supabase Dashboard:');
      console.log('   https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
      console.log('\n   Arquivo: supabase/migrations/20251215053750_execute_cleanup.sql');
      return { success: false, needsMigration: true };
    }
    
    return { success: result.success, data: result };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

runCleanupDirect().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsMigration) {
    console.log('\n💡 Após executar a migração, execute novamente este script.');
  }
}).catch(console.error);

