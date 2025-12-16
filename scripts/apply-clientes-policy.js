import fetch from 'node-fetch';

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const sql = `
-- Permitir que vendedores e supervisores possam criar clientes
-- Isso é necessário para que vendedores possam iniciar conversas com novos contatos

CREATE POLICY IF NOT EXISTS "Vendedores and supervisors can insert clientes"
ON public.clientes
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);

-- Permitir que vendedores e supervisores possam atualizar clientes
-- Isso é necessário para atualizar nomes de contatos existentes

CREATE POLICY IF NOT EXISTS "Vendedores and supervisors can update clientes"
ON public.clientes
FOR UPDATE
USING (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);
`;

async function applyMigration() {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`
      },
      body: JSON.stringify({ query: sql })
    });

    const data = await response.json();
    
    if (!response.ok) {
      console.error('Erro:', data);
      throw new Error(`Erro ${response.status}: ${JSON.stringify(data)}`);
    }

    console.log('✅ Políticas RLS criadas com sucesso!');
    console.log(data);
  } catch (error) {
    console.error('❌ Erro ao aplicar migration:', error);
    throw error;
  }
}

applyMigration();

