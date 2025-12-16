-- Script para corrigir o número de telefone do contato "Marcos Alves"
-- Este script identifica contatos com números suspeitos e permite correção manual

-- Primeiro, vamos ver quais contatos têm números suspeitos (começam com 262 e têm mais de 13 dígitos)
SELECT 
  c.id as cliente_id,
  c.nome,
  c.telefone,
  c.created_at,
  a.id as atendimento_id,
  a.evolution_instance_name,
  a.created_at as atendimento_created_at
FROM clientes c
JOIN atendimentos a ON a.cliente_id = c.id
WHERE REPLACE(c.telefone, ' ', '') ~ '^262'
  AND LENGTH(REPLACE(c.telefone, ' ', '')) > 13
  AND a.source = 'evolution'
ORDER BY c.created_at DESC;

-- NOTA: Para corrigir manualmente, você precisaria:
-- 1. Verificar os logs do webhook para encontrar o remoteJid correto
-- 2. Atualizar o telefone manualmente ou deletar e recriar o contato

