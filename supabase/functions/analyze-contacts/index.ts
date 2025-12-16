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
    // Esta função não requer autenticação externa, usa service role internamente
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    console.log('🔍 Iniciando análise dos contatos do vendedor Juan...\n');

    // 1. Buscar vendedor Juan
    const { data: vendedorJuan, error: vendedorError } = await supabase
      .from('usuarios')
      .select('id, nome, email, created_at')
      .ilike('nome', '%juan%')
      .eq('role', 'vendedor')
      .single();

    if (vendedorError || !vendedorJuan) {
      return new Response(JSON.stringify({ 
        error: 'Vendedor Juan não encontrado', 
        details: vendedorError 
      }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Buscar número pessoal do Juan
    const { data: numeroPessoal, error: numeroError } = await supabase
      .from('whatsapp_numbers')
      .select('*')
      .eq('vendedor_id', vendedorJuan.id)
      .eq('number_type', 'pessoal')
      .eq('api_type', 'evolution')
      .maybeSingle();

    if (numeroError) {
      return new Response(JSON.stringify({ 
        error: 'Erro ao buscar número pessoal', 
        details: numeroError 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!numeroPessoal) {
      return new Response(JSON.stringify({ 
        error: 'Número pessoal não encontrado para o vendedor Juan'
      }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 3. Buscar atendimentos do número pessoal do Juan
    // Primeiro tentar buscar todos os atendimentos da instância (sem filtro de vendedor devido a RLS)
    let atendimentos: any[] = [];
    let atendimentosError: any = null;
    
    // Tentar com filtro de vendedor primeiro
    const atendimentosResponse = await supabase
      .from('atendimentos')
      .select(`
        id,
        cliente_id,
        vendedor_fixo_id,
        number_type,
        whatsapp_number_id,
        evolution_instance_name,
        source,
        status,
        created_at,
        clientes (
          id,
          nome,
          telefone,
          push_name,
          created_at
        )
      `)
      .eq('evolution_instance_name', numeroPessoal.evolution_instance_name)
      .eq('source', 'evolution')
      .eq('number_type', 'pessoal')
      .eq('vendedor_fixo_id', vendedorJuan.id)
      .order('created_at', { ascending: false });
    
    if (atendimentosResponse.error) {
      console.log('Erro ao buscar com filtro de vendedor, tentando sem filtro:', atendimentosResponse.error);
      // Tentar sem filtro de vendedor
      const atendimentosResponse2 = await supabase
        .from('atendimentos')
        .select(`
          id,
          cliente_id,
          vendedor_fixo_id,
          number_type,
          whatsapp_number_id,
          evolution_instance_name,
          source,
          status,
          created_at,
          clientes (
            id,
            nome,
            telefone,
            push_name,
            created_at
          )
        `)
        .eq('evolution_instance_name', numeroPessoal.evolution_instance_name)
        .eq('source', 'evolution')
        .order('created_at', { ascending: false });
      
      atendimentos = atendimentosResponse2.data || [];
      atendimentosError = atendimentosResponse2.error;
      
      // Filtrar por vendedor no código se necessário
      if (atendimentos.length > 0) {
        atendimentos = atendimentos.filter(a => 
          a.vendedor_fixo_id === vendedorJuan.id && 
          a.number_type === 'pessoal'
        );
      }
    } else {
      atendimentos = atendimentosResponse.data || [];
      atendimentosError = atendimentosResponse.error;
    }

    if (atendimentosError) {
      return new Response(JSON.stringify({ 
        error: 'Erro ao buscar atendimentos', 
        details: atendimentosError 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 4. Analisar cada atendimento
    const analysis = {
      vendedor: vendedorJuan,
      numeroPessoal: {
        id: numeroPessoal.id,
        name: numeroPessoal.name,
        evolution_instance_name: numeroPessoal.evolution_instance_name,
        evolution_phone_number: numeroPessoal.evolution_phone_number,
      },
      totalAtendimentos: atendimentos?.length || 0,
      atendimentos: atendimentos?.map((atendimento) => {
        const cliente = atendimento.clientes as any;
        const telefone = cliente?.telefone || '';
        const instanceNumber = numeroPessoal.evolution_phone_number?.replace(/\D/g, '') || '';
        const telefoneClean = telefone.replace(/\D/g, '');
        
        const isValidPhone = /^\d{10,15}$/.test(telefoneClean);
        const isInstanceNumber = telefoneClean === instanceNumber;
        const isNumericOnly = /^\d+$/.test(telefone);

        return {
          atendimento_id: atendimento.id,
          cliente_id: atendimento.cliente_id,
          cliente_nome: cliente?.nome || 'Sem nome',
          cliente_telefone: telefone,
          cliente_telefone_clean: telefoneClean,
          cliente_created_at: cliente?.created_at,
          atendimento_created_at: atendimento.created_at,
          instance_phone_number: numeroPessoal.evolution_phone_number,
          instance_phone_number_clean: instanceNumber,
          analysis: {
            isValidPhone,
            isInstanceNumber,
            isNumericOnly,
            telefoneLength: telefoneClean.length,
            status: isInstanceNumber 
              ? '❌ É o número da instância (PROBLEMA!)' 
              : !isValidPhone 
                ? '⚠️ Formato inválido'
                : '✅ Número válido',
            problema: isInstanceNumber || !isValidPhone || !isNumericOnly
          }
        };
      }) || [],
      problemas: [] as string[]
    };

    // Identificar problemas
    analysis.atendimentos.forEach((atend) => {
      if (atend.analysis.problema) {
        analysis.problemas.push(
          `${atend.cliente_nome}: ${atend.analysis.status} (telefone: ${atend.cliente_telefone})`
        );
      }
    });

    // 5. Buscar mensagens para contexto adicional
    if (atendimentos && atendimentos.length > 0) {
      for (const atendimento of atendimentos.slice(0, 5)) {
        const { data: mensagens } = await supabase
          .from('mensagens')
          .select('id, conteudo, remetente_tipo, created_at')
          .eq('atendimento_id', atendimento.id)
          .order('created_at', { ascending: true })
          .limit(3);

        const atendimentoAnalisado = analysis.atendimentos.find(a => a.atendimento_id === atendimento.id);
        if (atendimentoAnalisado) {
          (atendimentoAnalisado as any).primeiras_mensagens = mensagens?.map(m => ({
            remetente: m.remetente_tipo,
            conteudo: m.conteudo?.substring(0, 50),
            created_at: m.created_at
          })) || [];
        }
      }
    }

    console.log('✅ Análise concluída');
    console.log(JSON.stringify(analysis, null, 2));

    return new Response(JSON.stringify(analysis, null, 2), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Erro na análise:', error);
    return new Response(JSON.stringify({ 
      error: 'Erro ao analisar contatos', 
      details: error instanceof Error ? error.message : 'Unknown error'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

