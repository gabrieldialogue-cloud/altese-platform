/**
 * Executa migrações via Supabase Management API
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'sbp_2b33609317868d4faf6d4ed809b819ef9c42f4e5';
const PROJECT_REF = 'ptwrrcqttnvcvlnxsvut';
const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;

async function executeMigration() {
  console.log('🚀 Iniciando execução de migrações via Management API...\n');
  
  const migrationFile = join(__dirname, '../supabase/migrations/20251215053730_migrate_old_whatsapp_data.sql');
  
  try {
    const sql = readFileSync(migrationFile, 'utf-8');
    
    console.log('📄 Lendo arquivo de migração...');
    console.log(`📝 Tamanho do SQL: ${sql.length} caracteres\n`);
    
    // Usar a API de migrações do Supabase
    const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/migrations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'migrate_old_whatsapp_data',
        sql: sql
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    console.log('✅ Migração criada com sucesso!');
    console.log('📊 Resultado:', result);
    
    return true;
  } catch (error) {
    console.error('❌ Erro ao executar migração:', error.message);
    
    // Se a API de migrações não funcionar, vamos tentar executar via SQL direto
    console.log('\n⚠️  Tentando abordagem alternativa...');
    console.log('💡 O SQL precisa ser executado manualmente no Supabase Dashboard.');
    console.log('   Acesse: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new');
    
    return false;
  }
}

executeMigration().catch(console.error);

