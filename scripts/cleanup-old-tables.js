/**
 * Script para executar limpeza de tabelas antigas
 * Nota: DDL (DROP TABLE, ALTER TABLE) não pode ser executado via API
 * Este script retorna o SQL para executar manualmente
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0d3JyY3F0dG52Y3ZsbnhzdnV0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Mjc3NjkzNCwiZXhwIjoyMDY4MzUyOTM0fQ._wvvyPCCwHrhrQaTBsfeOUBXbA9bAEEpln5l9yLTrg0';

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function cleanupOldTables() {
  console.log('🧹 Iniciando limpeza de tabelas antigas...\n');
  
  try {
    // Verificar se meta_whatsapp_numbers tem dados
    const { data: metaNumbers, error: metaError } = await supabase
      .from('meta_whatsapp_numbers')
      .select('id')
      .limit(1);

    if (metaError && metaError.code !== 'PGRST116') {
      // PGRST116 = table not found
      if (metaError.code === 'PGRST116') {
        console.log('✅ Tabela meta_whatsapp_numbers já foi removida.');
      } else {
        throw metaError;
      }
    } else if (metaNumbers && metaNumbers.length > 0) {
      console.log('⚠️  ATENÇÃO: A tabela meta_whatsapp_numbers ainda contém dados!');
      console.log('   Verifique se todos os dados foram migrados antes de remover.\n');
    } else {
      console.log('✅ Tabela meta_whatsapp_numbers está vazia ou não existe.\n');
    }

    // Ler o SQL de limpeza
    const cleanupSQL = readFileSync(
      join(__dirname, '../supabase/migrations/20251215053740_cleanup_old_whatsapp_tables.sql'),
      'utf-8'
    );

    console.log('📋 SQL para executar no Supabase Dashboard:\n');
    console.log('─'.repeat(80));
    console.log(cleanupSQL);
    console.log('─'.repeat(80));
    console.log('\n💡 Execute este SQL no Supabase Dashboard:');
    console.log('   https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new\n');
    
    // Tentar executar via RPC se existir uma função para isso
    // Mas como não temos, vamos apenas mostrar o SQL
    
    return { success: true, sql: cleanupSQL };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

cleanupOldTables().then(result => {
  if (result.success) {
    console.log('✅ Script preparado! Execute o SQL acima no Supabase Dashboard.');
  }
}).catch(console.error);

