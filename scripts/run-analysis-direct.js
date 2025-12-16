import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const supabase = createClient(supabaseUrl, supabaseKey);

async function runAnalysis() {
  try {
    console.log('🚀 Executando análise dos contatos...\n');

    // 1. Buscar vendedor Juan
    const { data: vendedorJuan, error: vendedorError } = await supabase
      .from('usuarios')
      .select('id, nome, email, created_at')
      .ilike('nome', '%juan%')
      .eq('role', 'vendedor')
      .single();

    if (vendedorError || !vendedorJuan) {
      console.error('❌ Erro ao buscar vendedor Juan:', vendedorError);
      return;
    }

    console.log('✅ Vendedor encontrado:', vendedorJuan.nome, `(ID: ${vendedorJuan.id})`);

    // 2. Buscar número pessoal do Juan
    const { data: numeroPessoal, error: numeroError } = await supabase
      .from('whatsapp_numbers')
      .select('*')
      .eq('vendedor_id', vendedorJuan.id)
      .eq('number_type', 'pessoal')
      .eq('api_type', 'evolution')
      .maybeSingle();

    if (numeroError) {
      console.error('❌ Erro ao buscar número pessoal:', numeroError);
      return;
    }

    if (!numeroPessoal) {
      console.error('❌ Número pessoal não encontrado');
      return;
    }

    console.log('✅ Número pessoal encontrado:', {
      name: numeroPessoal.name,
      instance: numeroPessoal.evolution_instance_name,
      phone: numeroPessoal.evolution_phone_number
    });

    // 3. Buscar atendimentos
    const { data: atendimentos, error: atendimentosError } = await supabase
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

    if (atendimentosError) {
      console.error('❌ Erro ao buscar atendimentos:', atendimentosError);
      return;
    }

    console.log(`\n📊 Total de atendimentos encontrados: ${atendimentos?.length || 0}\n`);

    // 4. Analisar cada atendimento
    console.log('='.repeat(80));
    console.log('📋 ANÁLISE DETALHADA DOS CONTATOS');
    console.log('='.repeat(80));

    const instanceNumberClean = (numeroPessoal.evolution_phone_number || '').replace(/\D/g, '');

    atendimentos?.forEach((atendimento, idx) => {
      const cliente = atendimento.clientes;
      if (!cliente) return;

      const telefone = cliente.telefone || '';
      const telefoneClean = telefone.replace(/\D/g, '');
      const isInstanceNumber = telefoneClean === instanceNumberClean;
      const isValidPhone = /^\d{10,15}$/.test(telefoneClean);
      const isNumericOnly = /^\d+$/.test(telefone);

      console.log(`\n${idx + 1}. ${cliente.nome || 'Sem nome'}`);
      console.log('   ─'.repeat(40));
      console.log(`   Atendimento ID: ${atendimento.id}`);
      console.log(`   Cliente ID: ${cliente.id}`);
      console.log(`   Telefone salvo: "${telefone}"`);
      console.log(`   Telefone (limpo): "${telefoneClean}"`);
      console.log(`   Número da instância: "${numeroPessoal.evolution_phone_number}"`);
      console.log(`   Número da instância (limpo): "${instanceNumberClean}"`);
      console.log(`   Criado em: ${cliente.created_at}`);
      console.log(`   Push Name: ${cliente.push_name || 'N/A'}`);
      console.log('');
      console.log(`   📊 ANÁLISE:`);
      console.log(`      ✅ É número válido (10-15 dígitos): ${isValidPhone ? 'SIM' : 'NÃO'}`);
      console.log(`      ${isInstanceNumber ? '❌' : '✅'} É o número da instância: ${isInstanceNumber ? 'SIM (PROBLEMA!)' : 'NÃO'}`);
      console.log(`      ${isNumericOnly ? '✅' : '❌'} Apenas números: ${isNumericOnly ? 'SIM' : 'NÃO'}`);
      console.log(`      📏 Tamanho: ${telefoneClean.length} dígitos`);
      console.log(`      ${isInstanceNumber || !isValidPhone ? '⚠️ STATUS: PROBLEMA DETECTADO!' : '✅ STATUS: OK'}`);

      if (isInstanceNumber) {
        console.log(`\n   ❌ PROBLEMA: Este contato tem o número da INSTÂNCIA ao invés do número do CLIENTE!`);
        console.log(`      O número "${telefoneClean}" é igual ao número da instância "${instanceNumberClean}"`);
        console.log(`      Isso indica que o número foi extraído incorretamente do webhook.`);
      }
    });

    console.log('\n' + '='.repeat(80));
    console.log('✅ Análise concluída!');
    console.log('='.repeat(80));

  } catch (error) {
    console.error('❌ Erro ao executar análise:', error);
  }
}

runAnalysis();

