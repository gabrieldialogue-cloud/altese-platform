/**
 * Script para executar a migração via Edge Function
 */

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function runMigration() {
  console.log('🚀 Executando migração via Edge Function...\n');
  
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/run-migration`, {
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
    console.log('✅ Migração executada com sucesso!');
    console.log('📊 Resultado:', JSON.stringify(result, null, 2));
    
    if (result.message && result.message.includes('parcialmente')) {
      console.log('\n⚠️  Nota: A migração foi executada parcialmente.');
      console.log('   Execute o restante (atualização de atendimentos) via SQL Editor.');
      console.log('   Arquivo: supabase/migrations/20251215053730_migrate_old_whatsapp_data.sql');
      console.log('   (Apenas a parte de UPDATE atendimentos)');
    }
    
    return true;
  } catch (error) {
    console.error('❌ Erro ao executar migração:', error.message);
    return false;
  }
}

runMigration().catch(console.error);

