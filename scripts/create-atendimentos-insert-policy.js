const SUPABASE_PROJECT_REF = 'ptwrrcqttnvcvlnxsvut';
const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'sbp_2b3360917868d4faf6d4ed809b819ef9c42f4e5';

const sql = `-- Remover políticas existentes se houver
DROP POLICY IF EXISTS "Vendedores can insert atendimentos for personal numbers" ON public.atendimentos;
DROP POLICY IF EXISTS "Supervisors and admins can insert atendimentos" ON public.atendimentos;

-- Permitir que vendedores criem atendimentos para seus números pessoais
CREATE POLICY "Vendedores can insert atendimentos for personal numbers"
ON public.atendimentos
FOR INSERT
WITH CHECK (
  -- O usuário é um vendedor
  has_role(auth.uid(), 'vendedor'::app_role)
  AND
  -- O atendimento está sendo atribuído ao próprio vendedor
  vendedor_fixo_id IN (
    SELECT id FROM public.usuarios WHERE user_id = auth.uid()
  )
  AND
  -- O atendimento é do tipo pessoal (vendedores só podem criar atendimentos pessoais)
  number_type = 'pessoal'
  AND
  -- O whatsapp_number_id (se fornecido) pertence ao vendedor
  (
    whatsapp_number_id IS NULL
    OR
    whatsapp_number_id IN (
      SELECT id FROM public.whatsapp_numbers 
      WHERE vendedor_id IN (
        SELECT id FROM public.usuarios WHERE user_id = auth.uid()
      )
      AND number_type = 'pessoal'
    )
  )
);

-- Permitir que supervisores e super_admins criem atendimentos
CREATE POLICY "Supervisors and admins can insert atendimentos"
ON public.atendimentos
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'supervisor'::app_role)
  OR
  has_role(auth.uid(), 'super_admin'::app_role)
);`;

async function executeSQL() {
  try {
    console.log('🔄 Criando política RLS de INSERT para atendimentos...\n');
    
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
      console.log('\n✅ Política RLS criada com sucesso!');
      console.log('✅ Agora os vendedores podem criar atendimentos para seus números pessoais!');
    } else {
      console.log('\n❌ Erro ao criar política:', result.message || result.error);
    }
  } catch (error) {
    console.error('❌ Erro:', error.message);
  }
}

executeSQL();

