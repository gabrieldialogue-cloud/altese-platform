-- Script para analisar os contatos "Juan" e "Marcos Alves" do vendedor Juan
-- Execute esta query no SQL Editor do Supabase Dashboard

-- 1. Buscar o vendedor Juan
SELECT 
  id,
  nome,
  email,
  role,
  created_at
FROM usuarios
WHERE LOWER(nome) LIKE '%juan%'
  AND role = 'vendedor'
LIMIT 1;

-- 2. Buscar o número pessoal do Juan
SELECT 
  wn.id,
  wn.name,
  wn.number_type,
  wn.api_type,
  wn.evolution_instance_name,
  wn.evolution_phone_number,
  wn.vendedor_id,
  u.nome as vendedor_nome
FROM whatsapp_numbers wn
JOIN usuarios u ON u.id = wn.vendedor_id
WHERE u.nome ILIKE '%juan%'
  AND wn.number_type = 'pessoal'
  AND wn.api_type = 'evolution'
LIMIT 1;

-- 3. Buscar atendimentos do número pessoal do Juan com detalhes dos clientes
SELECT 
  a.id as atendimento_id,
  a.cliente_id,
  a.vendedor_fixo_id,
  a.number_type,
  a.whatsapp_number_id,
  a.evolution_instance_name,
  a.source,
  a.status,
  a.created_at as atendimento_created_at,
  c.id as cliente_id,
  c.nome as cliente_nome,
  c.telefone as cliente_telefone,
  c.push_name,
  c.created_at as cliente_created_at,
  wn.evolution_phone_number as instance_phone_number,
  CASE 
    WHEN c.telefone = REPLACE(wn.evolution_phone_number, ' ', '') THEN '⚠️ É o número da instância (PROBLEMA!)'
    WHEN LENGTH(c.telefone) < 10 OR LENGTH(c.telefone) > 15 THEN '⚠️ Formato inválido'
    WHEN c.telefone !~ '^[0-9]+$' THEN '⚠️ Contém caracteres não numéricos'
    ELSE '✅ Número válido'
  END as telefone_status
FROM atendimentos a
JOIN clientes c ON c.id = a.cliente_id
LEFT JOIN whatsapp_numbers wn ON wn.id = a.whatsapp_number_id
WHERE a.evolution_instance_name = (SELECT evolution_instance_name FROM whatsapp_numbers WHERE vendedor_id = (SELECT id FROM usuarios WHERE nome ILIKE '%juan%' AND role = 'vendedor' LIMIT 1) AND number_type = 'pessoal' LIMIT 1)
  AND a.source = 'evolution'
  AND a.number_type = 'pessoal'
  AND a.vendedor_fixo_id = (SELECT id FROM usuarios WHERE nome ILIKE '%juan%' AND role = 'vendedor' LIMIT 1)
ORDER BY a.created_at DESC;

-- 4. Comparação específica entre "Juan" e "Marcos Alves"
SELECT 
  c.nome,
  c.telefone,
  c.created_at,
  a.id as atendimento_id,
  a.created_at as atendimento_created_at,
  wn.evolution_phone_number as instance_number,
  CASE 
    WHEN c.telefone = REPLACE(wn.evolution_phone_number, ' ', '') THEN '❌ É o número da instância'
    ELSE '✅ Número do cliente'
  END as comparacao,
  -- Verificar se o telefone tem formato válido
  LENGTH(c.telefone) as telefone_length,
  c.telefone ~ '^[0-9]+$' as is_numeric_only
FROM clientes c
JOIN atendimentos a ON a.cliente_id = c.id
LEFT JOIN whatsapp_numbers wn ON wn.id = a.whatsapp_number_id
WHERE c.nome IN ('Juan', 'Marcos Alves')
  AND a.evolution_instance_name = (SELECT evolution_instance_name FROM whatsapp_numbers WHERE vendedor_id = (SELECT id FROM usuarios WHERE nome ILIKE '%juan%' AND role = 'vendedor' LIMIT 1) AND number_type = 'pessoal' LIMIT 1)
  AND a.source = 'evolution'
ORDER BY c.nome, a.created_at DESC;

