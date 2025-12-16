// Script para corrigir o número de telefone do contato "Marcos Alves"
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixMarcosPhone() {
  try {
    console.log('🔧 Corrigindo número de telefone do Marcos Alves...\n');
    
    // Buscar contatos com o número incorreto
    const { data: clientes, error: clientesError } = await supabase
      .from('clientes')
      .select('id, nome, telefone')
      .eq('telefone', '262096134635674');
    
    if (clientesError) {
      console.error('❌ Erro ao buscar clientes:', clientesError);
      return;
    }
    
    if (!clientes || clientes.length === 0) {
      console.log('✅ Nenhum cliente com número incorreto encontrado');
      return;
    }
    
    console.log(`📋 Encontrados ${clientes.length} cliente(s) com número incorreto:`);
    clientes.forEach(c => {
      console.log(`   - ${c.nome}: ${c.telefone}`);
    });
    
    // Atualizar todos os contatos encontrados
    for (const cliente of clientes) {
      const { error: updateError } = await supabase
        .from('clientes')
        .update({ telefone: '5521996330409' })
        .eq('id', cliente.id);
      
      if (updateError) {
        console.error(`❌ Erro ao atualizar cliente ${cliente.nome}:`, updateError);
      } else {
        console.log(`✅ Número corrigido para ${cliente.nome}: 262096134635674 → 5521996330409`);
      }
    }
    
    console.log('\n✅ Correção concluída!');
    
  } catch (error) {
    console.error('❌ Erro:', error);
  }
}

fixMarcosPhone();

