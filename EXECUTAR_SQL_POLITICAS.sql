-- ============================================
-- SQL PARA EXECUTAR NO SUPABASE DASHBOARD
-- ============================================
-- URL: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new
-- 
-- Copie TODO este arquivo e cole no SQL Editor do Supabase Dashboard
-- Clique em "Run" ou pressione Ctrl+Enter
-- ============================================

-- Função para criar políticas RLS de clientes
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

-- Executar a função imediatamente para criar as políticas
SELECT public.create_clientes_policies();

