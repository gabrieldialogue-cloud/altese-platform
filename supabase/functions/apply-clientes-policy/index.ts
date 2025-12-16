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

    // Criar função PostgreSQL para executar as políticas se não existir
    const createFunctionSql = `
      CREATE OR REPLACE FUNCTION public.create_clientes_policies()
      RETURNS JSON
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $$
      BEGIN
        -- Criar política de INSERT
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

        -- Criar política de UPDATE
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

    // Primeiro, criar a função
    const { error: functionError } = await supabase.rpc('exec_sql', { query: createFunctionSql }).catch(() => {
      // Se não existir exec_sql, criar diretamente via query
      return { error: { message: 'Função exec_sql não encontrada' } };
    });

    // Agora executar a função para criar as políticas
    const { data, error } = await supabase.rpc('create_clientes_policies');

    if (error) {
      console.error('Error:', error);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: error.message,
          sql: sql // Retornar SQL para execução manual se necessário
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, message: 'Políticas RLS criadas com sucesso' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error',
        note: 'Execute o SQL da migration manualmente no Supabase Dashboard'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

