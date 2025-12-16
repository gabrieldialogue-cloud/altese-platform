/**
 * Script para executar a limpeza via SQL direto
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
  console.log('🧹 Executando limpeza de tabelas antigas...\n');
  
  try {
    // Ler o SQL de limpeza
    const cleanupSQL = readFileSync(
      join(__dirname, '../supabase/migrations/20251215053740_cleanup_old_whatsapp_tables.sql'),
      'utf-8'
    );

    // Executar via RPC se a função existir, senão mostrar SQL
    console.log('⚠️  DDL (DROP TABLE, ALTER TABLE) não pode ser executado via API REST.');
    console.log('📋 Execute este SQL no Supabase Dashboard:\n');
    console.log('─'.repeat(80));
    console.log(cleanupSQL.trim());
    console.log('─'.repeat(80));
    console.log('\n💡 URL: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
    console.log('\n✅ Ou execute a migração: supabase/migrations/20251215053750_execute_cleanup.sql');
    
    return { success: true, sql: cleanupSQL };
  } catch (error) {
    console.error('❌ Erro:', error.message);
    return { success: false, error: error.message };
  }
}

executeCleanup().then(result => {
  if (result.success) {
    console.log('\n✅ SQL preparado! Execute no Supabase Dashboard.');
  }
}).catch(console.error);

