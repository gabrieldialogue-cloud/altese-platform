const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

async function runAnalysis() {
  try {
    console.log('🚀 Executando análise dos contatos...\n');
    
    const response = await fetch(`${SUPABASE_URL}/functions/v1/analyze-contacts`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('❌ Erro na requisição:', response.status, error);
      return;
    }

    const data = await response.json();
    
    console.log('='.repeat(80));
    console.log('📊 RESULTADO DA ANÁLISE');
    console.log('='.repeat(80));
    console.log('\n');
    
    console.log('👤 VENDEDOR:');
    console.log(`   Nome: ${data.vendedor?.nome}`);
    console.log(`   ID: ${data.vendedor?.id}`);
    console.log(`   Email: ${data.vendedor?.email}`);
    
    console.log('\n📱 NÚMERO PESSOAL:');
    console.log(`   Nome: ${data.numeroPessoal?.name}`);
    console.log(`   Instance: ${data.numeroPessoal?.evolution_instance_name}`);
    console.log(`   Número: ${data.numeroPessoal?.evolution_phone_number}`);
    
    console.log(`\n📋 TOTAL DE ATENDIMENTOS: ${data.totalAtendimentos}\n`);
    
    if (data.problemas && data.problemas.length > 0) {
      console.log('⚠️ PROBLEMAS ENCONTRADOS:');
      data.problemas.forEach((problema, idx) => {
        console.log(`   ${idx + 1}. ${problema}`);
      });
      console.log('');
    }
    
    console.log('='.repeat(80));
    console.log('DETALHES DOS ATENDIMENTOS:');
    console.log('='.repeat(80));
    
    data.atendimentos?.forEach((atendimento, idx) => {
      console.log(`\n${idx + 1}. ${atendimento.cliente_nome}`);
      console.log('   ─'.repeat(40));
      console.log(`   Atendimento ID: ${atendimento.atendimento_id}`);
      console.log(`   Cliente ID: ${atendimento.cliente_id}`);
      console.log(`   Telefone: ${atendimento.cliente_telefone}`);
      console.log(`   Telefone (limpo): ${atendimento.cliente_telefone_clean}`);
      console.log(`   Número da Instância: ${atendimento.instance_phone_number}`);
      console.log(`   Número da Instância (limpo): ${atendimento.instance_phone_number_clean}`);
      console.log(`   Criado em: ${atendimento.cliente_created_at}`);
      console.log(`   Status: ${atendimento.analysis.status}`);
      console.log(`   É número da instância: ${atendimento.analysis.isInstanceNumber ? 'SIM ⚠️' : 'NÃO ✅'}`);
      console.log(`   Formato válido: ${atendimento.analysis.isValidPhone ? 'SIM ✅' : 'NÃO ❌'}`);
      console.log(`   Apenas números: ${atendimento.analysis.isNumericOnly ? 'SIM ✅' : 'NÃO ❌'}`);
      console.log(`   Tamanho: ${atendimento.analysis.telefoneLength} dígitos`);
      
      if (atendimento.primeiras_mensagens && atendimento.primeiras_mensagens.length > 0) {
        console.log(`   Primeiras mensagens:`);
        atendimento.primeiras_mensagens.forEach((msg, msgIdx) => {
          console.log(`     ${msgIdx + 1}. [${msg.remetente}] ${msg.conteudo}... (${msg.created_at})`);
        });
      }
    });
    
    console.log('\n' + '='.repeat(80));
    console.log('✅ Análise concluída!');
    console.log('='.repeat(80));
    
    // Salvar resultado em arquivo JSON
    const fs = require('fs');
    fs.writeFileSync('analise-contatos-resultado.json', JSON.stringify(data, null, 2));
    console.log('\n💾 Resultado salvo em: analise-contatos-resultado.json\n');
    
  } catch (error) {
    console.error('❌ Erro ao executar análise:', error);
  }
}

runAnalysis();

