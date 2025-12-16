const SUPABASE_PROJECT_REF = 'ptwrrcqttnvcvlnxsvut';
const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'sbp_2b3360917868d4faf6d4ed809b819ef9c42f4e5';

const sql = `-- Função para criar políticas RLS de clientes
CREATE OR REPLACE FUNCTION public.create_clientes_policies()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Criar política de INSERT se não existir
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'clientes' 
    AND policyname = 'Vendedores and supervisors can insert clientes'
  ) THEN
    EXECUTE 'CREATE POLICY "Vendedores and supervisors can insert clientes"
      ON public.clientes
      FOR INSERT
      WITH CHECK (
        has_role(auth.uid(), ''vendedor''::app_role) OR 
        has_role(auth.uid(), ''supervisor''::app_role) OR 
        has_role(auth.uid(), ''super_admin''::app_role)
      )';
  END IF;

  -- Criar política de UPDATE se não existir
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'clientes' 
    AND policyname = 'Vendedores and supervisors can update clientes'
  ) THEN
    EXECUTE 'CREATE POLICY "Vendedores and supervisors can update clientes"
      ON public.clientes
      FOR UPDATE
      USING (
        has_role(auth.uid(), ''vendedor''::app_role) OR 
        has_role(auth.uid(), ''supervisor''::app_role) OR 
        has_role(auth.uid(), ''super_admin''::app_role)
      )';
  END IF;

  RETURN json_build_object('success', true, 'message', 'Políticas criadas com sucesso');
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

SELECT public.create_clientes_policies();`;

async function executeSQL() {
  try {
    console.log('🔄 Executando SQL via Management API...\n');
    
    const response = await fetch(`https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/database/query`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: sql
      })
    });

    const result = await response.json();
    
    console.log('📊 Status:', response.status);
    console.log('📄 Resposta:', JSON.stringify(result, null, 2));
    
    if (response.ok) {
      console.log('\n✅ SQL executado com sucesso!');
      console.log('✅ Políticas RLS criadas!');
      console.log('✅ Agora os vendedores podem criar clientes!');
    } else {
      console.log('\n❌ Erro ao executar SQL:', result.message || result.error);
    }
  } catch (error) {
    console.error('❌ Erro:', error.message);
    console.error('\n💡 Solução alternativa: Execute o SQL manualmente no Dashboard:');
    console.error('   https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
  }
}

executeSQL();

