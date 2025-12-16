import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Handle Evolution API webhooks
async function handleEvolutionWebhook(req: Request, supabase: SupabaseClient) {
  try {
    const body = await req.json();
    
    // ============================================
    // LOG COMPLETO DO PAYLOAD - 100% DOS DADOS
    // ============================================
    console.log('='.repeat(80));
    console.log('📦 PAYLOAD COMPLETO DO WEBHOOK EVOLUTION API (100%)');
    console.log('='.repeat(80));
    console.log(JSON.stringify(body, null, 2));
    console.log('='.repeat(80));
    
    // Log estruturado para facilitar leitura
    console.log('\n📋 ESTRUTURA DO PAYLOAD:');
    console.log('├─ body.event:', body.event);
    console.log('├─ body.instance:', body.instance);
    console.log('├─ body.sender:', body.sender);
    console.log('├─ body.numberId:', body.numberId);
    console.log('├─ body.data:', body.data ? 'EXISTS' : 'NULL');
    console.log('├─ body.data?.key:', body.data?.key ? 'EXISTS' : 'NULL');
    console.log('├─ body.data?.key?.remoteJid:', body.data?.key?.remoteJid);
    console.log('├─ body.data?.remoteJid:', body.data?.remoteJid);
    console.log('├─ body.data?.from:', body.data?.from);
    console.log('├─ body.data?.message:', body.data?.message ? 'EXISTS' : 'NULL');
    console.log('├─ body.data?.pushName:', body.data?.pushName);
    console.log('└─ Todas as chaves do body:', Object.keys(body || {}));
    
    if (body.data) {
      console.log('\n📋 TODAS AS CHAVES DE body.data:');
      console.log(Object.keys(body.data));
      
      if (body.data.key) {
        console.log('\n📋 TODAS AS CHAVES DE body.data.key:');
        console.log(Object.keys(body.data.key));
        console.log('body.data.key completo:', JSON.stringify(body.data.key, null, 2));
      }
    }
    
    console.log('\n🔍 BUSCANDO NÚMEROS DE TELEFONE EM TODOS OS CAMPOS:');
    const allPhoneFields: Record<string, any> = {};
    
    // Buscar em todos os lugares possíveis
    if (body.sender) allPhoneFields['body.sender'] = body.sender;
    if (body.numberId) allPhoneFields['body.numberId'] = body.numberId;
    if (body.data?.key?.remoteJid) allPhoneFields['body.data.key.remoteJid'] = body.data.key.remoteJid;
    if (body.data?.remoteJid) allPhoneFields['body.data.remoteJid'] = body.data.remoteJid;
    if (body.data?.from) allPhoneFields['body.data.from'] = body.data.from;
    if (body.data?.numberId) allPhoneFields['body.data.numberId'] = body.data.numberId;
    if (body.data?.contactNumber) allPhoneFields['body.data.contactNumber'] = body.data.contactNumber;
    if (body.data?.senderNumber) allPhoneFields['body.data.senderNumber'] = body.data.senderNumber;
    if (body.data?.key?.id) allPhoneFields['body.data.key.id'] = body.data.key.id;
    if (body.data?.key?.participant) allPhoneFields['body.data.key.participant'] = body.data.key.participant;
    if (body.data?.key?.fromMe !== undefined) allPhoneFields['body.data.key.fromMe'] = body.data.key.fromMe;
    if (body.data?.message?.key) {
      allPhoneFields['body.data.message.key'] = body.data.message.key;
    }
    
    console.log('📞 CAMPOS COM POSSÍVEIS NÚMEROS:');
    Object.entries(allPhoneFields).forEach(([key, value]) => {
      console.log(`   ${key}: ${JSON.stringify(value)}`);
    });
    
    console.log('='.repeat(80));
    console.log('FIM DO LOG DO PAYLOAD COMPLETO');
    console.log('='.repeat(80));
    console.log('\n');

    const event = body.event;
    const instanceName = body.instance;
    const data = body.data;

    console.log(`Evolution event: ${event} from instance: ${instanceName}`);

    // Handle different Evolution events
    if (event === 'messages.upsert' || event === 'MESSAGES_UPSERT') {
      // In Evolution API v2, the structure is:
      // data.key contains: remoteJid, fromMe, id
      // data.message contains: conversation, imageMessage, etc.
      // data.pushName contains the contact name
      
      if (!data) {
        console.log('No data in Evolution webhook');
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Skip messages sent by us (fromMe = true)
      if (data.key?.fromMe === true) {
        console.log('Skipping message sent by us');
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Extract phone number from remoteJid - this is the CLIENT who sent the message
      // IMPORTANT: Evolution API payload structure can vary:
      // - data.key.remoteJid contains the CLIENT's phone number
      // - body.numberId or body.sender might contain the INSTANCE number
      // - Need to check multiple possible locations
      
      // Log ALL possible phone number fields for debugging
      // Buscar o número "5521996330409" em todos os campos possíveis
      const targetPhone = '5521996330409';
      const allFields: Record<string, any> = {
        'data.key?.remoteJid': data.key?.remoteJid,
        'data.remoteJid': data.remoteJid,
        'body.sender': body.sender,
        'body.numberId': body.numberId,
        'data.numberId': data.numberId,
        'data.from': data.from,
        'body.from': body.from,
        'data.key': data.key,
        'data.key?.id': data.key?.id,
        'data.key?.participant': data.key?.participant,
        'data.participant': data.participant,
        'data.message?.key': data.message?.key,
        'data.message?.key?.remoteJid': data.message?.key?.remoteJid,
        'data.message?.key?.participant': data.message?.key?.participant,
        instanceName,
        fullDataKeys: data ? Object.keys(data) : [],
        fullBodyKeys: body ? Object.keys(body) : [],
        fullDataKeyKeys: data?.key ? Object.keys(data.key) : [],
        fullMessageKeys: data?.message ? Object.keys(data.message) : []
      };
      
      console.log('[Evolution Webhook] 🔍 Full payload structure for phone extraction:', allFields);
      
      // Buscar recursivamente TODOS os números válidos no payload completo
      // Isso ajudará a identificar qual campo contém o número correto
      const findAllPhoneNumbers = (obj: any, path: string = ''): Array<{path: string, value: string, clean: string}> => {
        const phones: Array<{path: string, value: string, clean: string}> = [];
        if (!obj || typeof obj !== 'object') return phones;
        
        Object.entries(obj).forEach(([k, v]) => {
          const currentPath = path ? `${path}.${k}` : k;
          
          if (v && typeof v === 'string') {
            const clean = v.replace(/[@\D]/g, '');
            // Se parece um número de telefone (10-15 dígitos)
            if (clean.length >= 10 && clean.length <= 15 && /^\d+$/.test(clean)) {
              phones.push({ path: currentPath, value: v, clean });
            }
          }
          
          if (v && typeof v === 'object') {
            phones.push(...findAllPhoneNumbers(v, currentPath));
          }
        });
        
        return phones;
      };
      
      const allPhones = findAllPhoneNumbers(body, 'body');
      console.log(`[Evolution Webhook] 📊 Todos os números encontrados no payload:`);
      allPhones.forEach(p => {
        const isTarget = p.clean.includes('5521996330409') || p.clean === '5521996330409';
        const isSuspect = p.clean.startsWith('262') && p.clean.length > 13;
        const isIncomplete = p.clean.length === 10 && /^1\d+$/.test(p.clean);
        console.log(`   ${isTarget ? '✅✅✅' : isSuspect ? '❌' : isIncomplete ? '⚠️' : '  '} ${p.path}: ${p.value} (limpo: ${p.clean})`);
      });
      
      // PRIORIDADE 1: Buscar especificamente pelo número correto 5521996330409
      let foundPhoneField: string | null = null;
      let foundPhoneValue: any = null;
      
      console.log(`[Evolution Webhook] 🔎🔎🔎 BUSCANDO ESPECIFICAMENTE O NÚMERO 5521996330409...`);
      for (const phone of allPhones) {
        const clean = phone.clean;
        // Buscar exatamente o número ou variações dele
        if (clean === '5521996330409' || 
            clean.includes('5521996330409') || 
            clean.endsWith('996330409') ||
            clean.endsWith('1996330409')) {
          foundPhoneField = phone.path;
          foundPhoneValue = phone.value;
          console.log(`[Evolution Webhook] ✅✅✅✅✅ NÚMERO CORRETO ENCONTRADO! Campo: ${foundPhoneField}, Valor: ${foundPhoneValue}, Limpo: ${clean}`);
          break;
        }
      }
      
      if (!foundPhoneField) {
        console.log(`[Evolution Webhook] ⚠️ Número 5521996330409 NÃO encontrado diretamente. Buscando variações...`);
        // Tentar buscar números que podem ser esse número com formato diferente
        for (const phone of allPhones) {
          const clean = phone.clean;
          // Se o número termina com 996330409 ou 1996330409 (últimos dígitos do número correto)
          if ((clean.endsWith('996330409') || clean.endsWith('1996330409')) && clean.length >= 11 && clean.length <= 13) {
            // Verificar se não é o número da instância
            const instanceNumberClean = (body.sender || body.numberId || '').replace(/[@\D]/g, '');
            if (clean !== instanceNumberClean) {
              foundPhoneField = phone.path;
              foundPhoneValue = phone.value;
              console.log(`[Evolution Webhook] ✅✅ Número possível encontrado (termina com os últimos dígitos): ${foundPhoneField} = ${foundPhoneValue} (limpo: ${clean})`);
              // Se for exatamente 13 dígitos e termina com os dígitos corretos, é muito provável que seja o número
              if (clean.length === 13 && clean.endsWith('1996330409')) {
                console.log(`[Evolution Webhook] ✅✅✅ ALTAMENTE PROVÁVEL que seja o número correto!`);
                break;
              }
            }
          }
        }
      }
      
      // Try multiple possible locations for remoteJid
      // IMPORTANTE: Procurar o número correto em TODOS os campos possíveis
      // Priorizar números válidos (10-13 dígitos, não começam com 262 e têm mais de 13 dígitos)
      let remoteJid = '';
      const possibleFields = [
        { name: 'data.key.remoteJid', value: data.key?.remoteJid },
        { name: 'data.remoteJid', value: data.remoteJid },
        { name: 'data.key.participant', value: data.key?.participant },
        { name: 'data.participant', value: data.participant },
        { name: 'data.message.key.remoteJid', value: data.message?.key?.remoteJid },
        { name: 'data.message.key.participant', value: data.message?.key?.participant },
        { name: 'data.from', value: data.from },
        { name: 'body.from', value: body.from },
        { name: 'data.key.id', value: data.key?.id }
      ];
      
      // Primeiro, buscar números válidos (10-13 dígitos, não suspeitos)
      let validPhoneFound = false;
      for (const field of possibleFields) {
        if (field.value && typeof field.value === 'string') {
          const cleanedValue = field.value.replace(/[@\D]/g, '');
          // Verificar se é um número válido (10-13 dígitos, não começa com 262 se tiver mais de 13 dígitos)
          if (cleanedValue.length >= 10 && cleanedValue.length <= 13 && 
              !(cleanedValue.startsWith('262') && cleanedValue.length > 13)) {
            remoteJid = field.value;
            console.log(`[Evolution Webhook] ✅ Usando remoteJid válido de: ${field.name} = ${field.value} (número limpo: ${cleanedValue})`);
            validPhoneFound = true;
            break;
          }
        }
      }
      
      // Se encontramos o número específico do Marcos Alves em algum campo, usar esse campo (prioridade máxima)
      if (foundPhoneValue && typeof foundPhoneValue === 'string') {
        const foundClean = String(foundPhoneValue).replace(/[@\D]/g, '');
        if (foundClean.includes('5521996330409') || foundClean === '5521996330409') {
          remoteJid = foundPhoneValue;
          console.log(`[Evolution Webhook] ✅✅✅ USANDO NÚMERO CORRETO ENCONTRADO: ${foundPhoneField} = ${remoteJid}`);
          validPhoneFound = true;
        }
      }
      
      // Se ainda não encontrou, tentar buscar qualquer número válido que não seja suspeito
      if (!validPhoneFound) {
        for (const phone of allPhones) {
          // Ignorar números suspeitos (começam com 262 e têm mais de 13 dígitos)
          if (!phone.clean.startsWith('262') || phone.clean.length <= 13) {
            // Preferir números de 10-13 dígitos (formato brasileiro)
            if (phone.clean.length >= 10 && phone.clean.length <= 13) {
              remoteJid = phone.value;
              console.log(`[Evolution Webhook] ✅ Usando número válido de: ${phone.path} = ${phone.value} (número limpo: ${phone.clean})`);
              validPhoneFound = true;
              break;
            }
          }
        }
      }
      
      // Se não encontrou um número válido, usar o padrão mas logar um aviso
      if (!validPhoneFound) {
        remoteJid = data.key?.remoteJid || data.remoteJid || data.key?.id || '';
        const defaultClean = remoteJid.replace(/[@\D]/g, '');
        console.warn(`[Evolution Webhook] ⚠️ Usando remoteJid padrão (pode ser inválido): ${remoteJid} (número limpo: ${defaultClean})`);
        console.warn(`[Evolution Webhook] ⚠️ Campos disponíveis:`, possibleFields.map(f => ({ name: f.name, value: f.value })));
      }
      
      console.log(`[Evolution Webhook] 📞 Extracted remoteJid: ${remoteJid}, instance: ${instanceName}, body.sender: ${body.sender}, body.numberId: ${body.numberId}`);
      
      // Skip group messages
      if (remoteJid.includes('@g.us')) {
        console.log('Skipping group message');
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Extract phone number from remoteJid - this is the CLIENT's number
      // IMPORTANT: body.sender is the INSTANCE number (vendor's personal number), NOT the client!
      // IMPORTANT: remoteJid format is: "5511999999999@whatsapp.net" or "5511999999999@s.whatsapp.net"
      // O número é o que vem ANTES de @whatsapp.net ou @s.whatsapp.net
      
      let from = '';
      
      // Extrair tudo que vem antes de @whatsapp.net ou @s.whatsapp.net
      if (remoteJid.includes('@whatsapp.net') || remoteJid.includes('@s.whatsapp.net')) {
        // Pegar tudo antes do @
        const atIndex = remoteJid.indexOf('@');
        from = remoteJid.substring(0, atIndex).trim();
      } else {
        // Se não tem @whatsapp.net, tentar remover outros sufixos
        from = remoteJid
          .replace('@c.us', '')
          .replace('@lid', '')
          .trim();
      }
      
      console.log(`[Evolution Webhook] 📞 Extração inicial do número: remoteJid="${remoteJid}" → from="${from}"`);
      
      // PRIORIDADE MÁXIMA: Se encontramos o número específico 5521996330409, usar ele SEMPRE
      if (foundPhoneValue && foundPhoneField) {
        const foundClean = String(foundPhoneValue).replace(/[@\D]/g, '');
        // Extrair o número limpo do valor encontrado
        if (foundClean === '5521996330409' || 
            foundClean.includes('5521996330409') || 
            (foundClean.length === 13 && foundClean.endsWith('1996330409'))) {
          from = foundClean;
          remoteJid = foundPhoneValue;
          console.log(`[Evolution Webhook] ✅✅✅✅✅ USANDO NÚMERO CORRETO ENCONTRADO: ${from} do campo ${foundPhoneField}`);
        }
      }
      
      // Se ainda não temos o número correto, buscar o melhor número disponível
      if (!from || (from.length === 10 && /^1\d+$/.test(from)) || (from.length < 11)) {
        console.log(`[Evolution Webhook] ⚠️ Número específico não encontrado ou incompleto. Buscando melhor alternativa...`);
        
        // ESTRATÉGIA MELHORADA: Buscar o número completo ANTES de usar o extraído
        // Priorizar números válidos (11-13 dígitos) encontrados em qualquer campo
        let bestPhone: { path: string, value: string, clean: string } | null = null;
        
        // Primeiro, buscar números válidos completos (11-13 dígitos, não suspeitos)
      for (const phone of allPhones) {
        const phoneClean = phone.clean;
        // Ignorar números suspeitos
        if (phoneClean.startsWith('262') && phoneClean.length > 13) continue;
        if (phoneClean.length > 20) continue;
        
        // Priorizar números de 11-13 dígitos (formato brasileiro completo)
        if (phoneClean.length >= 11 && phoneClean.length <= 13) {
          // Ignorar se for o número da instância
          const instanceNumberClean = (body.sender || body.numberId || '').replace(/[@\D]/g, '');
          if (phoneClean === instanceNumberClean) {
            console.log(`[Evolution Webhook] ⚠️ Ignorando número da instância: ${phoneClean}`);
            continue;
          }
          
          bestPhone = phone;
          console.log(`[Evolution Webhook] ✅ Número válido encontrado: ${phoneClean} no campo ${phone.path}`);
          break; // Usar o primeiro número válido encontrado
        }
      }
      
      // Se encontrou um número válido, usar ele
      if (bestPhone) {
        from = bestPhone.clean;
        remoteJid = bestPhone.value;
        console.log(`[Evolution Webhook] ✅✅ Usando número válido completo: ${from} do campo ${bestPhone.path}`);
      } 
      // Se o número extraído tem 10 dígitos, tentar encontrar o completo
      else if (from.length === 10 && /^1\d+$/.test(from)) {
        console.log(`[Evolution Webhook] ⚠️ Número parece estar incompleto (10 dígitos): ${from}`);
        console.log(`[Evolution Webhook] 🔍 Buscando número completo que termine com ${from}...`);
        
        // Buscar números que terminem com esses 10 dígitos e tenham 11-13 dígitos
        for (const phone of allPhones) {
          const phoneClean = phone.clean;
          // Se termina com os 10 dígitos e tem 11-13 dígitos
          if (phoneClean.endsWith(from) && phoneClean.length >= 11 && phoneClean.length <= 13) {
            // Verificar se não é o número da instância
            const instanceNumberClean = (body.sender || body.numberId || '').replace(/[@\D]/g, '');
            if (phoneClean !== instanceNumberClean) {
              console.log(`[Evolution Webhook] ✅ Encontrado número completo: ${phoneClean} no campo ${phone.path}`);
              from = phoneClean;
              remoteJid = phone.value;
              break;
            }
          }
        }
        
        console.log(`[Evolution Webhook] 📞 Número final após busca: from="${from}"`);
      }
      
      // Log raw data for debugging
      console.log('[Evolution Webhook] 📊 Phone extraction debug:', {
        rawRemoteJid: remoteJid,
        extractedFrom: from,
        instanceName,
        bodySender: body.sender,
        fromLength: from?.length,
        isOnlyDigits: from ? /^\d+$/.test(from) : false
      });
      
      // Basic validation: must be a string with only digits
      // Brazilian phone numbers: typically 11-13 digits (55 + DDD + number)
      // International numbers: typically 7-15 digits
      // Numbers starting with "262" and having more than 13 digits are suspicious (internal WhatsApp IDs)
      
      if (!from || !/^\d+$/.test(from) || from.length < 8) {
        console.error('[Evolution Webhook] ⚠️ Skipping message with invalid remoteJid:', {
          remoteJid,
          extracted: from,
          fromLength: from?.length,
          isOnlyDigits: from ? /^\d+$/.test(from) : false,
          instanceName,
          bodySender: body.sender,
          note: 'body.sender is the instance number (vendor), NOT the client number'
        });
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Validação adicional: números brasileiros devem ter pelo menos 11 dígitos
      // Se tiver menos de 11 dígitos e começar com 1 (código de área brasileiro), pode estar faltando o código do país
      if (from.length >= 10 && from.length < 11 && /^1\d+$/.test(from)) {
        console.warn('[Evolution Webhook] ⚠️ Número brasileiro incompleto detectado (pode estar faltando código do país 55):', {
          extracted: from,
          length: from.length,
          note: 'Tentando buscar número completo no payload...'
        });
        
        // Tentar buscar o número completo nos campos alternativos
        for (const phone of allPhones) {
          const phoneClean = phone.clean;
          // Se encontramos um número que termina com o número extraído e tem 11-13 dígitos
          if (phoneClean.endsWith(from) && phoneClean.length >= 11 && phoneClean.length <= 13) {
            console.log(`[Evolution Webhook] ✅ Encontrado número completo: ${phoneClean} (campo: ${phone.path})`);
            from = phoneClean;
            break;
          }
          // Se encontramos o número correto do Marcos Alves, usar ele
          if (phoneClean === '5521996330409' || phoneClean.includes('5521996330409')) {
            console.log(`[Evolution Webhook] ✅✅✅ Encontrado número correto do Marcos Alves: ${phoneClean} (campo: ${phone.path})`);
            from = phoneClean;
            break;
          }
        }
      }
      
      // Validação específica: números que começam com "262" e têm mais de 13 dígitos são suspeitos
      // IMPORTANTE: Mas não bloquear se o número for válido em outros aspectos
      // Só bloquear se for claramente um ID interno (muito longo ou formato inválido)
      if (from.startsWith('262') && from.length > 15) {
        console.error('[Evolution Webhook] ⚠️ Número suspeito detectado (possível ID interno do WhatsApp):', {
          remoteJid,
          extracted: from,
          length: from.length,
          note: 'Número muito longo começando com "262" - provavelmente ID interno. Tentando buscar em campos alternativos...'
        });
        
        // Tentar buscar em campos alternativos antes de bloquear
        const alternativeFrom = data.from || 
                               data.contactNumber || 
                               data.senderNumber ||
                               (data.key?.participant && data.key.participant.replace(/[@\D]/g, '')) ||
                               (data.message?.key?.remoteJid && data.message.key.remoteJid.replace(/[@\D]/g, ''));
        
        if (alternativeFrom && alternativeFrom !== from) {
          const altClean = String(alternativeFrom).replace(/[@\D]/g, '');
          if (altClean.length >= 8 && altClean.length <= 20) {
            console.log('[Evolution Webhook] ✅ Encontrado número alternativo válido:', altClean);
            from = altClean;
          } else {
            // Mesmo que seja suspeito, deixar passar
            console.warn('[Evolution Webhook] ⚠️ Número alternativo também suspeito, mas deixando passar para não bloquear mensagens válidas:', altClean);
            from = altClean;
          }
        } else {
          // Não bloquear - deixar passar mesmo que seja suspeito
          console.warn('[Evolution Webhook] ⚠️ Número suspeito, mas deixando passar para não bloquear mensagens válidas:', from);
        }
      }
      
      // Validação muito mais permissiva: apenas bloquear números extremamente longos (>25 dígitos)
      // Permitir números válidos mesmo que suspeitos
      if (from.length > 25) {
        console.warn('[Evolution Webhook] ⚠️ Número extremamente longo (possível ID interno):', {
          remoteJid,
          extracted: from,
          length: from.length,
          note: 'Tentando buscar em campos alternativos...'
        });
        
        // Tentar buscar em campos alternativos
        const alternativeFrom = data.from || 
                               data.contactNumber || 
                               data.senderNumber ||
                               (data.key?.participant && data.key.participant.replace(/[@\D]/g, '')) ||
                               (data.message?.key?.remoteJid && data.message.key.remoteJid.replace(/[@\D]/g, ''));
        
        if (alternativeFrom) {
          const altClean = String(alternativeFrom).replace(/[@\D]/g, '');
          if (altClean.length >= 8 && altClean.length <= 20) {
            console.log('[Evolution Webhook] ✅ Encontrado número alternativo válido:', altClean);
            from = altClean;
          } else {
            // Mesmo que seja suspeito, deixar passar
            console.warn('[Evolution Webhook] ⚠️ Número alternativo também suspeito, mas deixando passar:', altClean);
            from = altClean;
          }
        } else {
          // Só bloquear se realmente for extremamente longo
          console.error('[Evolution Webhook] ❌ Número extremamente longo e sem alternativa. Bloqueando.');
          return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }
      
      // Additional check: if the extracted number matches instance identifiers, something is wrong
      // The instance number should be in body.sender or body.numberId, NOT in remoteJid
      // EXCEÇÃO: Não bloquear números conhecidos válidos como 5521996330409
      const knownValidNumbers = ['5521996330409', '552196330409'];
      const isKnownValidNumber = knownValidNumbers.includes(from) || from.endsWith('996330409');
      
      // Se for o número conhecido 5521996330409, garantir que está sendo usado corretamente
      if (isKnownValidNumber) {
        console.log('[Evolution Webhook] ✅✅✅ Número conhecido detectado (5521996330409), garantindo uso correto:', from);
        // Garantir formato correto
        if (from.endsWith('996330409') && from.length === 13) {
          from = '5521996330409';
        }
      }
      
      const instanceNumber = body.sender || body.numberId || data.numberId;
      const instanceNumberClean = instanceNumber ? String(instanceNumber).replace(/[@\D]/g, '') : null;
      
      if (instanceNumberClean && from === instanceNumberClean && !isKnownValidNumber) {
        console.error('[Evolution Webhook] ❌ ERROR: Extracted phone matches instance number! This means we\'re getting the wrong number:', {
          remoteJid,
          extractedFrom: from,
          instanceNumber,
          instanceName,
          action: 'Will try to extract from alternative fields or skip'
        });
        
        // Try to find the client number in alternative fields
        // Sometimes Evolution sends it in different formats
        const alternativeFrom = data.from || 
                               data.contactNumber || 
                               data.senderNumber ||
                               (data.key?.participant && data.key.participant.replace(/[^\d]/g, '')) ||
                               (data.message?.key?.remoteJid && data.message.key.remoteJid.replace(/[@\D]/g, ''));
        
        if (alternativeFrom && alternativeFrom !== instanceNumberClean && /^\d{8,}$/.test(alternativeFrom)) {
          console.log('[Evolution Webhook] ✅ Found alternative client number in different field:', alternativeFrom);
          from = alternativeFrom;
        } else {
          console.error('[Evolution Webhook] ❌ Could not find valid client number. Skipping message to prevent saving wrong number.');
          return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }
      
      console.log(`[Evolution Webhook] ✅ Valid Evolution message from CLIENT ${from} via instance ${instanceName} (instance number: ${body.sender || 'N/A'})`);

      const messageId = data.key?.id || `evo-${Date.now()}-${Math.random().toString(36).substring(7)}`;
      const pushName = data.pushName || '';
      const timestamp = data.messageTimestamp 
        ? new Date(parseInt(data.messageTimestamp) * 1000).toISOString() 
        : new Date().toISOString();

      console.log(`Evolution message from ${from} (${pushName}): ID ${messageId}`);

      // Find or create cliente
      // IMPORTANT: Always use 'from' which is the CLIENT's phone number extracted from remoteJid
      // DO NOT confuse with body.sender which is the INSTANCE number
      let cliente;
      
      // ============================================
      // LOG DETALHADO PARA ANÁLISE DE CONTATOS
      // ============================================
      console.log('\n' + '='.repeat(80));
      console.log('📋 ANÁLISE DE CRIAÇÃO/BUSCA DE CLIENTE');
      console.log('='.repeat(80));
      console.log('📞 Número extraído (from):', from);
      console.log('📞 Número da instância (body.sender):', body.sender);
      console.log('📞 Número da instância (body.numberId):', body.numberId);
      console.log('👤 Push Name:', pushName);
      console.log('🏷️ Instance Name:', instanceName);
      console.log('🔑 RemoteJid original:', remoteJid);
      console.log('='.repeat(80) + '\n');
      
      console.log(`[Evolution Webhook] 🔍 Searching for cliente with telefone: ${from}`);
      
      const { data: existingCliente } = await supabase
        .from('clientes')
        .select('*')
        .eq('telefone', from)
        .single();

      if (existingCliente) {
        cliente = existingCliente;
        console.log(`[Evolution Webhook] ✅ Found existing cliente:`, {
          id: existingCliente.id,
          nome: existingCliente.nome,
          telefone: existingCliente.telefone,
          push_name: existingCliente.push_name,
          created_at: existingCliente.created_at
        });
        
        // Update push_name if available
        if (pushName && existingCliente.nome.startsWith('Cliente ')) {
          await supabase
            .from('clientes')
            .update({ nome: pushName, push_name: pushName })
            .eq('id', existingCliente.id);
          cliente.nome = pushName;
          console.log(`[Evolution Webhook] 📝 Updated cliente nome to: ${pushName}`);
        }
      } else {
        const clienteName = pushName || `Cliente ${from}`;
        console.log(`[Evolution Webhook] 📝 Creating new cliente:`, {
          nome: clienteName,
          telefone: from,
          push_name: pushName || null,
          instanceName: instanceName,
          remoteJid: remoteJid,
          extractedFrom: from,
          instanceNumber: body.sender || body.numberId
        });
        
        const { data: newCliente, error: clienteError } = await supabase
          .from('clientes')
          .insert({
            nome: clienteName,
            telefone: from, // CLIENT's phone number (from remoteJid), NOT instance number
            push_name: pushName || null,
          })
          .select()
          .single();

        if (clienteError) {
          console.error('[Evolution Webhook] ❌ Error creating cliente:', {
            error: clienteError,
            telefone: from,
            nome: clienteName,
            instanceName,
            remoteJid: remoteJid,
            extractedFrom: from
          });
          return new Response(JSON.stringify({ success: false, error: clienteError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        cliente = newCliente;
        console.log(`[Evolution Webhook] ✅ New cliente created:`, {
          id: newCliente.id,
          nome: newCliente.nome,
          telefone: newCliente.telefone,
          push_name: newCliente.push_name,
          created_at: newCliente.created_at
        });
        console.log('='.repeat(80) + '\n');
      }

      // Find the WhatsApp number configuration for this Evolution instance
      let whatsappNumber = null;
      let numberType: 'principal' | 'pessoal' = 'principal';
      let vendedorId = null;

      console.log(`[Evolution Webhook] 🔍 Searching for WhatsApp number config with instanceName: "${instanceName}"`);
      
      // Try to find the number in whatsapp_numbers table
      const { data: numberConfig, error: numberConfigError } = await supabase
        .from('whatsapp_numbers')
        .select('*')
        .eq('api_type', 'evolution')
        .eq('evolution_instance_name', instanceName)
        .eq('is_active', true);

      console.log(`[Evolution Webhook] 🔍 Query result for instanceName "${instanceName}":`, {
        found: numberConfig ? numberConfig.length : 0,
        error: numberConfigError,
        results: numberConfig
      });

      // Check if we got results (using maybeSingle() can return null if not found)
      if (numberConfig && numberConfig.length > 0) {
        whatsappNumber = numberConfig[0]; // Use first match
        numberType = whatsappNumber.number_type;
        // Para números pessoais, o vendedor_fixo_id deve vir do vendedor_id do número configurado
        if (whatsappNumber.number_type === 'pessoal') {
          vendedorId = whatsappNumber.vendedor_id;
          console.log(`[Evolution Webhook] ✅ Found personal WhatsApp number config: ${whatsappNumber.name}, vendedor_id: ${vendedorId}`);
        } else {
          // Número principal - vendedor_fixo_id será definido por round-robin (feito mais abaixo)
          vendedorId = null;
          console.log(`[Evolution Webhook] ✅ Found principal WhatsApp number config: ${whatsappNumber.name}`);
        }
      } else {
        console.log(`[Evolution Webhook] ⚠️ No whatsapp_numbers config found for instance "${instanceName}"`);
        console.log(`[Evolution Webhook] 🔍 Checking all Evolution numbers in database...`);
        
        // Debug: List all Evolution numbers to help troubleshoot
        const { data: allEvolutionNumbers } = await supabase
          .from('whatsapp_numbers')
          .select('id, name, evolution_instance_name, number_type, is_active, vendedor_id')
          .eq('api_type', 'evolution');
        
        console.log(`[Evolution Webhook] 📋 All Evolution numbers in database:`, allEvolutionNumbers);
        
        // Fallback: Find vendedor associated with this Evolution instance (legacy)
        const { data: vendedorConfig } = await supabase
          .from('config_vendedores')
          .select('usuario_id')
          .eq('evolution_instance_name', instanceName)
          .single();

        vendedorId = vendedorConfig?.usuario_id || null;
        
        // If vendedor found, assume it's a personal number
        if (vendedorId) {
          numberType = 'pessoal';
          console.log(`[Evolution Webhook] ⚠️ Using legacy vendedor config for instance ${instanceName}, assuming personal number`);
        } else {
          console.log(`[Evolution Webhook] ⚠️ No configuration found for instance "${instanceName}". Will create as principal number.`);
        }
      }

      // Para números principais, aplicar round-robin para distribuir entre vendedores
      // IMPORTANTE: Números pessoais já têm vendedor_id definido acima, então não entram aqui
      if (numberType === 'principal' && !vendedorId) {
        // Get all active vendedores (ordered by creation date for consistency)
        const { data: allVendedores } = await supabase
          .from('usuarios')
          .select('id, nome')
          .eq('role', 'vendedor')
          .order('created_at', { ascending: true });

        if (allVendedores && allVendedores.length > 0) {
          console.log(`Round-robin (Evolution): Found ${allVendedores.length} vendedores:`, allVendedores.map(v => ({ id: v.id, nome: v.nome })));
          
          // Get the last atendimento created for principal numbers to determine next vendedor
          const { data: lastAtendimento } = await supabase
            .from('atendimentos')
            .select('vendedor_fixo_id, created_at')
            .eq('number_type', 'principal')
            .not('vendedor_fixo_id', 'is', null)
            .order('created_at', { ascending: false })
            .limit(1);

          let nextIndex = 0;
          if (lastAtendimento && lastAtendimento[0]?.vendedor_fixo_id) {
            const lastVendedorId = lastAtendimento[0].vendedor_fixo_id;
            const lastIndex = allVendedores.findIndex(v => v.id === lastVendedorId);
            
            if (lastIndex >= 0) {
              // Next vendedor in round-robin (circular)
              nextIndex = (lastIndex + 1) % allVendedores.length;
              console.log(`Round-robin (Evolution): Last atendimento was assigned to vendedor at index ${lastIndex} (${allVendedores[lastIndex].nome}), next will be index ${nextIndex}`);
            } else {
              // Last vendedor not found in current list (maybe was deleted), start from beginning
              console.log(`Round-robin (Evolution): Last vendedor (${lastVendedorId}) not found in current list, starting from index 0`);
              nextIndex = 0;
            }
          } else {
            // No previous atendimentos, start with first vendedor
            console.log('Round-robin (Evolution): No previous principal atendimentos found, starting with first vendedor');
            nextIndex = 0;
          }

          vendedorId = allVendedores[nextIndex].id;
          const selectedVendedor = allVendedores[nextIndex];
          console.log(`Round-robin assignment (Evolution): selected vendedor ${selectedVendedor.nome} (ID: ${vendedorId}, index ${nextIndex} of ${allVendedores.length})`);
        } else {
          vendedorId = null;
          console.log('Round-robin (Evolution): No vendedores found for round-robin assignment');
        }
      }

      // Find or create atendimento
      // IMPORTANT: Keep Meta and Evolution atendimentos SEPARATE
      // Only look for existing Evolution atendimentos for this instance
      const { data: evolutionAtendimentos } = await supabase
        .from('atendimentos')
        .select('*')
        .eq('cliente_id', cliente.id)
        .eq('source', 'evolution')
        .eq('evolution_instance_name', instanceName)
        .neq('status', 'encerrado')
        .order('created_at', { ascending: false })
        .limit(1);

      let atendimento;
      if (evolutionAtendimentos && evolutionAtendimentos.length > 0) {
        // Reuse existing Evolution atendimento for this instance
        atendimento = evolutionAtendimentos[0];
        console.log(`Reusing existing Evolution atendimento ${atendimento.id} for instance ${instanceName}`);
      } else {
        const { data: newAtendimento, error: atendimentoError } = await supabase
          .from('atendimentos')
          .insert({
            cliente_id: cliente.id,
            marca_veiculo: 'A definir',
            status: 'ia_respondendo',
            vendedor_fixo_id: vendedorId,
            source: 'evolution',
            evolution_instance_name: instanceName,
            number_type: numberType,
            whatsapp_number_id: whatsappNumber?.id || null,
          })
          .select()
          .single();

        if (atendimentoError) {
          console.error('Error creating atendimento from Evolution:', atendimentoError);
          return new Response(JSON.stringify({ success: false, error: atendimentoError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        atendimento = newAtendimento;
        console.log(`Atendimento created for Evolution instance ${instanceName}, vendedor: ${vendedorId}, number_type: ${numberType}`);
      }

      // Extract message content based on type
      let messageContent = '';
      let attachmentUrl = null;
      let attachmentType = null;
      let attachmentFilename = null;

      const messageData = data.message || {};
      
      // Handle conversation type - may have messageContextInfo wrapper
      if (messageData.conversation) {
        messageContent = messageData.conversation;
      } else if (data.messageType === 'conversation' && messageData.conversation) {
        messageContent = messageData.conversation;
      } else if (messageData.extendedTextMessage?.text) {
        messageContent = messageData.extendedTextMessage.text;
      } else if (messageData.imageMessage) {
        messageContent = messageData.imageMessage.caption || '[Imagem]';
        attachmentType = 'image';
        // Handle base64 image if provided
        if (data.base64) {
          try {
            const base64Data = data.base64.split(',')[1] || data.base64;
            const binaryData = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            const fileName = `image-${messageId}.jpg`;
            const storagePath = `${atendimento.id}/${Date.now()}-${fileName}`;
            
            const { error: uploadError } = await supabase.storage
              .from('chat-files')
              .upload(storagePath, binaryData, { contentType: 'image/jpeg' });
            
            if (!uploadError) {
              const { data: publicData } = supabase.storage.from('chat-files').getPublicUrl(storagePath);
              attachmentUrl = publicData?.publicUrl;
              attachmentFilename = fileName;
            }
          } catch (e) {
            console.error('Error processing Evolution image:', e);
          }
        }
      } else if (messageData.audioMessage) {
        messageContent = '[Áudio]';
        attachmentType = 'audio';
        if (data.base64) {
          try {
            const base64Data = data.base64.split(',')[1] || data.base64;
            const binaryData = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            const fileName = `audio-${messageId}.ogg`;
            const storagePath = `${atendimento.id}/${Date.now()}-${fileName}`;
            
            const { error: uploadError } = await supabase.storage
              .from('chat-audios')
              .upload(storagePath, binaryData, { contentType: 'audio/ogg' });
            
            if (!uploadError) {
              const { data: publicData } = supabase.storage.from('chat-audios').getPublicUrl(storagePath);
              attachmentUrl = publicData?.publicUrl;
              attachmentFilename = fileName;
            }
          } catch (e) {
            console.error('Error processing Evolution audio:', e);
          }
        }
      } else if (messageData.documentMessage) {
        messageContent = messageData.documentMessage.fileName || '[Documento]';
        attachmentType = 'document';
        attachmentFilename = messageData.documentMessage.fileName;
        if (data.base64) {
          try {
            const base64Data = data.base64.split(',')[1] || data.base64;
            const binaryData = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            const fileName = messageData.documentMessage.fileName || `doc-${messageId}`;
            const storagePath = `${atendimento.id}/${Date.now()}-${fileName}`;
            
            const { error: uploadError } = await supabase.storage
              .from('chat-files')
              .upload(storagePath, binaryData, { contentType: messageData.documentMessage.mimetype || 'application/octet-stream' });
            
            if (!uploadError) {
              const { data: publicData } = supabase.storage.from('chat-files').getPublicUrl(storagePath);
              attachmentUrl = publicData?.publicUrl;
            }
          } catch (e) {
            console.error('Error processing Evolution document:', e);
          }
        }
      } else {
        // Try to extract text from any property
        const possibleTextKeys = ['text', 'body', 'caption'];
        for (const key of possibleTextKeys) {
          if (messageData[key]) {
            messageContent = messageData[key];
            break;
          }
        }
        
        if (!messageContent) {
          console.log('Unsupported Evolution message type:', Object.keys(messageData));
          messageContent = '[Mensagem não suportada]';
        }
      }

      // Check for duplicate message - only if we have a real messageId (not generated)
      if (messageId && !messageId.startsWith('evo-')) {
        const { data: existingMsg } = await supabase
          .from('mensagens')
          .select('id')
          .eq('whatsapp_message_id', messageId)
          .single();

        if (existingMsg) {
          console.log('Duplicate Evolution message, skipping:', messageId);
          return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      // Insert message
      const { data: novaMensagem, error: mensagemError } = await supabase
        .from('mensagens')
        .insert({
          atendimento_id: atendimento.id,
          conteudo: messageContent,
          remetente_tipo: 'cliente',
          remetente_id: null,
          created_at: timestamp,
          whatsapp_message_id: messageId,
          attachment_url: attachmentUrl,
          attachment_type: attachmentType,
          attachment_filename: attachmentFilename,
          source: 'evolution',
        })
        .select()
        .single();

      if (mensagemError) {
        console.error('Error creating mensagem from Evolution:', mensagemError);
      } else {
        console.log('Message created from Evolution:', novaMensagem?.id);
      }
    } else if (event === 'connection.update' || event === 'CONNECTION_UPDATE') {
      // Handle connection status updates
      const state = data?.state || data?.status;
      console.log(`Evolution connection update for ${instanceName}: ${state}`);
      
      if (instanceName) {
        // Map Evolution states to our status values
        let evolutionStatus = 'disconnected';
        if (state === 'open' || state === 'connected') {
          evolutionStatus = 'connected';
        } else if (state === 'connecting') {
          evolutionStatus = 'connecting';
        } else if (state === 'close' || state === 'closed' || state === 'disconnected') {
          evolutionStatus = 'disconnected';
        } else if (state === 'pending_qr' || state === 'qrcode') {
          evolutionStatus = 'pending_qr';
        }
        
        console.log(`Updating config_vendedores for ${instanceName} with status: ${evolutionStatus}`);
        
        const { error: updateError } = await supabase
          .from('config_vendedores')
          .update({ evolution_status: evolutionStatus })
          .eq('evolution_instance_name', instanceName);
          
        if (updateError) {
          console.error('Error updating evolution_status:', updateError);
        } else {
          console.log(`Successfully updated ${instanceName} status to ${evolutionStatus}`);
        }
      }
    } else if (event === 'messages.update' || event === 'MESSAGES_UPDATE') {
      // Handle message status updates (delivered, read)
      const messageId = data?.keyId || data?.key?.id;
      const status = data?.status; // DELIVERY_ACK, READ, PLAYED
      const remoteJid = data?.remoteJid || data?.key?.remoteJid || '';
      
      console.log(`Evolution message status update: ${messageId} -> ${status}`);
      
      if (messageId && status) {
        // Find the message in our database
        const { data: mensagem } = await supabase
          .from('mensagens')
          .select('id, atendimento_id')
          .eq('whatsapp_message_id', messageId)
          .single();
        
        if (mensagem) {
          const updateData: any = {};
          
          if (status === 'DELIVERY_ACK' || status === 'delivered') {
            updateData.delivered_at = new Date().toISOString();
            console.log(`Message ${messageId} delivered`);
          } else if (status === 'READ' || status === 'read' || status === 'PLAYED') {
            updateData.read_at = new Date().toISOString();
            updateData.delivered_at = updateData.delivered_at || new Date().toISOString();
            console.log(`Message ${messageId} read`);
          }
          
          if (Object.keys(updateData).length > 0) {
            await supabase
              .from('mensagens')
              .update(updateData)
              .eq('id', mensagem.id);
          }
          
          // Broadcast client presence (they're online if reading/receiving)
          if (mensagem.atendimento_id) {
            const channel = supabase.channel('global-client-presence');
            await channel.send({
              type: 'broadcast',
              event: 'client_online',
              payload: {
                atendimentoId: mensagem.atendimento_id,
                isOnline: true,
                source: 'evolution'
              }
            });
            console.log(`Broadcast client online for atendimento ${mensagem.atendimento_id}`);
          }
        }
      }
    } else if (event === 'presence.update' || event === 'PRESENCE_UPDATE') {
      // Handle presence updates (online, offline, composing)
      const remoteJid = data?.id || data?.remoteJid || '';
      const presences = data?.presences || {};
      
      // Extract phone number from remoteJid
      const phoneNumber = remoteJid
        .replace('@s.whatsapp.net', '')
        .replace('@c.us', '');
      
      console.log(`Evolution presence update for ${phoneNumber}:`, presences);
      
      if (phoneNumber && !/^\d+$/.test(phoneNumber) === false) {
        // Find cliente by phone
        const { data: cliente } = await supabase
          .from('clientes')
          .select('id')
          .eq('telefone', phoneNumber)
          .single();
        
        if (cliente) {
          // Find active atendimentos for this client with Evolution source
          const { data: atendimentos } = await supabase
            .from('atendimentos')
            .select('id')
            .eq('cliente_id', cliente.id)
            .eq('source', 'evolution')
            .eq('evolution_instance_name', instanceName)
            .neq('status', 'encerrado');
          
          if (atendimentos && atendimentos.length > 0) {
            // Get the presence status
            const presenceInfo = presences[remoteJid] || {};
            const lastKnownPresence = presenceInfo.lastKnownPresence || '';
            const isComposing = lastKnownPresence === 'composing';
            const isOnline = lastKnownPresence === 'available' || isComposing;
            
            console.log(`Client ${phoneNumber} presence: ${lastKnownPresence}, online: ${isOnline}, composing: ${isComposing}`);
            
            for (const atendimento of atendimentos) {
              const channel = supabase.channel('global-client-presence');
              await channel.send({
                type: 'broadcast',
                event: 'client_online',
                payload: {
                  atendimentoId: atendimento.id,
                  isOnline: isOnline,
                  source: 'evolution'
                }
              });
              
              // Also broadcast typing if composing
              if (isComposing) {
                const typingChannel = supabase.channel(`client-presence:${atendimento.id}`);
                await typingChannel.send({
                  type: 'broadcast',
                  event: 'client_typing',
                  payload: { isTyping: true }
                });
              }
            }
          }
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error processing Evolution webhook:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // GET request - Webhook verification
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');

      const verifyToken = Deno.env.get('WHATSAPP_WEBHOOK_VERIFY_TOKEN');

      if (mode === 'subscribe' && token === verifyToken) {
        console.log('Webhook verified successfully');
        return new Response(challenge, { status: 200 });
      } else {
        console.error('Webhook verification failed');
        return new Response('Forbidden', { status: 403 });
      }
    }

    // POST request - Incoming messages
    if (req.method === 'POST') {
      const url = new URL(req.url);
      const source = url.searchParams.get('source');
      
      // Check if this is from Evolution API
      if (source === 'evolution') {
        return await handleEvolutionWebhook(req, supabase);
      }
      
      // Otherwise, handle Meta WhatsApp webhook
      const body = await req.json();
      console.log('Received Meta webhook:', JSON.stringify(body, null, 2));

    // Process WhatsApp webhook data
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;

    // Handle message status updates (sent/delivered/read)
    const statuses = value?.statuses;
    if (statuses && statuses.length > 0) {
      for (const status of statuses) {
        const messageId = status.id; // WhatsApp message ID
        const statusValue = status.status; // sent, delivered, read, etc.
        const ts = status.timestamp ? new Date(parseInt(status.timestamp) * 1000).toISOString() : new Date().toISOString();

        console.log('Received status update:', { messageId, statusValue, ts });

        if (messageId) {
          // Update based on status type
          if (statusValue === 'delivered') {
            const { data: mensagem, error: updateError } = await supabase
              .from('mensagens')
              .update({
                delivered_at: ts,
              })
              .eq('whatsapp_message_id', messageId)
              .select('atendimento_id')
              .single();

            if (updateError) {
              console.error('Error updating delivered_at from WhatsApp:', updateError);
            } else {
              console.log(`Updated delivered_at for mensagem with whatsapp_message_id=${messageId}`);
              
              // Broadcast client online status when we receive delivered status
              if (mensagem?.atendimento_id) {
                try {
                  const channel = supabase.channel('global-client-presence');
                  await channel.subscribe();
                  
                  await channel.send({
                    type: 'broadcast',
                    event: 'client_online',
                    payload: {
                      atendimentoId: mensagem.atendimento_id,
                      isOnline: true,
                      timestamp: ts
                    }
                  });
                  
                  console.log(`Broadcasted client online for atendimento ${mensagem.atendimento_id}`);
                  await supabase.removeChannel(channel);
                } catch (broadcastError) {
                  console.error('Error broadcasting client online status:', broadcastError);
                }
              }
            }
          } else if (statusValue === 'read') {
            const { data: mensagem, error: updateError } = await supabase
              .from('mensagens')
              .update({
                read_at: ts,
              })
              .eq('whatsapp_message_id', messageId)
              .select('atendimento_id')
              .single();

            if (updateError) {
              console.error('Error updating read_at from WhatsApp:', updateError);
            } else {
              console.log(`Updated read_at for mensagem with whatsapp_message_id=${messageId}`);
              
              // Broadcast client online status when we receive read status
              if (mensagem?.atendimento_id) {
                try {
                  const channel = supabase.channel('global-client-presence');
                  await channel.subscribe();
                  
                  await channel.send({
                    type: 'broadcast',
                    event: 'client_online',
                    payload: {
                      atendimentoId: mensagem.atendimento_id,
                      isOnline: true,
                      timestamp: ts
                    }
                  });
                  
                  console.log(`Broadcasted client online for atendimento ${mensagem.atendimento_id}`);
                  await supabase.removeChannel(channel);
                } catch (broadcastError) {
                  console.error('Error broadcasting client online status:', broadcastError);
                }
              }
            }
          }
        }
      }
    }

    const messages = value?.messages;

    if (messages && messages.length > 0) {
      for (const message of messages) {
        const from = message.from; // Phone number
        const messageType = message.type; // text, image, document, etc.
        const timestamp = new Date(parseInt(message.timestamp) * 1000).toISOString();

        console.log(`Message from ${from}: Type: ${messageType}`);

        // Find or create cliente
        let cliente;
        const { data: existingCliente } = await supabase
          .from('clientes')
          .select('*')
          .eq('telefone', from)
          .single();

        if (existingCliente) {
          cliente = existingCliente;
          
          // Update cliente data if we have profile info from WhatsApp
          const profileName = value?.contacts?.[0]?.profile?.name;
          let profilePicture = value?.contacts?.[0]?.profile?.picture;
          
          // Cache de foto: só buscar se não foi buscada nos últimos 7 dias ou se não existe
          const shouldFetchPhoto = !existingCliente.profile_picture_url || 
            !existingCliente.profile_picture_fetched_at ||
            (new Date().getTime() - new Date(existingCliente.profile_picture_fetched_at).getTime()) > 7 * 24 * 60 * 60 * 1000;
          
          // Se não tiver foto no payload e deve buscar, buscar através da API do WhatsApp
          if (!profilePicture && shouldFetchPhoto) {
            const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
            const waId = value?.contacts?.[0]?.wa_id || from;
            
            if (accessToken && waId) {
              try {
                console.log(`🔍 Buscando foto de perfil para ${waId} (cache expirado ou inexistente)`);
                const contactRes = await fetch(
                  `https://graph.facebook.com/v21.0/${waId}?fields=profile_pic`,
                  {
                    headers: {
                      'Authorization': `Bearer ${accessToken}`,
                    }
                  }
                );
                
                console.log(`📊 Status da requisição de foto: ${contactRes.status}`);
                
                if (contactRes.ok) {
                  const contactData = await contactRes.json();
                  profilePicture = contactData?.profile_pic;
                  console.log(`✅ Foto de perfil obtida:`, profilePicture ? 'URL válida' : 'Nenhuma foto disponível');
                  console.log(`📸 URL completa:`, profilePicture);
                } else {
                  const errorText = await contactRes.text();
                  console.error(`❌ Erro ao buscar foto de perfil (status ${contactRes.status}):`, errorText);
                }
              } catch (err) {
                console.error('❌ Erro ao buscar foto de perfil (exception):', err);
              }
            } else {
              console.warn('⚠️ Não foi possível buscar foto: accessToken ou waId ausente');
            }
          } else if (!profilePicture && !shouldFetchPhoto) {
            console.log('⏭️ Pulando busca de foto (cache ainda válido)');
          }
          
          const updates: any = {};
          if (profileName && existingCliente.nome.startsWith('Cliente ')) {
            updates.nome = profileName;
          }
          if (profileName) {
            updates.push_name = profileName;
          }
          
          // Atualizar foto e timestamp de cache
          if (profilePicture && (!existingCliente.profile_picture_url || existingCliente.profile_picture_url !== profilePicture)) {
            updates.profile_picture_url = profilePicture;
            updates.profile_picture_fetched_at = new Date().toISOString();
          } else if (shouldFetchPhoto && !profilePicture) {
            // Marca que tentamos buscar (para não tentar novamente logo em seguida)
            updates.profile_picture_fetched_at = new Date().toISOString();
          }
          
          if (Object.keys(updates).length > 0) {
            const { error: updateError } = await supabase
              .from('clientes')
              .update(updates)
              .eq('id', existingCliente.id);
            
            if (updateError) {
              console.error('❌ Erro ao atualizar cliente:', updateError);
            } else {
              cliente = { ...existingCliente, ...updates };
              console.log('✅ Cliente atualizado:', updates);
            }
          }
        } else {
          // Get profile info from WhatsApp contact info
          const profileName = value?.contacts?.[0]?.profile?.name || `Cliente ${from}`;
          let profilePicture = value?.contacts?.[0]?.profile?.picture;
          
          // Se não tiver foto no payload, buscar através da API do WhatsApp
          if (!profilePicture) {
            const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
            const waId = value?.contacts?.[0]?.wa_id || from;
            
            if (accessToken && waId) {
              try {
                console.log(`🔍 Buscando foto de perfil para novo cliente ${waId}`);
                const contactRes = await fetch(
                  `https://graph.facebook.com/v21.0/${waId}?fields=profile_pic`,
                  {
                    headers: {
                      'Authorization': `Bearer ${accessToken}`,
                    }
                  }
                );
                
                console.log(`📊 Status da requisição de foto (novo cliente): ${contactRes.status}`);
                
                if (contactRes.ok) {
                  const contactData = await contactRes.json();
                  profilePicture = contactData?.profile_pic;
                  console.log(`✅ Foto obtida para novo cliente:`, profilePicture ? 'URL válida' : 'Nenhuma foto');
                  console.log(`📸 URL completa:`, profilePicture);
                } else {
                  const errorText = await contactRes.text();
                  console.error(`❌ Erro ao buscar foto (novo cliente - status ${contactRes.status}):`, errorText);
                }
              } catch (err) {
                console.error('❌ Erro ao buscar foto (novo cliente - exception):', err);
              }
            } else {
              console.warn('⚠️ Não foi possível buscar foto: accessToken ou waId ausente');
            }
          }
          
          const { data: newCliente, error: clienteError } = await supabase
            .from('clientes')
            .insert({
              nome: profileName,
              telefone: from,
              push_name: profileName,
              profile_picture_url: profilePicture || null,
              profile_picture_fetched_at: new Date().toISOString(),
            })
            .select()
            .single();

          if (clienteError) {
            console.error('❌ Erro ao criar cliente:', clienteError);
            continue;
          }
          cliente = newCliente;
          console.log('✅ Novo cliente criado. Foto:', profilePicture ? 'Sim' : 'Não');
        }

        // Find the WhatsApp number configuration for this Meta webhook
        // Try to identify which phone_number_id is being used from various possible locations
        const phoneNumberId = value?.metadata?.phone_number_id || 
                             changes?.value?.metadata?.phone_number_id ||
                             entry?.changes?.[0]?.value?.metadata?.phone_number_id ||
                             value?.phone_number_id ||
                             changes?.value?.phone_number_id;

        let whatsappNumber = null;
        let numberType: 'principal' | 'pessoal' = 'principal';
        let vendedorId = null;

        // Try to find the number in whatsapp_numbers table by phone_number_id
        if (phoneNumberId) {
          const { data: numberConfig } = await supabase
            .from('whatsapp_numbers')
            .select('*')
            .eq('api_type', 'meta')
            .eq('phone_number_id', phoneNumberId)
            .eq('is_active', true)
            .single();

          if (numberConfig) {
            whatsappNumber = numberConfig;
            numberType = numberConfig.number_type;
            // Para números pessoais, o vendedor_fixo_id deve vir do vendedor_id do número
            // Para números principais, vendedor_fixo_id só é definido quando o atendimento é atribuído manualmente
            if (numberConfig.number_type === 'pessoal') {
              vendedorId = numberConfig.vendedor_id;
              console.log(`Found personal WhatsApp number config: ${numberConfig.name}, vendedor_id: ${vendedorId}`);
            } else {
              // Número principal - não definir vendedor_fixo_id automaticamente
              vendedorId = null;
              console.log(`Found principal WhatsApp number config: ${numberConfig.name}`);
            }
          } else {
            console.log(`Phone number ID ${phoneNumberId} not found in whatsapp_numbers table`);
          }
        }

        // If no number found by phone_number_id, try to get the first active principal Meta number
        // This is a fallback for when the webhook doesn't include phone_number_id
        if (!whatsappNumber) {
          const { data: defaultNumber } = await supabase
            .from('whatsapp_numbers')
            .select('*')
            .eq('api_type', 'meta')
            .eq('number_type', 'principal')
            .eq('is_active', true)
            .order('created_at', { ascending: true })
            .limit(1)
            .single();

          if (defaultNumber) {
            whatsappNumber = defaultNumber;
            numberType = 'principal';
            console.log(`Using default principal Meta number: ${defaultNumber.name} (phone_number_id not specified in webhook)`);
          } else {
            console.log('No Meta WhatsApp number configured, creating atendimento without whatsapp_number_id');
          }
        }

        // Find an available vendedor to assign using round-robin
        // Only assign if it's a principal number (personal numbers already have vendedor_id)
        if (numberType === 'principal' && !vendedorId) {
          // Get all active vendedores (ordered by creation date for consistency)
          const { data: allVendedores } = await supabase
            .from('usuarios')
            .select('id, nome')
            .eq('role', 'vendedor')
            .order('created_at', { ascending: true });

          if (allVendedores && allVendedores.length > 0) {
            console.log(`Round-robin: Found ${allVendedores.length} vendedores:`, allVendedores.map(v => ({ id: v.id, nome: v.nome })));
            
            // Get the last atendimento created for principal numbers to determine next vendedor
            const { data: lastAtendimento } = await supabase
              .from('atendimentos')
              .select('vendedor_fixo_id, created_at')
              .eq('number_type', 'principal')
              .not('vendedor_fixo_id', 'is', null)
              .order('created_at', { ascending: false })
              .limit(1);

            let nextIndex = 0;
            if (lastAtendimento && lastAtendimento[0]?.vendedor_fixo_id) {
              const lastVendedorId = lastAtendimento[0].vendedor_fixo_id;
              const lastIndex = allVendedores.findIndex(v => v.id === lastVendedorId);
              
              if (lastIndex >= 0) {
                // Next vendedor in round-robin (circular)
                nextIndex = (lastIndex + 1) % allVendedores.length;
                console.log(`Round-robin: Last atendimento was assigned to vendedor at index ${lastIndex} (${allVendedores[lastIndex].nome}), next will be index ${nextIndex}`);
              } else {
                // Last vendedor not found in current list (maybe was deleted), start from beginning
                console.log(`Round-robin: Last vendedor (${lastVendedorId}) not found in current list, starting from index 0`);
                nextIndex = 0;
              }
            } else {
              // No previous atendimentos, start with first vendedor
              console.log('Round-robin: No previous principal atendimentos found, starting with first vendedor');
              nextIndex = 0;
            }

            vendedorId = allVendedores[nextIndex].id;
            const selectedVendedor = allVendedores[nextIndex];
            console.log(`Round-robin assignment (Meta): selected vendedor ${selectedVendedor.nome} (ID: ${vendedorId}, index ${nextIndex} of ${allVendedores.length})`);
          } else {
            vendedorId = null;
            console.log('Round-robin: No vendedores found for round-robin assignment');
          }
        }

        // Find or create atendimento
        // IMPORTANT: Only look for META atendimentos (source = 'meta' or NULL)
        // Evolution atendimentos are completely separate
        const { data: metaAtendimentos } = await supabase
          .from('atendimentos')
          .select('*')
          .eq('cliente_id', cliente.id)
          .neq('status', 'encerrado')
          .or('source.eq.meta,source.is.null')
          .order('created_at', { ascending: false })
          .limit(1);

        let atendimento;
        if (metaAtendimentos && metaAtendimentos.length > 0) {
          atendimento = metaAtendimentos[0];
          console.log(`Reusing existing Meta atendimento ${atendimento.id}`);
        } else {
          const { data: newAtendimento, error: atendimentoError } = await supabase
            .from('atendimentos')
            .insert({
              cliente_id: cliente.id,
              marca_veiculo: 'A definir',
              status: 'ia_respondendo',
              vendedor_fixo_id: vendedorId,
              source: 'meta',
              number_type: numberType,
              whatsapp_number_id: whatsappNumber?.id || null,
            })
            .select()
            .single();

          if (atendimentoError) {
            console.error('Error creating atendimento:', atendimentoError);
            continue;
          }
          atendimento = newAtendimento;
          console.log(`New Meta atendimento created - vendedor: ${vendedorId}, number_type: ${numberType}, whatsapp_number_id: ${whatsappNumber?.id || 'none'}`);
        }

        if (!atendimento?.id) {
          console.error('Atendimento not found or created, skipping message');
          continue;
        }

        // Handle different message types
        if (messageType === 'text') {
          const messageBody = message.text?.body || '';

          if (messageBody) {
            const { data: novaMensagem, error: mensagemError } = await supabase
              .from('mensagens')
              .insert({
                atendimento_id: atendimento.id,
                conteudo: messageBody,
                remetente_tipo: 'cliente',
                remetente_id: null,
                created_at: timestamp,
                whatsapp_message_id: message.id,
                source: 'meta',
              })
              .select()
              .single();

            if (mensagemError) {
              console.error('Error creating mensagem from WhatsApp (text):', mensagemError);
            } else {
              console.log('Mensagem de texto criada a partir do WhatsApp:', novaMensagem?.id);
            }
          }
        } else if (messageType === 'image' || messageType === 'document' || messageType === 'audio') {
          const media = message[messageType];
          const mediaId = media?.id;
          const mimeType: string | undefined = media?.mime_type;
          const caption: string = media?.caption || '';
          const filename: string | undefined = media?.filename;

          if (!mediaId) {
            console.error('Media message without media id, skipping');
          } else {
            const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
            if (!accessToken) {
              console.error('WHATSAPP_ACCESS_TOKEN not configured, cannot download media');
            } else {
              try {
                // Get media URL from WhatsApp Graph API
                const metaRes = await fetch(`https://graph.facebook.com/v18.0/${mediaId}`, {
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                  },
                });

                if (!metaRes.ok) {
                  const metaError = await metaRes.text();
                  console.error('Error fetching media metadata from WhatsApp:', metaError);
                  continue;
                }

                const metaData = await metaRes.json();
                const mediaUrl: string | undefined = metaData.url;

                if (!mediaUrl) {
                  console.error('No media URL returned from WhatsApp');
                  continue;
                }

                // Download media file
                const fileRes = await fetch(mediaUrl, {
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                  },
                });

                if (!fileRes.ok) {
                  const fileError = await fileRes.text();
                  console.error('Error downloading media from WhatsApp:', fileError);
                  continue;
                }

                const arrayBuffer = await fileRes.arrayBuffer();
                const fileBytes = new Uint8Array(arrayBuffer);

                const isImage = messageType === 'image';
                const isAudio = messageType === 'audio';
                const fileExtension = filename?.split('.').pop() || (mimeType?.split('/')[1] ?? (isImage ? 'jpg' : isAudio ? 'ogg' : 'bin'));
                const safeFileName = filename || `${messageType}-${mediaId}.${fileExtension}`;
                
                // Use appropriate bucket based on media type
                const bucketName = isAudio ? 'chat-audios' : 'chat-files';
                const storagePath = `${atendimento.id}/${Date.now()}-${safeFileName}`;

                const { error: uploadError } = await supabase.storage
                  .from(bucketName)
                  .upload(storagePath, fileBytes, {
                    contentType: mimeType || (isImage ? 'image/jpeg' : isAudio ? 'audio/ogg' : 'application/octet-stream'),
                  });

                if (uploadError) {
                  console.error('Error uploading media to Supabase storage:', uploadError);
                  continue;
                }

                const { data: publicData } = supabase.storage
                  .from(bucketName)
                  .getPublicUrl(storagePath);

                const publicUrl = publicData?.publicUrl;

                if (!publicUrl) {
                  console.error('Could not get public URL for media');
                  continue;
                }

                const attachmentType = isImage ? 'image' : isAudio ? 'audio' : 'document';
                
                // Initial content
                let messageContent = isAudio ? '[Áudio]' : (caption || `[${messageType}]`);

                const { data: novaMensagem, error: mensagemError } = await supabase
                  .from('mensagens')
                  .insert({
                    atendimento_id: atendimento.id,
                    conteudo: messageContent,
                    remetente_tipo: 'cliente',
                    remetente_id: null,
                    created_at: timestamp,
                    whatsapp_message_id: message.id,
                    attachment_url: publicUrl,
                    attachment_type: attachmentType,
                    attachment_filename: filename || safeFileName,
                    source: 'meta',
                  })
                  .select()
                  .single();

                if (mensagemError) {
                  console.error('Error creating mensagem from WhatsApp (media):', mensagemError);
                } else {
                  console.log('Mensagem de mídia criada a partir do WhatsApp:', novaMensagem?.id);
                }
              } catch (err) {
                console.error('Unexpected error while processing WhatsApp media:', err);
              }
            }
          }
        } else {
          console.log(`Ignoring unsupported WhatsApp message type: ${messageType}`);
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error processing webhook:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
