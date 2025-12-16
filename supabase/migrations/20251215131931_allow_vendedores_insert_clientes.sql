-- Permitir que vendedores e supervisores possam criar clientes
-- Isso é necessário para que vendedores possam iniciar conversas com novos contatos

CREATE POLICY "Vendedores and supervisors can insert clientes"
ON public.clientes
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);

-- Permitir que vendedores e supervisores possam atualizar clientes
-- Isso é necessário para atualizar nomes de contatos existentes

CREATE POLICY "Vendedores and supervisors can update clientes"
ON public.clientes
FOR UPDATE
USING (
  has_role(auth.uid(), 'vendedor'::app_role) OR 
  has_role(auth.uid(), 'supervisor'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);

