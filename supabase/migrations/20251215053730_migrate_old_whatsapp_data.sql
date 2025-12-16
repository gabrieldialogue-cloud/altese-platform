-- Migration: Migrate data from old WhatsApp tables to new unified structure
-- This migration moves data from:
-- 1. meta_whatsapp_numbers -> whatsapp_numbers (as principal/meta numbers)
-- 2. config_vendedores (with evolution_instance_name) -> whatsapp_numbers (as pessoal/evolution numbers)
-- 3. Updates atendimentos with correct whatsapp_number_id and number_type

-- Step 1: Migrate Meta WhatsApp numbers to whatsapp_numbers (principal/meta)
INSERT INTO public.whatsapp_numbers (
  number_type,
  api_type,
  is_active,
  name,
  phone_display,
  phone_number_id,
  access_token,
  business_account_id,
  webhook_verify_token,
  verified_name,
  created_at,
  updated_at
)
SELECT 
  'principal'::whatsapp_number_type as number_type,
  'meta'::whatsapp_api_type as api_type,
  is_active,
  name,
  phone_display,
  phone_number_id,
  access_token,
  business_account_id,
  webhook_verify_token,
  verified_name,
  created_at,
  updated_at
FROM public.meta_whatsapp_numbers
WHERE NOT EXISTS (
  -- Avoid duplicates: check if a number with same phone_number_id already exists
  SELECT 1 FROM public.whatsapp_numbers wn
  WHERE wn.phone_number_id = meta_whatsapp_numbers.phone_number_id
    AND wn.api_type = 'meta'
);

-- Step 2: Migrate Evolution personal numbers from config_vendedores to whatsapp_numbers (pessoal/evolution)
INSERT INTO public.whatsapp_numbers (
  number_type,
  api_type,
  is_active,
  name,
  phone_display,
  evolution_instance_name,
  evolution_phone_number,
  evolution_status,
  vendedor_id,
  created_at,
  updated_at
)
SELECT 
  'pessoal'::whatsapp_number_type as number_type,
  'evolution'::whatsapp_api_type as api_type,
  true as is_active, -- Default to active
  COALESCE(
    u.nome || ' - WhatsApp Pessoal',
    'Número Pessoal - ' || cv.evolution_instance_name
  ) as name,
  cv.evolution_phone_number as phone_display,
  cv.evolution_instance_name,
  cv.evolution_phone_number,
  COALESCE(cv.evolution_status, 'disconnected') as evolution_status,
  cv.usuario_id as vendedor_id,
  COALESCE(cv.created_at, now()) as created_at,
  COALESCE(cv.updated_at, now()) as updated_at
FROM public.config_vendedores cv
INNER JOIN public.usuarios u ON u.id = cv.usuario_id
WHERE cv.evolution_instance_name IS NOT NULL
  AND cv.evolution_instance_name != ''
  AND NOT EXISTS (
    -- Avoid duplicates: check if a number with same evolution_instance_name and vendedor_id already exists
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.evolution_instance_name = cv.evolution_instance_name
      AND wn.vendedor_id = cv.usuario_id
      AND wn.api_type = 'evolution'
  );

-- Step 3: Update atendimentos with whatsapp_number_id and number_type
-- For Meta atendimentos (source = 'meta')
-- Try to match by finding the first active principal Meta number
-- (Since atendimentos don't store phone_number_id directly, we use the first available)
UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'meta'
      AND wn.number_type = 'principal'
      AND wn.is_active = true
    ORDER BY wn.created_at ASC
    LIMIT 1
  ),
  number_type = 'principal'::whatsapp_number_type
WHERE a.source = 'meta'
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'meta'
      AND wn.number_type = 'principal'
      AND wn.is_active = true
  );

-- For Evolution atendimentos (source = 'evolution' and has evolution_instance_name)
-- Match by evolution_instance_name and vendedor_fixo_id
UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND (
        -- Match by vendedor if available
        (a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id)
        OR
        -- Or match by instance name only if no vendedor (shouldn't happen for pessoal, but handle it)
        (a.vendedor_fixo_id IS NULL AND wn.number_type = 'principal')
      )
    ORDER BY 
      -- Prefer matching vendedor
      CASE WHEN a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id THEN 1 ELSE 2 END,
      wn.created_at ASC
    LIMIT 1
  ),
  number_type = (
    SELECT wn.number_type
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND (
        (a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id)
        OR
        (a.vendedor_fixo_id IS NULL AND wn.number_type = 'principal')
      )
    ORDER BY 
      CASE WHEN a.vendedor_fixo_id IS NOT NULL AND wn.vendedor_id = a.vendedor_fixo_id THEN 1 ELSE 2 END,
      wn.created_at ASC
    LIMIT 1
  )
WHERE a.source = 'evolution'
  AND a.evolution_instance_name IS NOT NULL
  AND a.evolution_instance_name != ''
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
  );

-- Step 4: For Evolution atendimentos without vendedor_fixo_id but with evolution_instance_name
-- Try to find a personal number for that instance (might be a case where vendedor wasn't set)
UPDATE public.atendimentos a
SET 
  whatsapp_number_id = (
    SELECT wn.id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
    ORDER BY wn.created_at ASC
    LIMIT 1
  ),
  number_type = 'pessoal'::whatsapp_number_type,
  vendedor_fixo_id = (
    SELECT wn.vendedor_id 
    FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
    ORDER BY wn.created_at ASC
    LIMIT 1
  )
WHERE a.source = 'evolution'
  AND a.evolution_instance_name IS NOT NULL
  AND a.evolution_instance_name != ''
  AND a.vendedor_fixo_id IS NULL
  AND a.whatsapp_number_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.whatsapp_numbers wn
    WHERE wn.api_type = 'evolution'
      AND wn.evolution_instance_name = a.evolution_instance_name
      AND wn.number_type = 'pessoal'
  );

-- Step 5: Set default number_type for any remaining atendimentos that don't have it set
-- Default to 'principal' if source is 'meta' or if we can't determine
UPDATE public.atendimentos
SET number_type = 'principal'::whatsapp_number_type
WHERE number_type IS NULL;

-- Add comments for documentation
COMMENT ON TABLE public.whatsapp_numbers IS 'Unified table for all WhatsApp numbers (Meta and Evolution, principal and personal)';
COMMENT ON COLUMN public.whatsapp_numbers.number_type IS 'Type of number: principal (company) or pessoal (salesperson personal)';
COMMENT ON COLUMN public.whatsapp_numbers.api_type IS 'API type: meta (Meta Cloud API) or evolution (Evolution API)';

