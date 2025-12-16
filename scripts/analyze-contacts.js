import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
// Use a service role key from environment or paste it here temporarily
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

if (!supabaseKey) {
  console.error('❌ SUPABASE_SERVICE_ROLE_KEY não encontrada!');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function analyzeContacts() {
  console.log('🔍 Analisando contatos do vendedor Juan...\n');
  
  // Buscar vendedor Juan
  const { data: vendedorJuan, error: vendedorError } = await supabase
    .from('usuarios')
    .select('id, nome, email')
    .ilike('nome', '%juan%')
    .eq('role', 'vendedor')
    .single();
  
  if (vendedorError || !vendedorJuan) {
    console.error('❌ Erro ao buscar vendedor Juan:', vendedorError);
    return;
  }
  
  console.log('✅ Vendedor encontrado:', vendedorJuan);
  
  // Buscar número pessoal do Juan
  const { data: numeroPessoal, error: numeroError } = await supabase
    .from('whatsapp_numbers')
    .select('*')
    .eq('vendedor_id', vendedorJuan.id)
    .eq('number_type', 'pessoal')
    .eq('api_type', 'evolution')
    .single();
  
  if (numeroError || !numeroPessoal) {
    console.error('❌ Erro ao buscar número pessoal:', numeroError);
    return;
  }
  
  console.log('✅ Número pessoal encontrado:', {
    id: numeroPessoal.id,
    name: numeroPessoal.name,
    evolution_instance_name: numeroPessoal.evolution_instance_name,
    evolution_phone_number: numeroPessoal.evolution_phone_number
  });
  
  // Buscar atendimentos do número pessoal do Juan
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
  
  // Analisar cada atendimento
  atendimentos?.forEach((atendimento, index) => {
    console.log('='.repeat(80));
    console.log(`📋 ATENDIMENTO ${index + 1}: ${atendimento.clientes?.nome || 'Sem nome'}`);
    console.log('='.repeat(80));
    console.log('ID do Atendimento:', atendimento.id);
    console.log('ID do Cliente:', atendimento.cliente_id);
    console.log('Nome do Cliente:', atendimento.clientes?.nome);
    console.log('Telefone do Cliente:', atendimento.clientes?.telefone);
    console.log('Push Name:', atendimento.clientes?.push_name);
    console.log('Data de Criação do Cliente:', atendimento.clientes?.created_at);
    console.log('Data de Criação do Atendimento:', atendimento.created_at);
    console.log('Vendedor Fixo ID:', atendimento.vendedor_fixo_id);
    console.log('Number Type:', atendimento.number_type);
    console.log('WhatsApp Number ID:', atendimento.whatsapp_number_id);
    console.log('Evolution Instance:', atendimento.evolution_instance_name);
    console.log('Source:', atendimento.source);
    console.log('Status:', atendimento.status);
    
    // Verificar se o telefone parece ser um número válido
    const telefone = atendimento.clientes?.telefone || '';
    const isValidPhone = /^\d{10,13}$/.test(telefone);
    const isInstanceNumber = telefone === numeroPessoal.evolution_phone_number?.replace(/\D/g, '');
    
    console.log('\n🔍 ANÁLISE DO TELEFONE:');
    console.log('  - Telefone válido (10-13 dígitos):', isValidPhone ? '✅' : '❌');
    console.log('  - É o número da instância:', isInstanceNumber ? '⚠️ SIM (PROBLEMA!)' : '✅ Não');
    console.log('  - Comprimento:', telefone.length, 'dígitos');
    console.log('  - Formato:', telefone);
    
    if (!isValidPhone || isInstanceNumber) {
      console.log('\n⚠️ PROBLEMA DETECTADO NESTE CONTATO!');
    }
    
    console.log('\n');
  });
  
  // Buscar mensagens para ver o histórico
  if (atendimentos && atendimentos.length > 0) {
    console.log('\n📨 Analisando mensagens dos atendimentos...\n');
    
    for (const atendimento of atendimentos) {
      const { data: mensagens, error: mensagensError } = await supabase
        .from('mensagens')
        .select('id, conteudo, remetente_tipo, created_at, whatsapp_message_id')
        .eq('atendimento_id', atendimento.id)
        .order('created_at', { ascending: true })
        .limit(5);
      
      if (!mensagensError && mensagens && mensagens.length > 0) {
        console.log(`\n💬 Primeiras mensagens do atendimento ${atendimento.clientes?.nome}:`);
        mensagens.forEach((msg, idx) => {
          console.log(`  ${idx + 1}. [${msg.remetente_tipo}] ${msg.conteudo?.substring(0, 50)}... (${msg.created_at})`);
        });
      }
    }
  }
}

analyzeContacts().catch(console.error);

