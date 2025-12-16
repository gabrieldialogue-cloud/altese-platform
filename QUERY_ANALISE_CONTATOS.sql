-- ============================================
-- ANÁLISE DOS CONTATOS DO VENDEDOR JUAN
-- Execute esta query no SQL Editor do Supabase Dashboard
-- ============================================

-- Buscar todos os atendimentos do número pessoal do Juan com análise detalhada
WITH vendedor_juan AS (
  SELECT id, nome 
  FROM usuarios 
  WHERE nome ILIKE '%juan%' 
    AND role = 'vendedor' 
  LIMIT 1
),
numero_pessoal AS (
  SELECT 
    wn.id,
    wn.evolution_instance_name,
    wn.evolution_phone_number,
    u.nome as vendedor_nome
  FROM whatsapp_numbers wn
  JOIN vendedor_juan u ON u.id = wn.vendedor_id
  WHERE wn.number_type = 'pessoal'
    AND wn.api_type = 'evolution'
  LIMIT 1
)
SELECT 
  -- Dados do atendimento
  a.id as atendimento_id,
  a.created_at as atendimento_criado_em,
  
  -- Dados do cliente
  c.id as cliente_id,
  c.nome as cliente_nome,
  c.telefone as cliente_telefone,
  c.push_name,
  c.created_at as cliente_criado_em,
  
  -- Dados da instância
  np.evolution_instance_name,
  np.evolution_phone_number as numero_instancia,
  REPLACE(np.evolution_phone_number, ' ', '') as numero_instancia_limpo,
  
  -- Análise
  LENGTH(REPLACE(c.telefone, ' ', '')) as telefone_tamanho,
  CASE 
    WHEN REPLACE(c.telefone, ' ', '') = REPLACE(np.evolution_phone_number, ' ', '') 
      THEN '❌ É o número da instância (PROBLEMA!)'
    WHEN LENGTH(REPLACE(c.telefone, ' ', '')) < 10 OR LENGTH(REPLACE(c.telefone, ' ', '')) > 15
      THEN '⚠️ Formato inválido'
    WHEN REPLACE(c.telefone, ' ', '') !~ '^[0-9]+$'
      THEN '⚠️ Contém caracteres não numéricos'
    ELSE '✅ Número válido'
  END as status_telefone,
  
  -- Comparação direta
  CASE 
    WHEN REPLACE(c.telefone, ' ', '') = REPLACE(np.evolution_phone_number, ' ', '') 
      THEN true 
    ELSE false 
  END as eh_numero_instancia,
  
  -- Primeira mensagem (se houver)
  (SELECT conteudo 
   FROM mensagens 
   WHERE atendimento_id = a.id 
   ORDER BY created_at ASC 
   LIMIT 1) as primeira_mensagem

FROM atendimentos a
JOIN clientes c ON c.id = a.cliente_id
CROSS JOIN numero_pessoal np
WHERE a.evolution_instance_name = np.evolution_instance_name
  AND a.source = 'evolution'
  AND a.number_type = 'pessoal'
  AND a.vendedor_fixo_id = (SELECT id FROM vendedor_juan LIMIT 1)
ORDER BY a.created_at DESC;

