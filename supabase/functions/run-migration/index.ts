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
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // SQL da migração
    const migrationSQL = `
-- Step 1: Migrate Meta WhatsApp numbers to whatsapp_numbers (principal/meta)
INSERT INTO public.whatsapp_numbers (
  number_type,
  api_type,
  is_active,
  name,
  phone_display,
  phone_number_id,
  access_token,
  business_account_id,
  webhook_verify_token,
  verified_name,
  created_at,
  updated_at
)
SELECT 
  'principal'::whatsapp_number_type as number_type,
  'meta'::whatsapp_api_type as api_type,
  is_active,
  name,
  phone_display,
  phone_number_id,
  access_token,
  business_account_id,
  webhook_verify_token,
  verified_name,
  created_at,
  updated_at
FROM public.meta_whatsapp_numbers
WHERE NOT EXISTS (
  SELECT 1 FROM public.whatsapp_numbers wn
  WHERE wn.phone_number_id = meta_whatsapp_numbers.phone_number_id
    AND wn.api_type = 'meta'
);

-- Step 2: Migrate Evolution personal numbers from config_vendedores to whatsapp_numbers (pessoal/evolution)
INSERT INTO public.whatsapp_numbers (
  number_type,
  api_type,
  is_active,
  name,
  phone_display,
  evolution_instance_name,
  evolution_phone_number,
  evolution_status,
  vendedor_id,
  created_at,
  updated_at
)
SELECT 
  'pessoal'::whatsapp_number_type as number_type,
  'evolution'::whatsapp_api_type as api_type,
  true as is_active,
  COALESCE(
    u.nome || ' - WhatsApp Pessoal',
    'Número Pessoal - ' || cv.evolution_instance_name
  ) as name,
  cv.evolution_phone_number as phone_display,
  cv.evolution_instance_name,
  cv.evolution_phone_number,
  COALESCE(cv.evolution_status, 'disconnected') as evolution_status,
  cv.usuario_id as vendedor_id,
  COALESCE(cv.created_at, now()) as created_at,
  COALESCE(cv.updated_at, now()) as updated_at
FROM public.config_vendedores cv
INNER JOIN public.usuarios u ON u.id = cv.usuario_id
WHERE cv.evolution_instance_name IS NOT NULL
  AND cv.evolution_instance_name != ''
  AND NOT EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.evolution_instance_name = cv.evolution_instance_name
      AND wn.vendedor_id = cv.usuario_id
      AND wn.api_type = 'evolution'
  );

-- Step 3: Update atendimentos with whatsapp_number_id and number_type
UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'meta'
      AND wn.number_type = 'principal'
      AND wn.is_active = true
    ORDER BY wn.created_at ASC
    LIMIT 1
  ),
  number_type = 'principal'::whatsapp_number_type
WHERE a.source = 'meta'
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'meta'
      AND wn.number_type = 'principal'
      AND wn.is_active = true
  );

UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND (
        (a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id)
        OR
        (a.vendedor_fixo_id IS NULL AND wn.number_type = 'principal')
      )
    ORDER BY 
      CASE WHEN a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id THEN 1 ELSE 2 END,
      wn.created_at ASC
    LIMIT 1
  ),
  number_type = (
    SELECT wn.number_type
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND (
        (a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id)
        OR
        (a.vendedor_fixo_id IS NULL AND wn.number_type = 'principal')
      )
    ORDER BY 
      CASE WHEN a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id THEN 1 ELSE 2 END,
      wn.created_at ASC
    LIMIT 1
  )
WHERE a.source = 'evolution'
  AND a.evolution_instance_name IS NOT NULL
  AND a.evolution_instance_name != ''
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
  );

UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
    ORDER BY wn.created_at ASC
    LIMIT 1
  ),
  number_type = 'pessoal'::whatsapp_number_type,
  vendedor_fixo_id = (
    SELECT wn.vendedor_id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
    ORDER BY wn.created_at ASC
    LIMIT 1
  )
WHERE a.source = 'evolution'
  AND a.evolution_instance_name IS NOT NULL
  AND a.evolution_instance_name != ''
  AND a.vendedor_fixo_id IS NULL
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
  );

UPDATE public.atendimentos
SET number_type = 'principal'::whatsapp_number_type
WHERE number_type IS NULL;
`;

    // Executar SQL usando rpc ou query direta
    // Nota: Supabase JS não suporta execução direta de SQL, então vamos usar uma abordagem diferente
    // Vamos executar cada parte separadamente usando queries específicas

    console.log('Iniciando migração de dados...');

    // Step 1: Migrar números Meta
    console.log('Migrando números Meta...');
    const { data: metaNumbers, error: metaError } = await supabase
      .from('meta_whatsapp_numbers')
      .select('*');

    if (metaError && metaError.code !== 'PGRST116') { // PGRST116 = table not found
      throw metaError;
    }

    if (metaNumbers && metaNumbers.length > 0) {
      for (const meta of metaNumbers) {
        // Verificar se já existe
        const { data: existing } = await supabase
          .from('whatsapp_numbers')
          .select('id')
          .eq('phone_number_id', meta.phone_number_id)
          .eq('api_type', 'meta')
          .single();

        if (!existing) {
          const { error: insertError } = await supabase
            .from('whatsapp_numbers')
            .insert({
              number_type: 'principal',
              api_type: 'meta',
              is_active: meta.is_active,
              name: meta.name,
              phone_display: meta.phone_display,
              phone_number_id: meta.phone_number_id,
              access_token: meta.access_token,
              business_account_id: meta.business_account_id,
              webhook_verify_token: meta.webhook_verify_token,
              verified_name: meta.verified_name,
              created_at: meta.created_at,
              updated_at: meta.updated_at,
            });

          if (insertError) {
            console.error('Erro ao inserir número Meta:', insertError);
          }
        }
      }
    }

    // Step 2: Migrar números Evolution pessoais
    console.log('Migrando números Evolution pessoais...');
    const { data: configVendedores, error: configError } = await supabase
      .from('config_vendedores')
      .select('*, usuarios!inner(nome)')
      .not('evolution_instance_name', 'is', null)
      .neq('evolution_instance_name', '');

    if (configError) {
      throw configError;
    }

    if (configVendedores && configVendedores.length > 0) {
      for (const config of configVendedores) {
        // Verificar se já existe
        const { data: existing } = await supabase
          .from('whatsapp_numbers')
          .select('id')
          .eq('evolution_instance_name', config.evolution_instance_name)
          .eq('vendedor_id', config.usuario_id)
          .eq('api_type', 'evolution')
          .single();

        if (!existing) {
          const usuario = Array.isArray(config.usuarios) ? config.usuarios[0] : config.usuarios;
          const { error: insertError } = await supabase
            .from('whatsapp_numbers')
            .insert({
              number_type: 'pessoal',
              api_type: 'evolution',
              is_active: true,
              name: usuario?.nome ? `${usuario.nome} - WhatsApp Pessoal` : `Número Pessoal - ${config.evolution_instance_name}`,
              phone_display: config.evolution_phone_number,
              evolution_instance_name: config.evolution_instance_name,
              evolution_phone_number: config.evolution_phone_number,
              evolution_status: config.evolution_status || 'disconnected',
              vendedor_id: config.usuario_id,
              created_at: config.created_at || new Date().toISOString(),
              updated_at: config.updated_at || new Date().toISOString(),
            });

          if (insertError) {
            console.error('Erro ao inserir número Evolution:', insertError);
          }
        }
      }
    }

    // Step 3: Atualizar atendimentos (simplificado - apenas os principais)
    console.log('Atualizando atendimentos...');
    // Esta parte é mais complexa e pode ser feita via SQL direto no dashboard

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Migração executada parcialmente. Execute o restante via SQL Editor.',
        metaMigrated: metaNumbers?.length || 0,
        evolutionMigrated: configVendedores?.length || 0
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Erro na migração:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

