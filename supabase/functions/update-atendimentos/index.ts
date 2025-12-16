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

    console.log('Atualizando atendimentos...');

    // Step 3: Update Meta atendimentos
    console.log('Atualizando atendimentos Meta...');
    const { data: metaNumbers } = await supabase
      .from('whatsapp_numbers')
      .select('id')
      .eq('api_type', 'meta')
      .eq('number_type', 'principal')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .single();

    if (metaNumbers) {
      const { data: metaAtendimentos, error: metaError } = await supabase
        .from('atendimentos')
        .select('id')
        .eq('source', 'meta')
        .is('whatsapp_number_id', null);

      if (metaError) {
        throw metaError;
      }

      if (metaAtendimentos && metaAtendimentos.length > 0) {
        const { error: updateError } = await supabase
          .from('atendimentos')
          .update({
            whatsapp_number_id: metaNumbers.id,
            number_type: 'principal'
          })
          .eq('source', 'meta')
          .is('whatsapp_number_id', null);

        if (updateError) {
          console.error('Erro ao atualizar atendimentos Meta:', updateError);
        } else {
          console.log(`✅ ${metaAtendimentos.length} atendimentos Meta atualizados`);
        }
      }
    }

    // Step 4: Update Evolution atendimentos
    console.log('Atualizando atendimentos Evolution...');
    const { data: evolutionAtendimentos, error: evolutionError } = await supabase
      .from('atendimentos')
      .select('id, evolution_instance_name, vendedor_fixo_id')
      .eq('source', 'evolution')
      .not('evolution_instance_name', 'is', null)
      .neq('evolution_instance_name', '')
      .is('whatsapp_number_id', null);

    if (evolutionError) {
      throw evolutionError;
    }

    if (evolutionAtendimentos && evolutionAtendimentos.length > 0) {
      for (const atendimento of evolutionAtendimentos) {
        // Buscar número correspondente
        let query = supabase
          .from('whatsapp_numbers')
          .select('id, number_type, vendedor_id')
          .eq('api_type', 'evolution')
          .eq('evolution_instance_name', atendimento.evolution_instance_name);

        if (atendimento.vendedor_fixo_id) {
          query = query.eq('vendedor_id', atendimento.vendedor_fixo_id);
        }

        const { data: matchingNumber, error: numberError } = await query
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (numberError) {
          console.error(`Erro ao buscar número para atendimento ${atendimento.id}:`, numberError);
          continue;
        }

        if (matchingNumber) {
          const updateData: any = {
            whatsapp_number_id: matchingNumber.id,
            number_type: matchingNumber.number_type
          };

          // Se não tem vendedor mas encontrou um número pessoal, atualizar vendedor também
          if (!atendimento.vendedor_fixo_id && matchingNumber.vendedor_id && matchingNumber.number_type === 'pessoal') {
            updateData.vendedor_fixo_id = matchingNumber.vendedor_id;
          }

          const { error: updateError } = await supabase
            .from('atendimentos')
            .update(updateData)
            .eq('id', atendimento.id);

          if (updateError) {
            console.error(`Erro ao atualizar atendimento ${atendimento.id}:`, updateError);
          } else {
            console.log(`✅ Atendimento ${atendimento.id} atualizado`);
          }
        }
      }
    }

    // Step 5: Set default number_type
    console.log('Definindo number_type padrão...');
    const { error: defaultError } = await supabase
      .from('atendimentos')
      .update({ number_type: 'principal' })
      .is('number_type', null);

    if (defaultError) {
      console.error('Erro ao definir number_type padrão:', defaultError);
    } else {
      console.log('✅ number_type padrão definido');
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Atendimentos atualizados com sucesso!'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Erro na atualização:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

