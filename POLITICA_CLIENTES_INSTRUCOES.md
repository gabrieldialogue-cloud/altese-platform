# Instruções para Aplicar Política RLS de Clientes

## Problema
Os vendedores não conseguem criar clientes porque não há política RLS de INSERT na tabela `clientes`.

## Solução
Execute o seguinte SQL no **Supabase Dashboard > SQL Editor**:

```sql
-- Permitir que vendedores e supervisores possam criar clientes
CREATE POLICY IF NOT EXISTS "Vendedores and supervisors can insert clientes"
ON public.clientes
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);

-- Permitir que vendedores e supervisores possam atualizar clientes
CREATE POLICY IF NOT EXISTS "Vendedores and supervisors can update clientes"
ON public.clientes
FOR UPDATE
USING (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);
```

## Passos:
1. Acesse: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new
2. Cole o SQL acima
3. Clique em "Run" ou pressione Ctrl+Enter
4. Verifique se apareceu "Success. No rows returned"

Após executar, os vendedores poderão criar novos contatos e iniciar conversas.

