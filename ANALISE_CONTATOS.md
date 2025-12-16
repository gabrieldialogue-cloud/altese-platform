# Análise dos Contatos do Vendedor Juan

## Como Analisar os Contatos

Execute as queries SQL abaixo no **SQL Editor** do Supabase Dashboard para comparar os contatos "Juan" e "Marcos Alves".

### Query 1: Ver todos os atendimentos do número pessoal do Juan

```sql
SELECT 
  a.id as atendimento_id,
  c.nome as cliente_nome,
  c.telefone as cliente_telefone,
  c.created_at as cliente_created_at,
  a.created_at as atendimento_created_at,
  wn.evolution_phone_number as instance_phone_number,
  CASE 
    WHEN c.telefone = REPLACE(wn.evolution_phone_number, ' ', '') THEN '⚠️ É o número da instância (PROBLEMA!)'
    WHEN LENGTH(c.telefone) < 10 OR LENGTH(c.telefone) > 15 THEN '⚠️ Formato inválido'
    ELSE '✅ Número válido'
  END as telefone_status
FROM atendimentos a
JOIN clientes c ON c.id = a.cliente_id
LEFT JOIN whatsapp_numbers wn ON wn.id = a.whatsapp_number_id
WHERE a.evolution_instance_name = (SELECT evolution_instance_name FROM whatsapp_numbers WHERE vendedor_id = (SELECT id FROM usuarios WHERE nome ILIKE '%juan%' AND role = 'vendedor' LIMIT 1) AND number_type = 'pessoal' LIMIT 1)
  AND a.source = 'evolution'
  AND a.number_type = 'pessoal'
ORDER BY a.created_at DESC;
```

### Query 2: Comparação específica entre "Juan" e "Marcos Alves"

```sql
SELECT 
  c.nome,
  c.telefone,
  c.created_at,
  a.id as atendimento_id,
  wn.evolution_phone_number as instance_number,
  CASE 
    WHEN c.telefone = REPLACE(wn.evolution_phone_number, ' ', '') THEN '❌ É o número da instância'
    ELSE '✅ Número do cliente'
  END as comparacao,
  LENGTH(c.telefone) as telefone_length
FROM clientes c
JOIN atendimentos a ON a.cliente_id = c.id
LEFT JOIN whatsapp_numbers wn ON wn.id = a.whatsapp_number_id
WHERE c.nome IN ('Juan', 'Marcos Alves')
  AND a.evolution_instance_name = (SELECT evolution_instance_name FROM whatsapp_numbers WHERE vendedor_id = (SELECT id FROM usuarios WHERE nome ILIKE '%juan%' AND role = 'vendedor' LIMIT 1) AND number_type = 'pessoal' LIMIT 1)
  AND a.source = 'evolution'
ORDER BY c.nome, a.created_at DESC;
```

## O que verificar:

1. **Telefone do cliente vs Número da instância**: Se o telefone do cliente for igual ao número da instância, isso indica que o número foi extraído incorretamente.

2. **Formato do telefone**: Verifique se o telefone tem entre 10-15 dígitos e contém apenas números.

3. **Data de criação**: Compare quando cada contato foi criado para ver se há diferença no momento da criação.

4. **Logs do webhook**: Verifique os logs da edge function `whatsapp-webhook` no momento da criação de cada contato para ver o payload recebido.

## Próximos passos:

Após executar as queries, compartilhe os resultados para que possamos identificar:
- Qual foi o `remoteJid` recebido para cada contato
- Se o número foi extraído corretamente
- Por que um funcionou e o outro não

