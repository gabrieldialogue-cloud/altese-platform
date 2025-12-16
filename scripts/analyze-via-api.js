// Script para analisar contatos via API REST do Supabase

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTI3NzY5MzQsImV4cCI6MjA2ODM1MjkzNH0.5X01djoMaAVJi3AENw11EC5lwXsy4ts6x3wMkop0zlk';

async function analyzeContacts() {
  try {
    console.log('🔍 Analisando contatos via API REST...\n');
    
    // 1. Buscar vendedor Juan
    const vendedorRes = await fetch(
      `${SUPABASE_URL}/rest/v1/usuarios?nome=ilike.*juan*&role=eq.vendedor&select=id,nome,email`,
      {
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Prefer': 'return=representation'
        }
      }
    );
    
    if (!vendedorRes.ok) {
      const errorText = await vendedorRes.text();
      console.error('❌ Erro ao buscar vendedor:', vendedorRes.status, errorText);
      return;
    }
    
    const vendedores = await vendedorRes.json();
    console.log('Debug - vendedores response:', JSON.stringify(vendedores, null, 2));
    
    if (!vendedores || vendedores.length === 0) {
      console.error('❌ Vendedor Juan não encontrado');
      return;
    }
    
    const vendedorJuan = Array.isArray(vendedores) ? vendedores[0] : vendedores;
    console.log('✅ Vendedor encontrado:', vendedorJuan.nome, `(ID: ${vendedorJuan.id})\n`);
    
    // 2. Buscar número pessoal
    const numeroRes = await fetch(
      `${SUPABASE_URL}/rest/v1/whatsapp_numbers?vendedor_id=eq.${vendedorJuan.id}&number_type=eq.pessoal&api_type=eq.evolution&select=*`,
      {
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Prefer': 'return=representation'
        }
      }
    );
    
    const numeros = await numeroRes.json();
    if (!numeros || numeros.length === 0) {
      console.error('❌ Número pessoal não encontrado');
      return;
    }
    
    const numeroPessoal = numeros[0];
    console.log('✅ Número pessoal:', {
      instance: numeroPessoal.evolution_instance_name,
      phone: numeroPessoal.evolution_phone_number
    });
    
    // 3. Buscar atendimentos com clientes - tentar sem filtro de vendedor primeiro
    let atendimentosRes = await fetch(
      `${SUPABASE_URL}/rest/v1/atendimentos?evolution_instance_name=eq.${numeroPessoal.evolution_instance_name}&source=eq.evolution&select=id,cliente_id,vendedor_fixo_id,number_type,created_at,clientes(id,nome,telefone,push_name,created_at)&order=created_at.desc`,
      {
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Prefer': 'return=representation'
        }
      }
    );
    
    if (!atendimentosRes.ok) {
      console.log('Tentando buscar apenas atendimentos da instância...');
      atendimentosRes = await fetch(
        `${SUPABASE_URL}/rest/v1/atendimentos?evolution_instance_name=eq.${encodeURIComponent(numeroPessoal.evolution_instance_name)}&source=eq.evolution&select=*&order=created_at.desc`,
        {
          headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
            'Prefer': 'return=representation'
          }
        }
      );
    }
    
    if (!atendimentosRes.ok) {
      const errorText = await atendimentosRes.text();
      console.error('❌ Erro ao buscar atendimentos:', atendimentosRes.status, errorText);
      return;
    }
    
    const atendimentos = await atendimentosRes.json();
    console.log(`\n📊 Total de atendimentos encontrados: ${atendimentos?.length || 0}`);
    console.log('Debug - Primeiro atendimento:', JSON.stringify(atendimentos?.[0], null, 2));
    
    // Se não retornou com join, buscar clientes separadamente
    let atendimentosComClientes = atendimentos;
    if (atendimentos && atendimentos.length > 0 && !atendimentos[0].clientes) {
      console.log('Buscando clientes separadamente...');
      atendimentosComClientes = await Promise.all(
        atendimentos.map(async (atendimento) => {
          const clienteRes = await fetch(
            `${SUPABASE_URL}/rest/v1/clientes?id=eq.${atendimento.cliente_id}&select=*`,
            {
              headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                'Prefer': 'return=representation'
              }
            }
          );
          const clientes = await clienteRes.json();
          return {
            ...atendimento,
            clientes: clientes?.[0] || null
          };
        })
      );
    }
    
    console.log('');
    
    // 4. Análise
    console.log('='.repeat(80));
    console.log('📋 ANÁLISE DOS CONTATOS');
    console.log('='.repeat(80));
    
    const instanceNumberClean = (numeroPessoal.evolution_phone_number || '').replace(/\D/g, '');
    
    atendimentosComClientes?.forEach((atendimento, idx) => {
      const cliente = atendimento.clientes;
      if (!cliente) return;
      
      const telefone = cliente.telefone || '';
      const telefoneClean = telefone.replace(/\D/g, '');
      const isInstanceNumber = telefoneClean === instanceNumberClean;
      const isValidPhone = /^\d{10,15}$/.test(telefoneClean);
      
      console.log(`\n${idx + 1}. ${cliente.nome || 'Sem nome'}`);
      console.log('   ─'.repeat(40));
      console.log(`   Telefone salvo: "${telefone}"`);
      console.log(`   Telefone (limpo): "${telefoneClean}"`);
      console.log(`   Número da instância: "${numeroPessoal.evolution_phone_number}"`);
      console.log(`   Número da instância (limpo): "${instanceNumberClean}"`);
      console.log(`   Criado em: ${cliente.created_at}`);
      console.log(`   Status: ${isInstanceNumber ? '❌ É o número da instância (PROBLEMA!)' : isValidPhone ? '✅ Número válido' : '⚠️ Formato inválido'}`);
      
      if (isInstanceNumber) {
        console.log(`\n   ⚠️ PROBLEMA DETECTADO: Este contato tem o número da INSTÂNCIA!`);
        console.log(`      O número "${telefoneClean}" é igual ao número da instância "${instanceNumberClean}"`);
      }
    });
    
    console.log('\n' + '='.repeat(80));
    console.log('✅ Análise concluída!');
    console.log('='.repeat(80));
    
  } catch (error) {
    console.error('❌ Erro:', error);
  }
}

analyzeContacts();

