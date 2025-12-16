/**
 * Script para criar a função e executar a limpeza via Management API
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_ACCESS_TOKEN = 'sbp_dd07e54a7eeb269cdce9143e952f40ac6ebcce0d';
const PROJECT_REF = 'ptwrrcqttnvcvlnxsvut';

async function createAndRunCleanup() {
  console.log('🧹 Criando função e executando limpeza...\n');
  
  try {
    // Ler a migração completa
    const migrationSQL = readFileSync(
      join(__dirname, '../supabase/migrations/20251215053750_execute_cleanup.sql'),
      'utf-8'
    );

    console.log('📋 Tentando executar via Management API...\n');
    
    // Tentar usar Management API para executar SQL
    // Nota: Management API não suporta execução direta de SQL
    // Vamos tentar criar uma migração via API
    
    const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/migrations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'execute_cleanup_old_tables',
        sql: migrationSQL
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log('⚠️  Management API não suporta execução direta de SQL.');
      console.log('\n📋 Execute este SQL no Supabase Dashboard:\n');
      console.log('─'.repeat(80));
      console.log(migrationSQL);
      console.log('─'.repeat(80));
      console.log('\n💡 URL: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
      return { success: false, needsManualExecution: true };
    }

    const result = await response.json();
    console.log('✅ Migração criada e executada!');
    console.log('📊 Resultado:', JSON.stringify(result, null, 2));
    
    return { success: true, result };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    console.log('\n📋 Execute este SQL manualmente no Supabase Dashboard:\n');
    const migrationSQL = readFileSync(
      join(__dirname, '../supabase/migrations/20251215053750_execute_cleanup.sql'),
      'utf-8'
    );
    console.log(migrationSQL);
    return { success: false, error: error.message };
  }
}

createAndRunCleanup().then(result => {
  if (result.success) {
    console.log('\n✅ Limpeza concluída!');
  } else if (result.needsManualExecution) {
    console.log('\n✅ Execute o SQL acima no Supabase Dashboard.');
  }
}).catch(console.error);

