const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function executeCreatePolicy() {
  try {
    console.log('📞 Chamando edge function para criar políticas...\n');
    
    const response = await fetch(`${SUPABASE_URL}/functions/v1/create-clientes-policy-direct`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();
    
    console.log('📊 Status:', response.status);
    console.log('📄 Resposta:', JSON.stringify(data, null, 2));
    
    if (data.success) {
      console.log('\n✅ Políticas criadas com sucesso!');
    } else {
      console.log('\n⚠️ Erro:', data.error || data.note);
      if (data.sql) {
        console.log('\n📋 Execute este SQL manualmente no Dashboard:');
        console.log('─'.repeat(80));
        console.log(data.sql);
        console.log('─'.repeat(80));
      }
    }
  } catch (error) {
    console.error('❌ Erro ao chamar função:', error);
  }
}

executeCreatePolicy();

