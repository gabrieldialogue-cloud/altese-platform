// Script para corrigir números de telefone incompletos no banco de dados
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixIncompletePhones() {
  try {
    console.log('🔧 Corrigindo números de telefone incompletos...\n');
    
    // Buscar todos os clientes com números de 10 dígitos que começam com 1
    const { data: clientes, error: clientesError } = await supabase
      .from('clientes')
      .select('id, nome, telefone')
      .like('telefone', '1%');
    
    if (clientesError) {
      console.error('❌ Erro ao buscar clientes:', clientesError);
      return;
    }
    
    if (!clientes || clientes.length === 0) {
      console.log('✅ Nenhum cliente com número suspeito encontrado');
      return;
    }
    
    console.log(`📋 Encontrados ${clientes.length} cliente(s) com números começando com 1:`);
    
    const toFix = [];
    for (const cliente of clientes) {
      const cleanPhone = cliente.telefone.replace(/\D/g, '');
      // Se tem 10 dígitos e começa com 1, é um número brasileiro incompleto
      if (cleanPhone.length === 10 && /^1\d+$/.test(cleanPhone)) {
        toFix.push({
          ...cliente,
          cleanPhone,
          fixedPhone: `55${cleanPhone}`
        });
      }
    }
    
    if (toFix.length === 0) {
      console.log('✅ Nenhum número incompleto encontrado');
      return;
    }
    
    console.log(`\n📋 Encontrados ${toFix.length} número(s) incompleto(s) para corrigir:`);
    toFix.forEach(c => {
      console.log(`   - ${c.nome}: ${c.cleanPhone} → ${c.fixedPhone}`);
    });
    
    // Atualizar todos os números
    for (const cliente of toFix) {
      const { error: updateError } = await supabase
        .from('clientes')
        .update({ telefone: cliente.fixedPhone })
        .eq('id', cliente.id);
      
      if (updateError) {
        console.error(`❌ Erro ao atualizar cliente ${cliente.nome}:`, updateError);
      } else {
        console.log(`✅ Número corrigido para ${cliente.nome}: ${cliente.cleanPhone} → ${cliente.fixedPhone}`);
      }
    }
    
    console.log('\n✅ Correção concluída!');
    
  } catch (error) {
    console.error('❌ Erro:', error);
  }
}

fixIncompletePhones();

