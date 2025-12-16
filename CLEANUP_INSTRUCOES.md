# 🧹 Instruções para Executar a Limpeza de Tabelas Antigas

## ⚠️ IMPORTANTE: Execute apenas após validar que a migração foi bem-sucedida!

## 🚀 Executar Limpeza

### Opção 1: Via Migração (Recomendado)

Execute a migração `supabase/migrations/20251215053750_execute_cleanup.sql` no Supabase Dashboard:

1. Acesse: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new
2. Abra o arquivo: `supabase/migrations/20251215053750_execute_cleanup.sql`
3. Copie e cole o conteúdo completo
4. Execute (Ctrl+Enter ou botão Run)

Esta migração:
- Cria uma função PostgreSQL que executa a limpeza
- Executa a função automaticamente
- Remove a função após a execução

### Opção 2: SQL Direto

Execute este SQL no Supabase Dashboard:

```sql
BEGIN;

-- Drop the old meta_whatsapp_numbers table
DROP TABLE IF EXISTS public.meta_whatsapp_numbers CASCADE;

-- Remove Evolution API columns from config_vendedores
ALTER TABLE public.config_vendedores
  DROP COLUMN IF EXISTS evolution_instance_name,
  DROP COLUMN IF EXISTS evolution_phone_number,
  DROP COLUMN IF EXISTS evolution_status;

-- Update comment
COMMENT ON TABLE public.config_vendedores IS 'Configuration for vendedores. Evolution API fields have been moved to whatsapp_numbers table.';

COMMIT;
```

## ✅ Verificação

Após executar, verifique:

```sql
-- Verificar se a tabela foi removida (deve retornar erro "does not exist")
SELECT * FROM public.meta_whatsapp_numbers LIMIT 1;

-- Verificar se as colunas foram removidas
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'config_vendedores' 
  AND column_name IN ('evolution_instance_name', 'evolution_phone_number', 'evolution_status');
-- Deve retornar 0 linhas
```

## 📝 O que será removido:

1. ✅ Tabela `meta_whatsapp_numbers` (dados já migrados para `whatsapp_numbers`)
2. ✅ Colunas de `config_vendedores`:
   - `evolution_instance_name`
   - `evolution_phone_number`
   - `evolution_status`

**Nota:** A tabela `config_vendedores` será mantida, apenas as colunas Evolution serão removidas.

