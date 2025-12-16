/**
 * Script para atualizar atendimentos via Edge Function
 */

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function updateAtendimentos() {
  console.log('🚀 Atualizando atendimentos...\n');
  
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/update-atendimentos`, {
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
    console.log('✅ Atendimentos atualizados com sucesso!');
    console.log('📊 Resultado:', JSON.stringify(result, null, 2));
    
    return true;
  } catch (error) {
    console.error('❌ Erro ao atualizar atendimentos:', error.message);
    return false;
  }
}

updateAtendimentos().catch(console.error);

