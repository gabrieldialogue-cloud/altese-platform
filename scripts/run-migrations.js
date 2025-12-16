/**
 * Script para executar migrações do Supabase
 * 
 * Uso:
 *   node scripts/run-migrations.js
 * 
 * Requer variável de ambiente SUPABASE_SERVICE_ROLE_KEY
 * ou você pode passar como argumento: node scripts/run-migrations.js <service_role_key>
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_URL = 'https://ptwrrcqttnvcvlnxsvut.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.argv[2] || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Erro: SUPABASE_SERVICE_ROLE_KEY não encontrada!');
  console.error('   Forneça como argumento: node scripts/run-migrations.js <service_role_key>');
  console.error('   Ou defina a variável de ambiente: SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function runMigration(filePath) {
  console.log(`\n📄 Executando: ${filePath}`);
  
  try {
    const sql = readFileSync(filePath, 'utf-8');
    
    // Remove comentários de limpeza que estão comentados
    const cleanSql = sql.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    
    // Executa o SQL usando RPC ou query direta
    // Nota: Supabase JS client não suporta execução direta de SQL arbitrário
    // Vamos usar a API REST diretamente
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
      },
      body: JSON.stringify({ sql: cleanSql })
    });

    if (!response.ok) {
      // Se RPC não existir, tenta executar via query direta
      // Mas isso requer uma função específica no Supabase
      throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    }

    console.log(`✅ Migração executada com sucesso!`);
    return true;
  } catch (error) {
    console.error(`❌ Erro ao executar migração:`, error.message);
    return false;
  }
}

async function main() {
  console.log('🚀 Iniciando execução de migrações...\n');
  
  const migrations = [
    join(__dirname, '../supabase/migrations/20251215053730_migrate_old_whatsapp_data.sql')
  ];

  for (const migration of migrations) {
    const success = await runMigration(migration);
    if (!success) {
      console.error('\n❌ Falha na execução das migrações!');
      process.exit(1);
    }
  }

  console.log('\n✅ Todas as migrações foram executadas com sucesso!');
  console.log('\n💡 Próximos passos:');
  console.log('   1. Verifique os dados no Supabase Dashboard');
  console.log('   2. Execute as queries de verificação do script RUN_MIGRATIONS.sql');
  console.log('   3. Se tudo estiver correto, execute a limpeza (Parte 2)');
}

main().catch(console.error);

