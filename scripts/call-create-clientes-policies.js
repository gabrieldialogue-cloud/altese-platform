const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTI3NzY5MzQsImV4cCI6MjA2ODM1MjkzNH0.8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8vJ8';

async function callFunction() {
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/create-clientes-policies`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();
    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

callFunction();

