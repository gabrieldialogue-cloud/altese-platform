/**
 * Script final para executar limpeza
 * Tenta criar a função e executar via edge function
 */

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function finalCleanup() {
  console.log('🧹 Executando limpeza final...\n');
  
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/execute-sql-cleanup`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    
    if (result.success) {
      console.log('✅ Limpeza executada com sucesso!');
      console.log('📊 Resultado:', JSON.stringify(result, null, 2));
      return { success: true, data: result };
    } else {
      console.log('⚠️  Função não existe ainda.');
      console.log('\n📋 Execute este SQL no Supabase Dashboard:\n');
      console.log('─'.repeat(80));
      console.log(result.sql || 'SQL não disponível');
      console.log('─'.repeat(80));
      console.log(`\n💡 URL: ${result.url || 'https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new'}`);
      return { success: false, needsManualExecution: true, sql: result.sql };
    }
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

finalCleanup().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsManualExecution) {
    console.log('\n✅ Execute o SQL acima no Supabase Dashboard.');
  }
}).catch(console.error);

