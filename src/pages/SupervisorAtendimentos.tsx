import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Users, Loader2, ChevronLeft, ChevronRight, User, Phone, Search, Tag, Clock, Inbox, CheckCircle, Building, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AtendimentoChatModal } from "@/components/supervisor/AtendimentoChatModal";
import { HierarchyFlow } from "@/components/supervisor/HierarchyFlow";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { differenceInHours } from "date-fns";
import { NaoAtribuidosCard } from "@/components/supervisor/NaoAtribuidosCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

interface Vendedor {
  id: string;
  nome: string;
  email: string;
  especialidade_marca?: string;
  status_online?: boolean;
}

interface Atendimento {
  id: string;
  marca_veiculo: string;
  modelo_veiculo: string | null;
  ano_veiculo: string | null;
  placa: string | null;
  resumo_necessidade: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  vendedor_fixo_id: string | null;
  number_type: 'principal' | 'pessoal' | null;
  clientes: {
    nome: string;
    telefone: string;
  } | null;
  mensagens: Array<{
    conteudo: string;
    created_at: string;
    remetente_tipo: string;
    read_at: string | null;
  }>;
}

export default function SupervisorAtendimentos() {
  const isMobile = useIsMobile();
  const [atendimentos, setAtendimentos] = useState<Atendimento[]>([]);
  const [vendedores, setVendedores] = useState<Vendedor[]>([]);
  const [vendedoresAtribuidos, setVendedoresAtribuidos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMarca, setSelectedMarca] = useState<string | null>(null);
  const [selectedVendedor, setSelectedVendedor] = useState<Vendedor | null>(null);
  const [selectedAtendimento, setSelectedAtendimento] = useState<Atendimento | null>(null);
  const [selectedNaoAtribuido, setSelectedNaoAtribuido] = useState<Atendimento | null>(null);
  const [activeTab, setActiveTab] = useState<string>("atribuidos");
  const [numberTypeTab, setNumberTypeTab] = useState<'principal' | 'pessoal' | 'all'>('all');
  
  // Estados para busca
  const [searchMarca, setSearchMarca] = useState("");
  const [searchVendedor, setSearchVendedor] = useState("");
  const [searchContato, setSearchContato] = useState("");
  
  // Carregar estado das colunas do localStorage
  const [collapsedColumns, setCollapsedColumns] = useState(() => {
    const saved = localStorage.getItem('supervisor-collapsed-columns');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return { marcas: false, vendedores: true, chat: true };
      }
    }
    return { marcas: false, vendedores: true, chat: true };
  });

  // Salvar estado das colunas no localStorage sempre que mudar
  useEffect(() => {
    localStorage.setItem('supervisor-collapsed-columns', JSON.stringify(collapsedColumns));
  }, [collapsedColumns]);

  const toggleColumn = (column: keyof typeof collapsedColumns) => {
    setCollapsedColumns(prev => {
      const newState = { ...prev };
      const isCurrentlyCollapsed = prev[column];
      
      // Em telas grandes, permitir múltiplas colunas abertas
      if (!isMobile) {
        if (isCurrentlyCollapsed) {
          // Abrindo uma coluna
          if (column === 'vendedores' && !selectedMarca) {
            return prev; // Não permite abrir vendedores sem marca selecionada
          }
          if (column === 'chat' && !selectedVendedor) {
            return prev; // Não permite abrir chat sem vendedor selecionado
          }
          
          newState[column] = false;
        } else {
          // Fechando uma coluna
          const openColumns = Object.values(prev).filter(v => !v).length;
          if (openColumns <= 1) {
            return prev; // Não permite fechar se é a única coluna aberta
          }
          
          newState[column] = true;
        }
        
        return newState;
      }
      
      // Em telas pequenas, permitir no máximo 2 colunas abertas
      if (isCurrentlyCollapsed) {
        // Abrindo uma coluna
        if (column === 'vendedores' && !selectedMarca) {
          return prev; // Não permite abrir vendedores sem marca selecionada
        }
        if (column === 'chat' && !selectedVendedor) {
          return prev; // Não permite abrir chat sem vendedor selecionado
        }
        
        // Contar quantas colunas já estão abertas
        const currentOpenCount = Object.values(prev).filter(v => !v).length;
        
        if (currentOpenCount >= 2) {
          // Já tem 2 abertas, então fechar a primeira (da esquerda) ao abrir uma nova
          const hierarchy: (keyof typeof collapsedColumns)[] = ['marcas', 'vendedores', 'chat'];
          const openColumns = hierarchy.filter(col => !prev[col]);
          
          // Fechar a primeira coluna aberta (mais à esquerda)
          if (openColumns.length > 0) {
            newState[openColumns[0]] = true;
          }
        }
        
        newState[column] = false;
      } else {
        // Fechando uma coluna - não permite fechar se é a única coluna aberta
        const openColumns = Object.values(prev).filter(v => !v).length;
        if (openColumns <= 1) {
          return prev;
        }
        
        newState[column] = true;
      }
      
      return newState;
    });
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Realtime subscription for atendimentos (INSERT, UPDATE, DELETE)
  useEffect(() => {
    const channel = supabase
      .channel('atendimentos-realtime-supervisor')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'atendimentos'
        },
        (payload) => {
          console.log('Atendimento alterado:', payload);
          // Refetch data on any change
          fetchAtendimentos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Realtime subscription for mensagens
  useEffect(() => {
    const channel = supabase
      .channel('mensagens-realtime-supervisor')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'mensagens'
        },
        (payload) => {
          console.log('Mensagem alterada:', payload);
          fetchAtendimentos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Realtime subscription for vendedor status updates
  useEffect(() => {
    const channel = supabase
      .channel('config-vendedores-changes-atendimentos')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'config_vendedores'
        },
        (payload) => {
          console.log('Status vendedor atualizado:', payload);
          
          // Update the vendedores list with new status
          setVendedores(prev => prev.map(v => {
            if (v.id === payload.new.usuario_id) {
              return {
                ...v,
                status_online: payload.new.status_online
              };
            }
            return v;
          }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([
      fetchSupervisorVendedores(),
      fetchAtendimentos(),
      fetchVendedores()
    ]);
    setLoading(false);
    
    // Atualizar atendimentos que podem não ter number_type definido
    updateMissingNumberTypes();
  };
  
  // Função para atualizar atendimentos sem number_type
  const updateMissingNumberTypes = async () => {
    try {
      // Buscar TODOS os atendimentos para verificar e atualizar os que precisam
      const { data: todosAtendimentos, error: fetchError } = await supabase
        .from('atendimentos')
        .select('id, whatsapp_number_id, vendedor_fixo_id, source, evolution_instance_name, number_type')
        .neq('status', 'encerrado');
      
      if (fetchError) {
        console.error('[SupervisorAtendimentos] Erro ao buscar atendimentos:', fetchError);
        return;
      }
      
      if (!todosAtendimentos || todosAtendimentos.length === 0) {
        return;
      }
      
      console.log('[SupervisorAtendimentos] Verificando atendimentos para atualizar number_type:', todosAtendimentos.length);
      
      // Filtrar atendimentos que precisam ser atualizados (sem tipo ou tipo incorreto)
      const atendimentosParaAtualizar: Array<typeof todosAtendimentos[0] & { _novoNumberType?: 'principal' | 'pessoal' }> = [];
      
      console.log('[SupervisorAtendimentos] Analisando atendimentos:', todosAtendimentos.map(a => ({
        id: a.id,
        vendedor_fixo_id: a.vendedor_fixo_id,
        number_type: a.number_type,
        whatsapp_number_id: a.whatsapp_number_id,
        source: a.source
      })));
      
      for (const atendimento of todosAtendimentos) {
        let precisaAtualizar = false;
        let novoNumberType: 'principal' | 'pessoal' | null = null;
        
        const atendimentoCompleto = atendimento as any;
        const evolutionInstanceName = atendimentoCompleto.evolution_instance_name;
        const source = atendimentoCompleto.source;
        
        console.log(`[SupervisorAtendimentos] Verificando atendimento ${atendimento.id}:`, {
          vendedor_fixo_id: atendimento.vendedor_fixo_id,
          number_type: atendimento.number_type,
          whatsapp_number_id: atendimento.whatsapp_number_id,
          source: source,
          evolution_instance_name: evolutionInstanceName
        });
        
        // Se não tem number_type, precisa atualizar
        if (!atendimento.number_type) {
          precisaAtualizar = true;
          console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} não tem number_type`);
        }
        // Se tem evolution_instance_name, verificar se corresponde a um número pessoal na tabela
        else if (evolutionInstanceName && atendimento.number_type !== 'pessoal') {
          console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} tem evolution_instance_name (${evolutionInstanceName}). Verificando se é número pessoal...`);
          
          // Verificar se há um número pessoal com esta instância na tabela whatsapp_numbers
          const { data: numberWithInstance, error: instanceError } = await supabase
            .from('whatsapp_numbers')
            .select('id, name, number_type, vendedor_id, api_type, evolution_instance_name')
            .eq('evolution_instance_name', evolutionInstanceName)
            .eq('number_type', 'pessoal')
            .eq('is_active', true)
            .maybeSingle();
          
          if (instanceError) {
            console.error(`[SupervisorAtendimentos] Erro ao buscar número por instância:`, instanceError);
          }
          
          if (numberWithInstance) {
            precisaAtualizar = true;
            novoNumberType = 'pessoal';
            console.log(`[SupervisorAtendimentos] ✅ Atendimento ${atendimento.id} deve ser atualizado para 'pessoal' (encontrado número pessoal com instância ${evolutionInstanceName}):`, numberWithInstance);
            
            // Se o atendimento não tem vendedor_fixo_id mas o número pessoal tem vendedor_id, atualizar também
            if (!atendimento.vendedor_fixo_id && numberWithInstance.vendedor_id) {
              console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} também precisa ter vendedor_fixo_id atualizado para ${numberWithInstance.vendedor_id}`);
            }
          } else {
            console.log(`[SupervisorAtendimentos] Não encontrou número pessoal com instância ${evolutionInstanceName}`);
          }
        }
        // Se tem vendedor_fixo_id mas não é pessoal, verificar se deveria ser pessoal
        // A lógica correta é: verificar diretamente na tabela whatsapp_numbers se há um número pessoal
        // vinculado a este vendedor, independentemente de ser Evolution ou Meta API
        else if (atendimento.vendedor_fixo_id && atendimento.number_type !== 'pessoal') {
          console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} tem vendedor_fixo_id (${atendimento.vendedor_fixo_id}) mas não é pessoal. Verificando se vendedor tem número pessoal na tabela whatsapp_numbers...`);
          
          // Verificar diretamente na tabela whatsapp_numbers se há um número pessoal vinculado a este vendedor
          // Isso é independente de ser Evolution ou Meta API, o importante é verificar a vinculação na tabela
          const { data: personalNumbers, error: personalError } = await supabase
            .from('whatsapp_numbers')
            .select('id, name, number_type, vendedor_id, api_type, evolution_instance_name, phone_number_id, phone_display')
            .eq('vendedor_id', atendimento.vendedor_fixo_id)
            .eq('number_type', 'pessoal')
            .eq('is_active', true);
          
          if (personalError) {
            console.error(`[SupervisorAtendimentos] Erro ao buscar números pessoais para vendedor ${atendimento.vendedor_fixo_id}:`, personalError);
          }
          
          console.log(`[SupervisorAtendimentos] Números pessoais encontrados para vendedor ${atendimento.vendedor_fixo_id}:`, personalNumbers);
          
          if (personalNumbers && personalNumbers.length > 0) {
            precisaAtualizar = true;
            novoNumberType = 'pessoal';
            console.log(`[SupervisorAtendimentos] ✅ Atendimento ${atendimento.id} deve ser atualizado para 'pessoal' (vendedor tem ${personalNumbers.length} número(s) pessoal(is) configurado(s):`, personalNumbers.map(n => ({ id: n.id, name: n.name, api_type: n.api_type, phone: n.phone_display || n.phone_number_id || n.evolution_instance_name })));
          } else {
            console.log(`[SupervisorAtendimentos] ⚠️ Atendimento ${atendimento.id} tem vendedor_fixo_id (${atendimento.vendedor_fixo_id}) mas vendedor não tem número pessoal configurado na tabela whatsapp_numbers`);
            console.log(`[SupervisorAtendimentos] Detalhes do atendimento:`, {
              id: atendimento.id,
              vendedor_fixo_id: atendimento.vendedor_fixo_id,
              number_type: atendimento.number_type,
              source: (atendimento as any).source,
              whatsapp_number_id: atendimento.whatsapp_number_id
            });
          }
        }
        
        if (precisaAtualizar) {
          atendimentosParaAtualizar.push({ ...atendimento, _novoNumberType: novoNumberType } as any);
        }
      }
      
      if (atendimentosParaAtualizar.length === 0) {
        console.log('[SupervisorAtendimentos] Nenhum atendimento precisa ser atualizado');
        return;
      }
      
      console.log('[SupervisorAtendimentos] Atendimentos que precisam ser atualizados:', atendimentosParaAtualizar.length);
      
      // Para cada atendimento, tentar determinar o number_type
      for (const atendimento of atendimentosParaAtualizar) {
        let numberType: 'principal' | 'pessoal' | null = (atendimento as any)._novoNumberType || null;
        
        console.log(`[SupervisorAtendimentos] Processando atualização do atendimento ${atendimento.id}:`, {
          vendedor_fixo_id: atendimento.vendedor_fixo_id,
          number_type_atual: atendimento.number_type,
          novoNumberType_determinado: numberType
        });
        
        // Se já foi determinado na filtragem, usar esse valor
        if (numberType) {
          console.log(`[SupervisorAtendimentos] Usando número tipo determinado na filtragem: ${numberType}`);
          // Já temos o tipo, só atualizar
        } else {
          // Se tem whatsapp_number_id, buscar na tabela whatsapp_numbers
          if (atendimento.whatsapp_number_id) {
            const { data: numberConfig } = await supabase
              .from('whatsapp_numbers')
              .select('number_type')
              .eq('id', atendimento.whatsapp_number_id)
              .maybeSingle();
            
            if (numberConfig) {
              numberType = numberConfig.number_type as 'principal' | 'pessoal';
            }
          }
          
          // Se ainda não tem tipo e tem vendedor_fixo_id, verificar se é número pessoal
          if (!numberType && atendimento.vendedor_fixo_id) {
            const { data: personalNumber } = await supabase
              .from('whatsapp_numbers')
              .select('number_type, id')
              .eq('vendedor_id', atendimento.vendedor_fixo_id)
              .eq('number_type', 'pessoal')
              .eq('is_active', true)
              .limit(1)
              .maybeSingle();
            
            if (personalNumber) {
              numberType = 'pessoal';
              console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} identificado como pessoal pelo vendedor_id`);
            }
          }
          
          // Se ainda não tem tipo, verificar pelo evolution_instance_name
          if (!numberType && atendimento.evolution_instance_name) {
            const { data: evolutionNumber } = await supabase
              .from('whatsapp_numbers')
              .select('number_type')
              .eq('evolution_instance_name', atendimento.evolution_instance_name)
              .eq('is_active', true)
              .limit(1)
              .maybeSingle();
            
            if (evolutionNumber) {
              numberType = evolutionNumber.number_type as 'principal' | 'pessoal';
            }
          }
          
          // Se ainda não tem tipo, assumir principal (padrão)
          if (!numberType) {
            numberType = 'principal';
          }
        }
        
        // Preparar dados de atualização
        const updateData: any = { number_type: numberType };
        const atendimentoCompleto = atendimento as any;
        const evolutionInstanceName = atendimentoCompleto.evolution_instance_name;
        const source = atendimentoCompleto.source;
        
        // Se o atendimento é pessoal mas não tem vendedor_fixo_id, buscar do número configurado na tabela
        if (numberType === 'pessoal' && !atendimento.vendedor_fixo_id) {
          let personalNumber = null;
          
          // Se tem evolution_instance_name, buscar por instância (Evolution API)
          if (evolutionInstanceName && source === 'evolution') {
            const { data } = await supabase
              .from('whatsapp_numbers')
              .select('vendedor_id')
              .eq('evolution_instance_name', evolutionInstanceName)
              .eq('number_type', 'pessoal')
              .eq('is_active', true)
              .maybeSingle();
            
            personalNumber = data;
          }
          // Se tem whatsapp_number_id, buscar por ID (Meta API)
          else if (atendimento.whatsapp_number_id) {
            const { data } = await supabase
              .from('whatsapp_numbers')
              .select('vendedor_id')
              .eq('id', atendimento.whatsapp_number_id)
              .eq('number_type', 'pessoal')
              .eq('is_active', true)
              .maybeSingle();
            
            personalNumber = data;
          }
          
          if (personalNumber?.vendedor_id) {
            updateData.vendedor_fixo_id = personalNumber.vendedor_id;
            console.log(`[SupervisorAtendimentos] Atendimento ${atendimento.id} terá vendedor_fixo_id atualizado para ${personalNumber.vendedor_id} (vindo do número pessoal configurado)`);
          }
        }
        
        // Atualizar o atendimento
        const { error: updateError } = await supabase
          .from('atendimentos')
          .update(updateData)
          .eq('id', atendimento.id);
        
        if (updateError) {
          console.error(`[SupervisorAtendimentos] Erro ao atualizar atendimento ${atendimento.id}:`, updateError);
        } else {
          console.log(`[SupervisorAtendimentos] ✅ Atendimento ${atendimento.id} atualizado:`, updateData, `(era: number_type=${atendimento.number_type}, vendedor_fixo_id=${atendimento.vendedor_fixo_id})`);
        }
      }
      
      // Recarregar atendimentos após atualização
      if (atendimentosParaAtualizar.length > 0) {
        console.log('[SupervisorAtendimentos] Recarregando atendimentos após atualização...');
        setTimeout(() => {
          fetchAtendimentos();
        }, 1000);
      }
    } catch (error) {
      console.error('[SupervisorAtendimentos] Erro ao atualizar number_types:', error);
    }
  };

  const fetchSupervisorVendedores = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get supervisor's usuario id
      const { data: usuarioData } = await supabase
        .from('usuarios')
        .select('id')
        .eq('user_id', user.id)
        .single();

      if (!usuarioData) return;

      // Get assigned vendedores
      const { data: assignments, error } = await supabase
        .from('vendedor_supervisor')
        .select('vendedor_id')
        .eq('supervisor_id', usuarioData.id);

      if (error) {
        console.error('Error fetching assigned vendedores:', error);
        return;
      }

      const vendedorIds = assignments?.map(a => a.vendedor_id) || [];
      setVendedoresAtribuidos(vendedorIds);
      
      // Debug: Log vendedores atribuídos
      console.log('[SupervisorAtendimentos] Vendedores atribuídos ao supervisor:', vendedorIds);
    } catch (error) {
      console.error('Error in fetchSupervisorVendedores:', error);
    }
  };

  const fetchAtendimentos = async () => {
    try {
      // Primeiro, obter os vendedores atribuídos a este supervisor
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setAtendimentos([]);
        return;
      }

      const { data: usuarioData } = await supabase
        .from('usuarios')
        .select('id')
        .eq('user_id', user.id)
        .single();

      if (!usuarioData) {
        setAtendimentos([]);
        return;
      }

      const { data: assignments } = await supabase
        .from('vendedor_supervisor')
        .select('vendedor_id')
        .eq('supervisor_id', usuarioData.id);

      const vendedorIds = assignments?.map(a => a.vendedor_id) || [];
      
      if (vendedorIds.length === 0) {
        setAtendimentos([]);
        console.log('[SupervisorAtendimentos] Supervisor não tem vendedores atribuídos');
        return;
      }

      // Buscar atendimentos que:
      // 1. Não estão encerrados
      // 2. Têm vendedor_fixo_id dos vendedores atribuídos a este supervisor
      // 3. Incluem informações de clientes e mensagens
      const { data, error } = await supabase
        .from("atendimentos")
        .select(`
          *,
          clientes (nome, telefone),
          mensagens (conteudo, created_at, remetente_tipo, read_at)
        `)
        .neq('status', 'encerrado')
        .not('vendedor_fixo_id', 'is', null)
        .in('vendedor_fixo_id', vendedorIds)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching atendimentos:", error);
        setAtendimentos([]);
      } else {
        setAtendimentos(data || []);
        
        // Debug: Log todos os atendimentos e seus tipos
        const allAtendimentos = data || [];
        console.log('[SupervisorAtendimentos] Total de atendimentos carregados:', allAtendimentos.length);
        
        const pessoais = allAtendimentos.filter(a => a.number_type === 'pessoal');
        const principais = allAtendimentos.filter(a => a.number_type === 'principal');
        const semTipo = allAtendimentos.filter(a => !a.number_type || a.number_type === null);
        
        console.log('[SupervisorAtendimentos] Atendimentos por tipo:', {
          pessoais: pessoais.length,
          principais: principais.length,
          semTipo: semTipo.length
        });
        
        // Log detalhado de TODOS os atendimentos
        console.log('[SupervisorAtendimentos] Detalhes de TODOS os atendimentos:', allAtendimentos.map(a => ({
          id: a.id,
          vendedor_fixo_id: a.vendedor_fixo_id,
          number_type: a.number_type,
          source: (a as any).source,
          cliente: a.clientes?.nome,
          whatsapp_number_id: (a as any).whatsapp_number_id,
          evolution_instance_name: (a as any).evolution_instance_name
        })));
      }
    } catch (error) {
      console.error('[SupervisorAtendimentos] Erro ao buscar atendimentos:', error);
      setAtendimentos([]);
    }
  };

  const fetchVendedores = async () => {
    const { data, error } = await supabase
      .from("usuarios")
      .select(`
        id,
        nome,
        email,
        config_vendedores (especialidade_marca, status_online)
      `)
      .eq("role", "vendedor");

    if (error) {
      console.error("Error fetching vendedores:", error);
    } else {
      const allVendedores = data?.map((v: any) => ({
        id: v.id,
        nome: v.nome,
        email: v.email,
        especialidade_marca: v.config_vendedores?.[0]?.especialidade_marca,
        status_online: v.config_vendedores?.[0]?.status_online || false,
      })) || [];
      
      setVendedores(allVendedores);
    }
  };

  const vendedoresFiltrados = vendedores.filter(v => 
    vendedoresAtribuidos.includes(v.id)
  );

  // Atendimentos não atribuídos - TEMPORARIAMENTE DESABILITADO
  // Por enquanto, nenhuma conversa deve aparecer em "Não Atribuídos"
  const atendimentosNaoAtribuidos: Atendimento[] = [];

  // Atendimentos atribuídos filtrados por number_type
  // Inclui TODOS os atendimentos atribuídos aos vendedores do supervisor
  // Números pessoais já vêm com vendedor_fixo_id definido, então aparecem automaticamente
  const atendimentosAtribuidos = atendimentos.filter(a => {
    // Deve ter vendedor atribuído
    if (!a.vendedor_fixo_id) {
      if (a.number_type === 'pessoal') {
        console.warn('[SupervisorAtendimentos] Atendimento pessoal sem vendedor_fixo_id:', a.id);
      }
      return false;
    }
    
    // Deve ser um vendedor atribuído a este supervisor
    if (!vendedoresAtribuidos.includes(a.vendedor_fixo_id)) {
      if (a.number_type === 'pessoal') {
        console.warn('[SupervisorAtendimentos] Atendimento pessoal com vendedor não atribuído ao supervisor:', {
          atendimentoId: a.id,
          vendedorId: a.vendedor_fixo_id,
          vendedoresAtribuidos
        });
      }
      return false;
    }
    
    // Se está na aba "all", mostrar todos
    if (numberTypeTab === 'all') return true;
    
    // Se está em uma aba específica, filtrar por number_type
    // IMPORTANTE: Números pessoais devem aparecer na aba "pessoal"
    // Números principais devem aparecer na aba "principal"
    const matchesType = a.number_type === numberTypeTab;
    
    // Debug para números pessoais
    if (a.number_type === 'pessoal') {
      console.log('[SupervisorAtendimentos] Verificando atendimento pessoal:', {
        id: a.id,
        vendedor_fixo_id: a.vendedor_fixo_id,
        number_type: a.number_type,
        numberTypeTab,
        matchesType,
        vendedorInList: vendedoresAtribuidos.includes(a.vendedor_fixo_id),
        willInclude: matchesType && vendedoresAtribuidos.includes(a.vendedor_fixo_id)
      });
    }
    
    return matchesType;
  });
  
  // Debug final
  if (numberTypeTab === 'pessoal') {
    console.log('[SupervisorAtendimentos] Resultado final - atendimentos pessoais filtrados:', {
      totalAtendimentos: atendimentos.length,
      totalPessoais: atendimentos.filter(a => a.number_type === 'pessoal').length,
      vendedoresAtribuidos,
      atendimentosAtribuidosCount: atendimentosAtribuidos.length,
      atendimentosAtribuidos: atendimentosAtribuidos.map(a => ({
        id: a.id,
        vendedor_fixo_id: a.vendedor_fixo_id,
        number_type: a.number_type
      }))
    });
  }

  // Contadores para as abas
  const totalAtribuidos = atendimentos.filter(a => 
    a.vendedor_fixo_id && vendedoresAtribuidos.includes(a.vendedor_fixo_id)
  ).length;
  const totalPrincipal = atendimentos.filter(a => 
    a.vendedor_fixo_id && vendedoresAtribuidos.includes(a.vendedor_fixo_id) && a.number_type === 'principal'
  ).length;
  const totalPessoal = atendimentos.filter(a => 
    a.vendedor_fixo_id && vendedoresAtribuidos.includes(a.vendedor_fixo_id) && a.number_type === 'pessoal'
  ).length;

  // Fetch atendimentos do vendedor selecionado para mostrar no card de contato
  // Filtrar por number_type se uma aba específica estiver selecionada
  const atendimentosDoVendedor = selectedVendedor 
    ? atendimentos.filter(a => {
        if (a.vendedor_fixo_id !== selectedVendedor.id) return false;
        if (numberTypeTab === 'all') return true;
        return a.number_type === numberTypeTab;
      })
    : [];

  // Calcular mensagens não lidas por vendedor (considerando filtro de number_type)
  const getUnreadCountForVendedor = (vendedorId: string) => {
    const vendedorAtendimentos = atendimentos.filter(a => {
      if (a.vendedor_fixo_id !== vendedorId) return false;
      if (numberTypeTab === 'all') return true;
      return a.number_type === numberTypeTab;
    });
    return vendedorAtendimentos.reduce((total, atendimento) => {
      const unreadInAtendimento = atendimento.mensagens.filter(
        msg => msg.remetente_tipo === 'cliente' && !msg.read_at
      ).length;
      return total + unreadInAtendimento;
    }, 0);
  };

  // Calcular mensagens não lidas por atendimento
  const getUnreadCountForAtendimento = (atendimento: Atendimento) => {
    return atendimento.mensagens.filter(
      msg => msg.remetente_tipo === 'cliente' && !msg.read_at
    ).length;
  };

  // Verificar se a janela de 24h expirou para um atendimento
  const isWindowExpiredForAtendimento = (atendimento: Atendimento) => {
    const clientMessages = atendimento.mensagens.filter(
      msg => msg.remetente_tipo === 'cliente'
    );
    
    if (clientMessages.length === 0) return true;
    
    // Pegar a última mensagem do cliente
    const sortedMessages = [...clientMessages].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    
    const lastClientMessage = sortedMessages[0];
    const hoursSince = differenceInHours(new Date(), new Date(lastClientMessage.created_at));
    
    return hoursSince >= 24;
  };

  // Filtrar marcas com busca
  const marcasFiltradas = Array.from(
    new Set(
      vendedoresFiltrados
        .map(v => v.especialidade_marca)
        .filter(Boolean)
    )
  ).sort().filter(marca => 
    marca?.toLowerCase().includes(searchMarca.toLowerCase())
  );

  // Filtrar vendedores com busca
  const vendedoresFiltradosPorBusca = vendedoresFiltrados
    .filter(v => v.especialidade_marca === selectedMarca)
    .filter(v => 
      v.nome.toLowerCase().includes(searchVendedor.toLowerCase()) ||
      v.email.toLowerCase().includes(searchVendedor.toLowerCase())
    );

  // Calcular largura das colunas
  const getColumnStyle = (column: keyof typeof collapsedColumns) => {
    if (collapsedColumns[column]) {
      return { width: '60px', minWidth: '60px', flexShrink: 0 };
    }
    
    // Marcas: max 280px
    if (column === 'marcas') {
      return { 
        width: '280px',
        maxWidth: '280px',
        minWidth: '280px',
        flexShrink: 0
      };
    }
    
    // Vendedores: max 320px
    if (column === 'vendedores') {
      return { 
        width: '320px',
        maxWidth: '320px',
        minWidth: '320px',
        flexShrink: 0
      };
    }
    
    // Chat: ocupa o resto do espaço
    return { 
      flex: 1, 
      minWidth: 0
    };
  };

  return (
    <MainLayout>
      <div className="h-[calc(100vh-100px)] flex flex-col">
        {/* Tabs para alternar entre Atribuídos e Não Atribuídos */}
        <div className="flex flex-col flex-1 min-h-0">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
            <TabsList className="grid w-full max-w-md grid-cols-2 mb-4 shrink-0">
              <TabsTrigger value="atribuidos" className="gap-2">
                <Users className="h-4 w-4" />
                Atribuídos
              </TabsTrigger>
              <TabsTrigger value="nao-atribuidos" className="gap-2 relative">
                <Inbox className="h-4 w-4" />
                Não Atribuídos
                {atendimentosNaoAtribuidos.length > 0 && (
                  <Badge className="ml-1 bg-amber-500 text-white text-xs px-1.5 py-0.5 min-w-[20px]">
                    {atendimentosNaoAtribuidos.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            {/* Tab Atribuídos */}
            {activeTab === 'atribuidos' && (
            <TabsContent value="atribuidos" className="flex-1 min-h-0 !mt-0 flex flex-col">
            {/* Abas para separar Principal/Pessoal */}
            <div className="mb-4 shrink-0">
              <Tabs value={numberTypeTab} onValueChange={(v) => setNumberTypeTab(v as 'principal' | 'pessoal' | 'all')}>
                <TabsList className="grid w-full max-w-lg grid-cols-3">
                  <TabsTrigger value="all" className="gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Todos
                    <Badge variant="secondary" className="ml-1 text-xs">
                      {totalAtribuidos}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="principal" className="gap-2">
                    <Building className="h-4 w-4" />
                    Principal
                    <Badge variant="secondary" className="ml-1 text-xs">
                      {totalPrincipal}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="pessoal" className="gap-2">
                    <Smartphone className="h-4 w-4" />
                    Pessoal
                    <Badge variant="secondary" className="ml-1 text-xs">
                      {totalPessoal}
                    </Badge>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {/* Hierarquia Visual com Setas */}
            <HierarchyFlow
              selectedMarca={selectedMarca}
              selectedVendedor={selectedVendedor}
              selectedCliente={selectedAtendimento?.clientes ? { nome: selectedAtendimento.clientes.nome } : null}
              onMarcaClick={() => {
                setSelectedMarca(null);
                setSelectedVendedor(null);
                setSelectedAtendimento(null);
                setCollapsedColumns({ marcas: false, vendedores: true, chat: true });
              }}
              onVendedorClick={() => {
                setSelectedAtendimento(null);
                setCollapsedColumns(prev => ({ ...prev, chat: true }));
              }}
            />

            {loading ? (
              <Card className="mt-4 flex-1">
                <CardContent className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </CardContent>
              </Card>
            ) : (
              <div className="flex gap-4 w-full mt-4 flex-1 min-h-0" style={{ height: 'calc(100vh - 280px)' }}>
            {/* Column 1: Marcas */}
            <Card style={getColumnStyle('marcas')} className="transition-all duration-500 ease-in-out h-full flex flex-col bg-gradient-to-br from-card via-card to-muted/30 border-2 border-border/50 shadow-xl hover:shadow-2xl hover:border-primary/30">
              {collapsedColumns.marcas ? (
                <div className="flex flex-col items-center justify-start h-full py-4 gap-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleColumn('marcas')}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Tag className="h-5 w-5 text-muted-foreground" />
                  <div className="writing-mode-vertical-rl rotate-180 text-sm font-medium text-muted-foreground whitespace-nowrap">
                    Marcas
                  </div>
                </div>
              ) : (
                <>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 bg-gradient-to-r from-primary/5 to-transparent border-b">
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <Tag className="h-5 w-5 text-primary" />
                      Marcas
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleColumn('marcas')}
                      className="h-8 w-8 p-0 hover:bg-primary/10"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="p-4 pb-2">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-primary" />
                        <Input
                          placeholder="Buscar marca..."
                          value={searchMarca}
                          onChange={(e) => setSearchMarca(e.target.value)}
                          className="pl-9 border-primary/20 focus:border-primary bg-background/50 backdrop-blur-sm"
                        />
                      </div>
                    </div>
                    <ScrollArea className="flex-1" style={{ maxHeight: 'calc(100vh - 200px)' }}>
                      <div className="space-y-1 p-4 pt-2">
                        {marcasFiltradas.length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-8">
                            {searchMarca ? 'Nenhuma marca encontrada' : 'Nenhuma marca cadastrada'}
                          </p>
                        ) : (
                          marcasFiltradas.map((marca) => (
                            <button
                              key={marca}
                              data-marca={marca}
                              onClick={() => {
                                setSelectedMarca(marca || null);
                                setSelectedVendedor(null);
                                setSelectedAtendimento(null);
                                setCollapsedColumns(prev => ({
                                  ...prev,
                                  vendedores: false
                                }));
                              }}
                              className={`w-full text-left px-4 py-4 rounded-xl transition-all duration-300 transform hover:scale-105 ${
                                selectedMarca === marca
                                  ? 'bg-gradient-to-r from-primary to-primary/80 text-primary-foreground shadow-lg shadow-primary/30'
                                  : 'bg-gradient-to-r from-muted/50 to-muted/30 hover:from-muted hover:to-muted/50 border border-border/50'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                                  selectedMarca === marca ? 'bg-white/20' : 'bg-primary/10'
                                }`}>
                                  <Tag className={`h-5 w-5 ${selectedMarca === marca ? 'text-white' : 'text-primary'}`} />
                                </div>
                                <div className="flex-1">
                                  <div className="font-bold text-base">{marca}</div>
                                  <div className={`text-sm mt-1 flex items-center gap-1 ${
                                    selectedMarca === marca ? 'text-primary-foreground/80' : 'text-muted-foreground'
                                  }`}>
                                    <Users className="h-3 w-3" />
                                    {vendedoresFiltrados.filter(v => v.especialidade_marca === marca).length} vendedor(es)
                                  </div>
                                </div>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </>
              )}
            </Card>

            {/* Column 2: Vendedores */}
            <Card style={getColumnStyle('vendedores')} className="transition-all duration-500 ease-in-out h-full flex flex-col bg-gradient-to-br from-card via-card to-muted/30 border-2 border-border/50 shadow-xl hover:shadow-2xl hover:border-primary/30">
              {collapsedColumns.vendedores ? (
                <div className="flex flex-col items-center justify-start h-full py-4 gap-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleColumn('vendedores')}
                    disabled={!selectedMarca}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Users className="h-5 w-5 text-muted-foreground" />
                  <div className="writing-mode-vertical-rl rotate-180 text-sm font-medium text-muted-foreground whitespace-nowrap">
                    Vendedores
                  </div>
                </div>
              ) : (
                <>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 bg-gradient-to-r from-primary/5 to-transparent border-b">
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary" />
                      Vendedores
                      {selectedMarca && <span className="text-sm font-normal text-muted-foreground">- {selectedMarca}</span>}
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleColumn('vendedores')}
                      className="h-8 w-8 p-0 hover:bg-primary/10"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    {!selectedMarca ? (
                      <div className="flex flex-col items-center justify-center h-[600px] py-20">
                        <Users className="h-12 w-12 text-muted-foreground/40 mb-3" />
                        <p className="text-sm text-muted-foreground">
                          Selecione uma marca
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="p-4 pb-2">
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-primary" />
                            <Input
                              placeholder="Buscar vendedor..."
                              value={searchVendedor}
                              onChange={(e) => setSearchVendedor(e.target.value)}
                              className="pl-9 border-primary/20 focus:border-primary bg-background/50 backdrop-blur-sm"
                            />
                          </div>
                        </div>
                        <ScrollArea className="flex-1" style={{ maxHeight: 'calc(100vh - 200px)' }}>
                          <div className="space-y-1 p-4 pt-2">
                            {vendedoresFiltradosPorBusca.length === 0 ? (
                              <p className="text-sm text-muted-foreground text-center py-8">
                                {searchVendedor ? 'Nenhum vendedor encontrado' : 'Nenhum vendedor cadastrado'}
                              </p>
                            ) : (
                              vendedoresFiltradosPorBusca.map((vendedor) => {
                                const unreadCount = getUnreadCountForVendedor(vendedor.id);
                                return (
                                  <button
                                    key={vendedor.id}
                                    data-vendedor-id={vendedor.id}
                                    data-vendedor-marca={vendedor.especialidade_marca}
                                    onClick={() => {
                                      setSelectedVendedor(vendedor);
                                      setSelectedAtendimento(null);
                                      setCollapsedColumns(prev => ({
                                        ...prev,
                                        chat: false
                                      }));
                                    }}
                                    className={`w-full text-left px-4 py-4 rounded-xl transition-all duration-300 transform hover:scale-105 relative overflow-hidden ${
                                      selectedVendedor?.id === vendedor.id
                                        ? 'bg-gradient-to-r from-primary to-primary/80 text-primary-foreground shadow-lg shadow-primary/30'
                                        : 'bg-gradient-to-r from-muted/50 to-muted/30 hover:from-muted hover:to-muted/50 border border-border/50'
                                    }`}
                                  >
                                    {unreadCount > 0 && (
                                      <div className="absolute top-2 right-2 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-full h-6 w-6 flex items-center justify-center text-xs font-bold animate-pulse shadow-lg shadow-red-500/50">
                                        {unreadCount}
                                      </div>
                                    )}
                                    <div className="flex items-center gap-3">
                                      <div className={`relative h-12 w-12 rounded-full flex items-center justify-center ${
                                        selectedVendedor?.id === vendedor.id ? 'bg-white/20' : 'bg-primary/10'
                                      }`}>
                                        <User className={`h-6 w-6 ${selectedVendedor?.id === vendedor.id ? 'text-white' : 'text-primary'}`} />
                                        <div className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 ${
                                          selectedVendedor?.id === vendedor.id ? 'border-white' : 'border-card'
                                        } ${vendedor.status_online ? 'bg-green-500' : 'bg-gray-400'}`} />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="font-bold text-base truncate">{vendedor.nome}</div>
                                        <div className={`text-sm mt-1 truncate ${
                                          selectedVendedor?.id === vendedor.id ? 'text-primary-foreground/80' : 'text-muted-foreground'
                                        }`}>
                                          {vendedor.email}
                                        </div>
                                      </div>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </ScrollArea>
                      </>
                    )}
                  </CardContent>
                </>
              )}
            </Card>

          {/* Column 3: Chat ao Vivo */}
          <Card style={getColumnStyle('chat')} className="transition-all duration-500 ease-in-out h-full flex flex-col bg-gradient-to-br from-card via-card to-muted/30 border-2 border-border/50 shadow-xl hover:shadow-2xl hover:border-primary/30">
            {collapsedColumns.chat ? (
              <div className="flex flex-col items-center justify-start h-full py-4 gap-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleColumn('chat')}
                  disabled={!selectedVendedor}
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <MessageSquare className="h-5 w-5 text-muted-foreground" />
                <div className="writing-mode-vertical-rl rotate-180 text-sm font-medium text-muted-foreground whitespace-nowrap">
                  Chat ao Vivo
                </div>
              </div>
            ) : (
              <>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 bg-gradient-to-r from-primary/5 to-transparent border-b">
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-primary" />
                    Chat ao Vivo
                    {selectedVendedor && <span className="text-sm font-normal text-muted-foreground">- {selectedVendedor.nome}</span>}
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleColumn('chat')}
                    className="h-8 w-8 p-0 hover:bg-primary/10"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </CardHeader>
                <CardContent className="p-0 flex-1 flex flex-col min-h-0 overflow-hidden">
                  {!selectedVendedor ? (
                    <div className="flex flex-col items-center justify-center flex-1">
                      <MessageSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">
                        Selecione um vendedor
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-0 flex-1 min-h-0 overflow-hidden">
                      {/* Lista de Conversas */}
                      <div className="border-r bg-gradient-to-b from-muted/20 to-transparent min-h-0 flex flex-col overflow-hidden">
                        <div className="p-3 border-b bg-gradient-to-r from-primary/5 to-transparent shrink-0 space-y-2">
                          <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                            <MessageSquare className="h-4 w-4 text-primary" />
                            Conversas ({atendimentosDoVendedor.length})
                          </h3>
                          <div className="relative">
                            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                              placeholder="Buscar contato ou mensagem..."
                              value={searchContato}
                              onChange={(e) => setSearchContato(e.target.value)}
                              className="pl-8 h-8 text-xs"
                            />
                          </div>
                        </div>
                        <ScrollArea className="flex-1 min-h-0">
                          {atendimentosDoVendedor.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full px-3 py-8 text-muted-foreground">
                              <MessageSquare className="h-8 w-8 mb-2 opacity-50" />
                              <p className="text-xs">Nenhum atendimento</p>
                            </div>
                          ) : (
                            <div className="space-y-1.5 px-2 py-2">
                              {atendimentosDoVendedor
                                .filter((atendimento) => {
                                  if (!searchContato) return true;
                                  const searchLower = searchContato.toLowerCase();
                                  const nomeMatch = atendimento.clientes?.nome?.toLowerCase().includes(searchLower);
                                  const telefoneMatch = atendimento.clientes?.telefone?.includes(searchContato);
                                  const veiculoMatch = `${atendimento.marca_veiculo} ${atendimento.modelo_veiculo}`.toLowerCase().includes(searchLower);
                                  const mensagensMatch = atendimento.mensagens?.some(m => 
                                    m.conteudo.toLowerCase().includes(searchLower)
                                  );
                                  return nomeMatch || telefoneMatch || veiculoMatch || mensagensMatch;
                                })
                                .sort((a, b) => {
                                  const lastMsgA = a.mensagens[a.mensagens.length - 1]?.created_at || a.created_at;
                                  const lastMsgB = b.mensagens[b.mensagens.length - 1]?.created_at || b.created_at;
                                  return new Date(lastMsgB).getTime() - new Date(lastMsgA).getTime();
                                })
                                .map((atendimento) => {
                                const unreadCount = getUnreadCountForAtendimento(atendimento);
                                return (
                           <button
                                    key={atendimento.id}
                                    data-cliente-id={atendimento.id}
                                    data-cliente-vendedor={selectedVendedor?.id}
                                    onClick={() => setSelectedAtendimento(atendimento)}
                                    className={`w-full text-left px-3 py-3 rounded-xl transition-all duration-300 relative overflow-hidden ${
                                      selectedAtendimento?.id === atendimento.id 
                                        ? 'bg-gradient-to-b from-orange-500/20 via-orange-400/10 to-transparent border-2 border-primary shadow-md' 
                                        : 'bg-gradient-to-b from-orange-500/10 via-orange-400/5 to-transparent border border-border hover:border-primary/50 hover:shadow-sm'
                                    }`}
                                  >
                                    {unreadCount > 0 && (
                                      <div className="absolute top-2 right-2 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-full h-6 w-6 flex items-center justify-center text-xs font-bold animate-pulse shadow-lg shadow-red-500/50 z-10">
                                        {unreadCount}
                                      </div>
                                    )}
                                    <div className="flex items-start justify-between mb-2">
                                      <div className="flex-1 min-w-0">
                                        <div className="font-bold text-sm truncate flex items-center gap-2">
                                          <User className="h-4 w-4 text-primary" />
                                          {atendimento.clientes?.nome || 'Cliente'}
                                        </div>
                                      {atendimento.clientes?.telefone && (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            navigator.clipboard.writeText(atendimento.clientes?.telefone || '');
                                            const button = e.currentTarget;
                                            button.classList.add('text-blue-500', 'scale-110');
                                            setTimeout(() => {
                                              button.classList.remove('text-blue-500', 'scale-110');
                                            }, 1500);
                                          }}
                                          className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1.5 hover:text-primary transition-all duration-200 cursor-pointer"
                                          title="Clique para copiar"
                                        >
                                          <Phone className="h-3 w-3" />
                                          <span className="font-medium">{atendimento.clientes.telefone}</span>
                                        </button>
                                      )}
                                      {atendimento.mensagens && atendimento.mensagens.length > 0 && (
                                        <div className="text-xs text-muted-foreground mt-2 line-clamp-2 italic">
                                          {atendimento.mensagens[atendimento.mensagens.length - 1].conteudo}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 mt-2">
                                    <p className="text-xs text-muted-foreground truncate flex-1 font-medium">
                                      {atendimento.marca_veiculo} {atendimento.modelo_veiculo}
                                    </p>
                                    <div className="flex items-center gap-1">
                                      {/* Indicador de janela 24h expirada */}
                                      {isWindowExpiredForAtendimento(atendimento) && (
                                        <Badge 
                                          variant="outline" 
                                          className="text-[10px] gap-0.5 px-1 py-0 h-4 border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                          title="Janela de 24h expirada"
                                        >
                                          <Clock className="h-2.5 w-2.5" />
                                          24h
                                        </Badge>
                                      )}
                                      <Badge variant="outline" className="text-[10px] py-0.5 px-2 bg-primary/5 border-primary/30">
                                        {atendimento.status.replace(/_/g, ' ')}
                                      </Badge>
                                    </div>
                                  </div>
                                </button>
                                );
                              })}
                            </div>
                          )}
                        </ScrollArea>
                      </div>

                      {/* Área de Chat */}
                      <div className="h-full min-h-0 overflow-hidden flex flex-col">
                        {!selectedAtendimento ? (
                          <div className="flex flex-col items-center justify-center h-full">
                            <MessageSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
                            <p className="text-sm text-muted-foreground">
                              Selecione uma conversa para ver o chat
                            </p>
                          </div>
                        ) : (
                          <AtendimentoChatModal
                            atendimentoId={selectedAtendimento.id}
                            clienteNome={selectedAtendimento.clientes?.nome || 'Cliente'}
                            veiculoInfo={`${selectedAtendimento.marca_veiculo} ${selectedAtendimento.modelo_veiculo || ''}`}
                            status={selectedAtendimento.status}
                            open={true}
                            onOpenChange={() => {}}
                            embedded={true}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </>
            )}
          </Card>
          </div>
            )}
          </TabsContent>
            )}

          {/* Tab Não Atribuídos */}
          {activeTab === 'nao-atribuidos' && (
          <TabsContent value="nao-atribuidos" className="flex-1 min-h-0 !mt-0 p-0">
            {loading ? (
              <Card className="h-full m-0">
                <CardContent className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </CardContent>
              </Card>
            ) : atendimentosNaoAtribuidos.length === 0 ? (
              <Card className="h-full m-0">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <CheckCircle className="h-12 w-12 text-green-500/40 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    Todos os atendimentos estão atribuídos
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card className="h-full flex flex-col bg-gradient-to-br from-card via-card to-muted/30 border-2 border-border/50 shadow-xl overflow-hidden m-0">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 bg-gradient-to-r from-amber-500/10 to-transparent border-b shrink-0">
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <Inbox className="h-5 w-5 text-amber-600" />
                    Não Atribuídos
                    <Badge className="ml-2 bg-amber-500 text-white">
                      {atendimentosNaoAtribuidos.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 flex-1 flex flex-col min-h-0 overflow-hidden">
                  <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-0 flex-1 min-h-0 overflow-hidden">
                    {/* Lista de Conversas - mesmo estilo da coluna de atribuídos */}
                    <div className="border-r bg-gradient-to-b from-muted/20 to-transparent min-h-0 flex flex-col overflow-hidden">
                      <div className="p-3 border-b bg-gradient-to-r from-amber-500/5 to-transparent shrink-0">
                        <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                          <MessageSquare className="h-4 w-4 text-amber-600" />
                          Conversas ({atendimentosNaoAtribuidos.length})
                        </h3>
                      </div>
                      <ScrollArea className="flex-1 min-h-0">
                        {atendimentosNaoAtribuidos.length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full px-3 py-8 text-muted-foreground">
                            <MessageSquare className="h-8 w-8 mb-2 opacity-50" />
                            <p className="text-xs">Nenhum atendimento</p>
                          </div>
                        ) : (
                          <div className="space-y-1.5 px-2 py-2">
                            {atendimentosNaoAtribuidos
                              .sort((a, b) => {
                                const lastMsgA = a.mensagens[a.mensagens.length - 1]?.created_at || a.created_at;
                                const lastMsgB = b.mensagens[b.mensagens.length - 1]?.created_at || b.created_at;
                                return new Date(lastMsgB).getTime() - new Date(lastMsgA).getTime();
                              })
                              .map((atendimento) => {
                                const unreadCount = atendimento.mensagens.filter(
                                  msg => msg.remetente_tipo === 'cliente' && !msg.read_at
                                ).length;
                                const lastMessage = atendimento.mensagens.length > 0 
                                  ? atendimento.mensagens[atendimento.mensagens.length - 1].conteudo 
                                  : 'Sem mensagens';
                                
                                return (
                                  <button
                                    key={atendimento.id}
                                    onClick={() => setSelectedNaoAtribuido(atendimento)}
                                    className={`w-full text-left px-3 py-3 rounded-xl transition-all duration-300 relative overflow-hidden ${
                                      selectedNaoAtribuido?.id === atendimento.id 
                                        ? 'bg-gradient-to-b from-amber-500/20 via-amber-400/10 to-transparent border-2 border-amber-500 shadow-md' 
                                        : 'bg-gradient-to-b from-amber-500/10 via-amber-400/5 to-transparent border border-border hover:border-amber-500/50 hover:shadow-sm'
                                    }`}
                                  >
                                    {unreadCount > 0 && (
                                      <div className="absolute top-2 right-2 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-full h-6 w-6 flex items-center justify-center text-xs font-bold animate-pulse shadow-lg shadow-red-500/50 z-10">
                                        {unreadCount}
                                      </div>
                                    )}
                                    <div className="flex items-start justify-between mb-2">
                                      <div className="flex-1 min-w-0">
                                        <div className="font-bold text-sm truncate flex items-center gap-2">
                                          <User className="h-4 w-4 text-amber-600" />
                                          {atendimento.clientes?.nome || 'Cliente'}
                                        </div>
                                        {atendimento.clientes?.telefone && (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              navigator.clipboard.writeText(atendimento.clientes?.telefone || '');
                                            }}
                                            className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1.5 hover:text-amber-600 transition-all duration-200 cursor-pointer"
                                            title="Clique para copiar"
                                          >
                                            <Phone className="h-3 w-3" />
                                            <span className="font-medium">{atendimento.clientes.telefone}</span>
                                          </button>
                                        )}
                                        <div className="text-xs text-muted-foreground mt-2 line-clamp-2 italic">
                                          {lastMessage.substring(0, 60)}{lastMessage.length > 60 ? '...' : ''}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-2">
                                      <p className="text-xs text-muted-foreground truncate flex-1 font-medium">
                                        {atendimento.marca_veiculo || 'Marca não identificada'}
                                      </p>
                                      <Badge variant="outline" className="text-[10px] py-0.5 px-2 bg-amber-500/10 border-amber-500/30 text-amber-600">
                                        {atendimento.status.replace(/_/g, ' ')}
                                      </Badge>
                                    </div>
                                  </button>
                                );
                              })}
                          </div>
                        )}
                      </ScrollArea>
                    </div>

                    {/* Área de Chat */}
                    <div className="h-full min-h-0 overflow-hidden flex flex-col">
                      {!selectedNaoAtribuido ? (
                        <div className="flex flex-col items-center justify-center h-full">
                          <MessageSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
                          <p className="text-sm text-muted-foreground">
                            Selecione uma conversa para ver o chat
                          </p>
                        </div>
                      ) : (
                        <AtendimentoChatModal
                          atendimentoId={selectedNaoAtribuido.id}
                          clienteNome={selectedNaoAtribuido.clientes?.nome || 'Cliente'}
                          veiculoInfo={`${selectedNaoAtribuido.marca_veiculo || 'Não identificado'} ${selectedNaoAtribuido.modelo_veiculo || ''}`.trim()}
                          status={selectedNaoAtribuido.status}
                          open={true}
                          onOpenChange={() => {}}
                          embedded={true}
                        />
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
          )}
          </Tabs>
        </div>
      </div>
    </MainLayout>
  );
}
