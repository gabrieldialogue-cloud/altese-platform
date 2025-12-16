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
    
    // Criar cliente com Service Role Key para ter permissões administrativas
    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    // SQL para criar função e políticas
    const sql = `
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

      -- Executar a função para criar as políticas
      SELECT public.create_clientes_policies();
    `;

    // Tentar executar via RPC se existir uma função exec_sql
    // Caso contrário, vamos usar uma abordagem diferente
    const { data: rpcData, error: rpcError } = await supabase.rpc('exec_sql', { 
      query: sql 
    }).catch(() => ({ data: null, error: { message: 'exec_sql não existe' } }));

    if (!rpcError) {
      return new Response(
        JSON.stringify({ success: true, data: rpcData }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Se exec_sql não existir, tentar executar via query direta usando fetch para Management API
    // Mas primeiro, vamos tentar criar a função via uma query preparada
    // Infelizmente, o Supabase client não permite DDL direto
    
    // Vamos usar o método de executar múltiplas queries sequenciais
    // Primeiro criar a função
    const createFunctionSql = `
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

    // Executar SQL via Management API usando fetch direto
    const managementApiUrl = `https://api.supabase.com/v1/projects/${Deno.env.get('SUPABASE_PROJECT_REF')}/database/query`;
    const accessToken = Deno.env.get('SUPABASE_ACCESS_TOKEN') || '';
    
    if (accessToken) {
      try {
        // Primeiro criar a função
        const createResponse = await fetch(managementApiUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: createFunctionSql
          })
        });

        const createResult = await createResponse.json();
        console.log('Create function result:', createResult);

        // Agora executar a função
        const executeResponse = await fetch(managementApiUrl, {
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
        console.log('Execute function result:', executeResult);

        if (executeResponse.ok) {
          return new Response(
            JSON.stringify({ success: true, result: executeResult }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      } catch (error) {
        console.error('Management API error:', error);
      }
    }

    // Como última tentativa, vamos tentar criar a função via uma query SQL preparada
    // usando o Supabase client com uma função auxiliar
    // Mas isso não funciona porque o client não permite DDL
    
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: 'Não foi possível executar via API. Execute manualmente no Dashboard.',
        sql: createFunctionSql + '\n\nSELECT public.create_clientes_policies();'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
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

