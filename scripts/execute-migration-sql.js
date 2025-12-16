/**
 * Script para executar SQL diretamente no Supabase
 * Usa a API REST do Supabase para executar SQL
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.argv[2] || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Erro: SUPABASE_SERVICE_ROLE_KEY não encontrada!');
  console.error('\n   Opções:');
  console.error('   1. Passar como argumento: node scripts/execute-migration-sql.js <service_role_key>');
  console.error('   2. Definir variável: $env:SUPABASE_SERVICE_ROLE_KEY="sua_key" (PowerShell)');
  console.error('   3. Ou executar manualmente no Supabase Dashboard SQL Editor');
  console.error('\n   Para obter a Service Role Key:');
  console.error('   - Acesse: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/settings/api');
  console.error('   - Copie a "service_role" key (secret)');
  process.exit(1);
}

async function executeSQL(sql) {
  // O Supabase não tem uma API REST direta para executar SQL arbitrário
  // Precisamos usar o PostgREST ou criar uma função edge
  // Vamos tentar usar o método de query direto via fetch
  
  // Nota: Esta abordagem requer que você tenha uma função edge function
  // ou use o psql diretamente. Vamos criar uma solução alternativa.
  
  console.log('⚠️  O Supabase não permite execução de SQL arbitrário via API REST.');
  console.log('📋 SQL para executar manualmente:\n');
  console.log('─'.repeat(80));
  console.log(sql);
  console.log('─'.repeat(80));
  console.log('\n💡 Execute este SQL no Supabase Dashboard:');
  console.log('   https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
}

async function main() {
  const migrationFile = join(__dirname, '../supabase/migrations/RUN_MIGRATIONS.sql');
  
  console.log('📖 Lendo arquivo de migração...\n');
  
  try {
    const sql = readFileSync(migrationFile, 'utf-8');
    
    // Remove a parte de limpeza que está comentada (Parte 2)
    const migrationSQL = sql.split('-- ============================================================================')[0].trim();
    
    await executeSQL(migrationSQL);
    
    console.log('\n✅ Script preparado! Execute o SQL acima no Supabase Dashboard.');
  } catch (error) {
    console.error('❌ Erro ao ler arquivo:', error.message);
    process.exit(1);
  }
}

main().catch(console.error);

