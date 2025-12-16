import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

    // Tentar executar a função se ela já existir
    let { data, error } = await supabase.rpc('create_clientes_policies');

    if (error) {
      // Se a função não existir, precisamos criá-la primeiro
      // Infelizmente não podemos executar DDL via client
      // Vamos usar a Management API se tivermos o token
      
      const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
      const accessToken = Deno.env.get('SUPABASE_ACCESS_TOKEN');
      
      if (accessToken && projectRef) {
        // Usar Management API para executar SQL
        const managementUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`;
        
        const createFunctionSQL = `
CREATE OR REPLACE FUNCTION public.create_clientes_policies()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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
        `;

        try {
          const createResponse = await fetch(managementUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              query: createFunctionSQL
            })
          });

          if (createResponse.ok) {
            // Agora executar a função
            const executeResponse = await fetch(managementUrl, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                query: 'SELECT public.create_clientes_policies();'
              })
            });

            const executeResult = await executeResponse.json();
            
            if (executeResponse.ok) {
              return new Response(
                JSON.stringify({ success: true, result: executeResult }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              );
            }
          }
        } catch (apiError) {
          console.error('Management API error:', apiError);
        }
      }

      return new Response(
        JSON.stringify({ 
          success: false, 
          error: error.message,
          note: 'A função create_clientes_policies não existe. Execute o SQL manualmente no Dashboard.',
          sql: `-- Execute este SQL no Supabase Dashboard SQL Editor:
-- https://supabase.com/dashboard/project/${projectRef || 'seu-projeto'}/sql/new

CREATE OR REPLACE FUNCTION public.create_clientes_policies()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

SELECT public.create_clientes_policies();`
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, data }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

