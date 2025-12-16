/**
 * Script para executar limpeza via CLI
 * Primeiro cria a função, depois executa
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

async function executeCleanup() {
  console.log('🧹 Executando limpeza de tabelas antigas via CLI...\n');
  
  try {
    // Ler a migração que cria a função
    const migrationSQL = readFileSync(
      join(__dirname, '../supabase/migrations/20251215053750_execute_cleanup.sql'),
      'utf-8'
    );

    // Extrair apenas a parte de criação da função (antes do SELECT)
    const functionSQL = migrationSQL.split('-- Execute the cleanup')[0].trim();
    
    console.log('📝 Criando função PostgreSQL...');
    console.log('⚠️  DDL não pode ser executado via API REST.');
    console.log('   Vou tentar executar a função se ela já existir...\n');
    
    // Tentar executar a função se ela já existir
    const { data, error } = await supabase.rpc('execute_cleanup_old_tables');
    
    if (error) {
      if (error.code === '42883' || error.message.includes('does not exist')) {
        console.log('❌ Função não existe ainda.');
        console.log('\n📋 Execute primeiro esta migração no Supabase Dashboard:');
        console.log('   https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new\n');
        console.log('─'.repeat(80));
        console.log(migrationSQL);
        console.log('─'.repeat(80));
        return { success: false, needsMigration: true, sql: migrationSQL };
      } else {
        throw error;
      }
    }
    
    console.log('✅ Limpeza executada com sucesso!');
    console.log('📊 Resultado:', JSON.stringify(data, null, 2));
    
    return { success: true, data };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

executeCleanup().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsMigration) {
    console.log('\n💡 Após executar a migração acima, execute novamente este script.');
  }
}).catch(console.error);

