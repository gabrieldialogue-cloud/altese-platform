import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Client } from "https://deno.land/x/postgres@v0.17.0/mod.ts";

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
    const dbUrl = Deno.env.get('SUPABASE_DB_URL');
    
    // Tentar conectar diretamente ao PostgreSQL se tivermos a URL
    if (dbUrl) {
      try {
        const client = new Client(dbUrl);
        await client.connect();

        const sql = `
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

          SELECT public.create_clientes_policies();
        `;

        const result = await client.queryObject(sql);
        await client.end();

        return new Response(
          JSON.stringify({ success: true, message: 'Políticas criadas com sucesso', result }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch (pgError) {
        console.error('PostgreSQL connection error:', pgError);
      }
    }

    // Fallback: retornar SQL para execução manual
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: 'Não foi possível conectar ao banco. Execute o SQL manualmente.',
        sql: `CREATE OR REPLACE FUNCTION public.create_clientes_policies()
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

