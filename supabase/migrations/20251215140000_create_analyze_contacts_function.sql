-- Função para analisar contatos do vendedor Juan
CREATE OR REPLACE FUNCTION public.analyze_juan_contacts()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  vendedor_juan_id UUID;
  numero_instancia TEXT;
  numero_instancia_clean TEXT;
  resultado JSON;
BEGIN
  -- Buscar vendedor Juan
  SELECT id INTO vendedor_juan_id
  FROM usuarios
  WHERE nome ILIKE '%juan%'
    AND role = 'vendedor'
  LIMIT 1;

  IF vendedor_juan_id IS NULL THEN
    RETURN json_build_object('error', 'Vendedor Juan não encontrado');
  END IF;

  -- Buscar número da instância
  SELECT evolution_instance_name, REPLACE(evolution_phone_number, ' ', '')
  INTO numero_instancia, numero_instancia_clean
  FROM whatsapp_numbers
  WHERE vendedor_id = vendedor_juan_id
    AND number_type = 'pessoal'
    AND api_type = 'evolution'
  LIMIT 1;

  -- Buscar atendimentos e construir resultado
  SELECT json_build_object(
    'vendedor', (SELECT row_to_json(u) FROM usuarios u WHERE u.id = vendedor_juan_id),
    'numero_instancia', numero_instancia,
    'numero_instancia_clean', numero_instancia_clean,
    'atendimentos', COALESCE(
      json_agg(
        json_build_object(
          'atendimento_id', a.id,
          'cliente_id', c.id,
          'cliente_nome', c.nome,
          'cliente_telefone', c.telefone,
          'cliente_telefone_clean', REPLACE(c.telefone, ' ', ''),
          'push_name', c.push_name,
          'cliente_created_at', c.created_at,
          'atendimento_created_at', a.created_at,
          'vendedor_fixo_id', a.vendedor_fixo_id,
          'number_type', a.number_type,
          'eh_numero_instancia', REPLACE(c.telefone, ' ', '') = numero_instancia_clean,
          'status', CASE 
            WHEN REPLACE(c.telefone, ' ', '') = numero_instancia_clean THEN '❌ É o número da instância (PROBLEMA!)'
            WHEN LENGTH(REPLACE(c.telefone, ' ', '')) < 10 OR LENGTH(REPLACE(c.telefone, ' ', '')) > 15 THEN '⚠️ Formato inválido'
            ELSE '✅ Número válido'
          END
        ) ORDER BY a.created_at DESC
      ),
      '[]'::json
    )
  )
  INTO resultado
  FROM atendimentos a
  JOIN clientes c ON c.id = a.cliente_id
  WHERE a.evolution_instance_name = numero_instancia
    AND a.source = 'evolution'
    AND a.number_type = 'pessoal';

  RETURN resultado;
END;
$$;

-- Permitir execução para usuários autenticados
GRANT EXECUTE ON FUNCTION public.analyze_juan_contacts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.analyze_juan_contacts() TO anon;

