# 📋 Instruções para Executar a Migração

## ⚠️ IMPORTANTE: Faça backup do banco de dados antes de executar!

## 🚀 Passo a Passo

### 1. Acesse o Supabase Dashboard
- URL: https://supabase.com/dashboard/project/ptwrrcqttnvcvlnxsvut/sql/new
- Ou navegue: Dashboard → SQL Editor → New Query

### 2. Execute a Migração de Dados
Copie e cole o conteúdo do arquivo `supabase/migrations/RUN_MIGRATIONS.sql` no editor SQL e execute.

**OU** execute apenas a Parte 1 (migração de dados) do arquivo `supabase/migrations/20251215053730_migrate_old_whatsapp_data.sql`

### 3. Verifique os Resultados
Execute estas queries para verificar se a migração foi bem-sucedida:

```sql
-- Verificar números migrados
SELECT 
  number_type,
  api_type,
  COUNT(*) as total
FROM public.whatsapp_numbers
GROUP BY number_type, api_type;

-- Verificar atendimentos atualizados
SELECT 
  source,
  number_type,
  COUNT(*) as total,
  COUNT(whatsapp_number_id) as com_whatsapp_number_id
FROM public.atendimentos
GROUP BY source, number_type;

-- Verificar se há números Meta migrados
SELECT COUNT(*) as total_meta_numbers
FROM public.whatsapp_numbers
WHERE api_type = 'meta' AND number_type = 'principal';

-- Verificar se há números Evolution pessoais migrados
SELECT COUNT(*) as total_evolution_pessoal
FROM public.whatsapp_numbers
WHERE api_type = 'evolution' AND number_type = 'pessoal';
```

### 4. (Opcional) Limpeza das Tabelas Antigas
**APENAS execute após validar que tudo está funcionando!**

Execute o conteúdo do arquivo `supabase/migrations/20251215053740_cleanup_old_whatsapp_tables.sql`

Ou descomente a Parte 2 no arquivo `RUN_MIGRATIONS.sql`

## 📝 O que a migração faz:

1. ✅ Migra números Meta de `meta_whatsapp_numbers` → `whatsapp_numbers` (principal/meta)
2. ✅ Migra números Evolution pessoais de `config_vendedores` → `whatsapp_numbers` (pessoal/evolution)
3. ✅ Atualiza `atendimentos` com `whatsapp_number_id` e `number_type` corretos
4. ✅ Define valores padrão para atendimentos sem `number_type`

## 🔍 Troubleshooting

Se encontrar erros:
- Verifique se a tabela `whatsapp_numbers` existe
- Verifique se os enums `whatsapp_number_type` e `whatsapp_api_type` existem
- Verifique se há dados nas tabelas antigas (`meta_whatsapp_numbers`, `config_vendedores`)

