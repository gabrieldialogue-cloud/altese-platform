// Chamar a função analyze-contacts via API
const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTI3NzY5MzQsImV4cCI6MjA2ODM1MjkzNH0.5X01djoMaAVJi3AENw11EC5lwXsy4ts6x3wMkop0zlk';

async function callAnalyzeFunction() {
  try {
    console.log('🚀 Chamando função analyze-contacts...\n');
    
    const response = await fetch(`${SUPABASE_URL}/functions/v1/analyze-contacts`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const text = await response.text();
    console.log('Status:', response.status);
    console.log('Response:', text);
    
    if (response.ok) {
      const data = JSON.parse(text);
      console.log('\n' + '='.repeat(80));
      console.log('📊 RESULTADO DA ANÁLISE');
      console.log('='.repeat(80));
      console.log(JSON.stringify(data, null, 2));
    }
  } catch (error) {
    console.error('Erro:', error);
  }
}

callAnalyzeFunction();

