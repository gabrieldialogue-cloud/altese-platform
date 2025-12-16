import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { 
  Phone, 
  Smartphone, 
  Plus, 
  Trash2, 
  ToggleLeft, 
  ToggleRight, 
  Loader2, 
  CheckCircle, 
  Copy, 
  ExternalLink,
  Building,
  User,
  RefreshCw,
  AlertCircle,
  Info,
  Edit,
  UserPlus
} from "lucide-react";

interface Vendedor {
  id: string;
  nome: string;
  email: string;
}

interface WhatsAppNumber {
  id: string;
  number_type: 'principal' | 'pessoal';
  api_type: 'meta' | 'evolution';
  is_active: boolean;
  name: string;
  phone_display: string | null;
  phone_number_id: string | null;
  verified_name: string | null;
  evolution_instance_name: string | null;
  evolution_phone_number: string | null;
  evolution_status: string | null;
  vendedor_id: string | null;
  vendedor?: { nome: string } | null;
  created_at: string;
}

interface WhatsAppNumberManagerProps {
  vendedores: Vendedor[];
}

export function WhatsAppNumberManager({ vendedores }: WhatsAppNumberManagerProps) {
  const { toast } = useToast();
  const [numbers, setNumbers] = useState<WhatsAppNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  
  // Form state
  const [formNumberType, setFormNumberType] = useState<'principal' | 'pessoal'>('principal');
  const [formApiType, setFormApiType] = useState<'meta' | 'evolution'>('meta');
  const [formName, setFormName] = useState('');
  const [formVendedorId, setFormVendedorId] = useState('');
  
  // Meta specific
  const [formAccessToken, setFormAccessToken] = useState('');
  const [formPhoneNumberId, setFormPhoneNumberId] = useState('');
  const [formBusinessAccountId, setFormBusinessAccountId] = useState('');
  const [formWebhookToken, setFormWebhookToken] = useState('');
  
  // Evolution specific
  const [formEvolutionInstance, setFormEvolutionInstance] = useState('');
  const [formEvolutionPhone, setFormEvolutionPhone] = useState('');
  const [evolutionInstances, setEvolutionInstances] = useState<Array<{name: string; phone: string; status: string}>>([]);
  const [syncingStatus, setSyncingStatus] = useState(false);
  
  // Estado para editar atribuição de vendedor
  const [editingNumber, setEditingNumber] = useState<WhatsAppNumber | null>(null);
  const [assignVendedorId, setAssignVendedorId] = useState('');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    fetchNumbers();
    fetchEvolutionInstances();
  }, []);

  // Sync status when numbers change (only once on mount or when explicitly called)
  useEffect(() => {
    // Only sync if we have Evolution numbers and instances are loaded
    if (numbers.length > 0 && evolutionInstances.length > 0) {
      const evolutionNumbers = numbers.filter(n => n.api_type === 'evolution' && n.evolution_instance_name);
      if (evolutionNumbers.length > 0 && !syncingStatus) {
        // Delay sync to avoid race conditions
        const timer = setTimeout(() => {
          syncEvolutionNumbersStatus();
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [evolutionInstances.length]); // Only sync when instances are loaded

  const fetchNumbers = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('whatsapp_numbers')
        .select(`
          *,
          vendedor:usuarios!whatsapp_numbers_vendedor_id_fkey(nome)
        `)
        .order('number_type', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNumbers(data || []);
    } catch (error) {
      console.error('Error fetching numbers:', error);
      toast({
        title: "Erro ao carregar números",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchEvolutionInstances = async () => {
    try {
      const { data: config } = await supabase
        .from('evolution_config')
        .select('*')
        .eq('is_connected', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (config && config.api_url && config.api_key) {
        // Use edge function to fetch instances
        const { data: response, error } = await supabase.functions.invoke('manage-evolution-instance', {
          body: {
            action: 'list_instances',
            evolutionApiUrl: config.api_url,
            evolutionApiKey: config.api_key
          }
        });

        if (error) {
          console.error('Error fetching instances:', error);
          return;
        }

        if (response?.success && response?.instances) {
          const instancesList = response.instances.map((inst: any) => {
            const instanceName = inst.name || inst.instanceName || inst.instance?.instanceName || '';
            const phoneNumber = inst.number || inst.ownerJid?.replace('@s.whatsapp.net', '') || inst.owner || inst.instance?.owner || '';
            const connectionStatus = inst.connectionStatus || inst.instance?.state || 'unknown';
            const isConnected = connectionStatus === 'open' || connectionStatus === 'connected';
            
            return {
              name: instanceName,
              phone: phoneNumber,
              status: isConnected ? 'connected' : connectionStatus === 'connecting' ? 'connecting' : connectionStatus === 'close' ? 'disconnected' : 'disconnected'
            };
          }).filter((inst: any) => inst.name); // Only include instances with names

          setEvolutionInstances(instancesList);
        }
      }
    } catch (error) {
      console.error('Error fetching Evolution instances:', error);
    }
  };

  const syncEvolutionNumbersStatus = async () => {
    const evolutionNumbers = numbers.filter(n => n.api_type === 'evolution' && n.evolution_instance_name);
    if (evolutionNumbers.length === 0 || syncingStatus) return;

    setSyncingStatus(true);
    try {
      const { data: config } = await supabase
        .from('evolution_config')
        .select('api_url, api_key')
        .eq('is_connected', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!config || !config.api_url || !config.api_key) {
        setSyncingStatus(false);
        return;
      }

      // Sync status for each Evolution number
      for (const number of evolutionNumbers) {
        if (!number.evolution_instance_name) continue;

        try {
          const { data: response, error } = await supabase.functions.invoke('manage-evolution-instance', {
            body: {
              action: 'check_instance_status',
              evolutionApiUrl: config.api_url,
              evolutionApiKey: config.api_key,
              instanceData: {
                instanceName: number.evolution_instance_name,
                updateDatabase: false
              }
            }
          });

          if (error) continue;

          if (response?.success && response?.status) {
            let newStatus = 'disconnected';
            if (response.status === 'open' || response.status === 'connected') {
              newStatus = 'connected';
            } else if (response.status === 'connecting') {
              newStatus = 'connecting';
            } else if (response.status === 'pending_qr' || response.status === 'qrcode') {
              newStatus = 'pending_qr';
            }

            // Update status in database if different
            if (number.evolution_status !== newStatus) {
              await supabase
                .from('whatsapp_numbers')
                .update({ evolution_status: newStatus })
                .eq('id', number.id);

              // Also update phone number if available
              const instance = evolutionInstances.find(i => i.name === number.evolution_instance_name);
              if (instance && instance.phone && !number.evolution_phone_number) {
                await supabase
                  .from('whatsapp_numbers')
                  .update({ evolution_phone_number: instance.phone })
                  .eq('id', number.id);
              }
            }
          }
        } catch (error) {
          console.error(`Error syncing status for ${number.evolution_instance_name}:`, error);
        }
      }

      // Refresh numbers after sync
      await fetchNumbers();
    } catch (error) {
      console.error('Error syncing Evolution numbers status:', error);
    } finally {
      setSyncingStatus(false);
    }
  };

  const getWebhookUrl = () => {
    return 'https://ptwrrcqttnvcvlnxsvut.supabase.co/functions/v1/whatsapp-webhook';
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copiado!",
      description: "URL copiada para a área de transferência",
    });
  };

  const saveNumber = async () => {
    // Validation
    if (!formName) {
      toast({ title: "Nome é obrigatório", variant: "destructive" });
      return;
    }

    if (formNumberType === 'pessoal' && !formVendedorId) {
      toast({ title: "Vendedor é obrigatório para número pessoal", variant: "destructive" });
      return;
    }

    if (formApiType === 'meta' && (!formAccessToken || !formPhoneNumberId)) {
      toast({ title: "Access Token e Phone Number ID são obrigatórios para Meta API", variant: "destructive" });
      return;
    }

    if (formApiType === 'evolution' && !formEvolutionInstance) {
      toast({ title: "Instância Evolution é obrigatória", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      // If Meta API, validate credentials first
      let phoneDisplay = null;
      let verifiedName = null;

      if (formApiType === 'meta') {
        console.log('[WhatsAppNumberManager] Validating Meta credentials...');
        
        // Validate Access Token format
        if (!formAccessToken.startsWith('EAA')) {
          toast({
            title: "Access Token inválido",
            description: "O Access Token deve começar com 'EAA'. Verifique se copiou o token correto da Meta.",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }

        // Validate Phone Number ID format (should be numeric)
        if (!/^\d+$/.test(formPhoneNumberId)) {
          toast({
            title: "Phone Number ID inválido",
            description: "O Phone Number ID deve conter apenas números. Verifique se copiou o ID correto da Meta.",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }

        try {
          const response = await fetch(
            `https://graph.facebook.com/v18.0/${formPhoneNumberId}?fields=display_phone_number,verified_name`,
            {
              headers: { 'Authorization': `Bearer ${formAccessToken}` },
            }
          );

          if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: { message: 'Erro desconhecido' } }));
            const error = errorData.error || {};
            
            let errorMessage = "Erro ao validar credenciais";
            let errorDetails = "";

            // Detailed error messages based on Meta API error codes
            switch (error.code) {
              case 190:
                errorMessage = "Access Token inválido ou expirado";
                errorDetails = "O token de acesso está inválido, expirado ou foi revogado. Gere um novo token na Meta for Developers.";
                break;
              case 100:
                errorMessage = "Phone Number ID não encontrado";
                errorDetails = "O Phone Number ID não existe ou não pertence a este Access Token. Verifique se copiou o ID correto.";
                break;
              case 10:
                errorMessage = "Permissão insuficiente";
                errorDetails = "O Access Token não tem permissão para acessar este número. Verifique as permissões do token.";
                break;
              case 4:
                errorMessage = "Limite de requisições excedido";
                errorDetails = "Muitas requisições foram feitas. Aguarde alguns minutos e tente novamente.";
                break;
              default:
                errorMessage = error.message || "Erro ao validar credenciais";
                errorDetails = `Código de erro: ${error.code || 'N/A'}. Verifique se o Access Token e Phone Number ID estão corretos.`;
            }

            console.error('[WhatsAppNumberManager] Meta API validation error:', {
              code: error.code,
              message: error.message,
              type: error.type,
              subcode: error.error_subcode
            });

            toast({
              title: errorMessage,
              description: errorDetails,
              variant: "destructive",
              duration: 8000,
            });
            setSaving(false);
            return;
          }

          const phoneInfo = await response.json();
          console.log('[WhatsAppNumberManager] Meta credentials validated successfully:', {
            phone: phoneInfo.display_phone_number,
            verifiedName: phoneInfo.verified_name
          });

          phoneDisplay = phoneInfo.display_phone_number;
          verifiedName = phoneInfo.verified_name;

          // Show success message
          toast({
            title: "Credenciais validadas",
            description: `Número verificado: ${phoneDisplay || 'N/A'}`,
          });
        } catch (networkError) {
          console.error('[WhatsAppNumberManager] Network error:', networkError);
          toast({
            title: "Erro de conexão",
            description: "Não foi possível conectar com a API da Meta. Verifique sua conexão com a internet e tente novamente.",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }
      }

      const insertData: any = {
        number_type: formNumberType,
        api_type: formApiType,
        name: formName,
        is_active: true,
        vendedor_id: formNumberType === 'pessoal' ? formVendedorId : null,
      };

      if (formApiType === 'meta') {
        insertData.phone_number_id = formPhoneNumberId;
        insertData.access_token = formAccessToken;
        insertData.business_account_id = formBusinessAccountId || null;
        insertData.webhook_verify_token = formWebhookToken || null;
        insertData.phone_display = phoneDisplay;
        insertData.verified_name = verifiedName;
      } else {
        insertData.evolution_instance_name = formEvolutionInstance;
        insertData.evolution_phone_number = formEvolutionPhone || null;
        
        // Check status of selected instance
        const selectedInstance = evolutionInstances.find(i => i.name === formEvolutionInstance);
        if (selectedInstance) {
          insertData.evolution_status = selectedInstance.status;
          // Auto-fill phone if not provided
          if (!formEvolutionPhone && selectedInstance.phone) {
            insertData.evolution_phone_number = selectedInstance.phone;
          }
        } else {
          insertData.evolution_status = 'pending';
        }
      }

      const { error } = await supabase
        .from('whatsapp_numbers')
        .insert(insertData);

      if (error) throw error;

      toast({
        title: "Número cadastrado com sucesso",
        description: `${formName} foi adicionado. ${formApiType === 'meta' ? 'Configure o webhook na Meta para receber mensagens.' : ''}`,
      });

      // Reset form
      resetForm();
      fetchNumbers();
    } catch (error) {
      console.error('Error saving number:', error);
      toast({
        title: "Erro ao salvar número",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('whatsapp_numbers')
        .update({ is_active: !currentStatus })
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Status alterado",
        description: `Número ${!currentStatus ? 'ativado' : 'desativado'}`,
      });

      fetchNumbers();
    } catch (error) {
      console.error('Error toggling status:', error);
      toast({
        title: "Erro ao alterar status",
        variant: "destructive",
      });
    }
  };

  const updateVendedorAssignment = async (numberId: string, vendedorId: string | null) => {
    setAssigning(true);
    try {
      const { error } = await supabase
        .from('whatsapp_numbers')
        .update({ vendedor_id: vendedorId })
        .eq('id', numberId);

      if (error) throw error;

      toast({
        title: "Atribuição atualizada",
        description: vendedorId 
          ? "Vendedor atribuído com sucesso" 
          : "Atribuição de vendedor removida",
      });

      setEditingNumber(null);
      setAssignVendedorId('');
      fetchNumbers();
    } catch (error) {
      console.error('Error updating vendedor assignment:', error);
      toast({
        title: "Erro ao atualizar atribuição",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleAssignClick = (number: WhatsAppNumber) => {
    setEditingNumber(number);
    setAssignVendedorId(number.vendedor_id || '');
  };

  const deleteNumber = async (id: string) => {
    try {
      const { error } = await supabase
        .from('whatsapp_numbers')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Número removido",
      });

      fetchNumbers();
    } catch (error) {
      console.error('Error deleting number:', error);
      toast({
        title: "Erro ao remover número",
        variant: "destructive",
      });
    }
  };

  const resetForm = () => {
    setShowAddForm(false);
    setFormNumberType('principal');
    setFormApiType('meta');
    setFormName('');
    setFormVendedorId('');
    setFormAccessToken('');
    setFormPhoneNumberId('');
    setFormBusinessAccountId('');
    setFormWebhookToken('');
    setFormEvolutionInstance('');
    setFormEvolutionPhone('');
  };

  const principalNumbers = numbers.filter(n => n.number_type === 'principal');
  const pessoalNumbers = numbers.filter(n => n.number_type === 'pessoal');

  return (
    <div className="space-y-6">
      {/* Webhook URL Info */}
      <div className="p-4 rounded-lg bg-blue-500/10 border border-blue-500/30">
        <div className="flex items-start gap-3">
          <ExternalLink className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <h4 className="font-semibold text-foreground mb-2">URL do Webhook</h4>
            <p className="text-sm text-muted-foreground mb-3">
              Configure esta URL na Meta for Developers para receber mensagens do WhatsApp.
            </p>
            <div className="flex items-center gap-2 mb-3">
              <code className="text-xs bg-background px-3 py-2 rounded border border-border flex-1 break-all">
                {getWebhookUrl()}
              </code>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(getWebhookUrl())}
                className="flex-shrink-0"
              >
                <Copy className="h-4 w-4 mr-1" />
                Copiar
              </Button>
            </div>
            <div className="space-y-2 text-xs text-muted-foreground">
              <p><strong>Onde configurar:</strong></p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Meta for Developers → Seu App → WhatsApp → Configuração</li>
                <li>Na seção "Webhook", clique em "Configurar webhook"</li>
                <li>Cole a URL acima no campo "URL de retorno de chamada"</li>
                <li>Configure o "Token de verificação" (mesmo valor do campo "Webhook Verify Token")</li>
                <li>Selecione os eventos: <code className="bg-muted px-1 rounded">messages</code> e <code className="bg-muted px-1 rounded">message_status</code></li>
              </ol>
            </div>
          </div>
        </div>
      </div>

      {/* Add Number Button */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-foreground">Números WhatsApp</h3>
          <p className="text-sm text-muted-foreground">
            {principalNumbers.length} principal(is), {pessoalNumbers.length} pessoal(is)
          </p>
        </div>
        <Button onClick={() => setShowAddForm(!showAddForm)} className="bg-primary">
          <Plus className="h-4 w-4 mr-2" />
          Adicionar Número
        </Button>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Phone className="h-5 w-5 text-primary" />
              Cadastrar Novo Número
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Number Type and API Type */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Tipo do Número *</Label>
                <Select value={formNumberType} onValueChange={(v: 'principal' | 'pessoal') => setFormNumberType(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="principal">
                      <div className="flex items-center gap-2">
                        <Building className="h-4 w-4" />
                        Número Principal (Empresa)
                      </div>
                    </SelectItem>
                    <SelectItem value="pessoal">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4" />
                        Número Pessoal (Vendedor)
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Tipo de API *</Label>
                <Select value={formApiType} onValueChange={(v: 'meta' | 'evolution') => setFormApiType(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="meta">
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4" />
                        Meta Cloud API (Oficial)
                      </div>
                    </SelectItem>
                    <SelectItem value="evolution">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4" />
                        Evolution API
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Name and Vendedor (for personal) */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Nome Identificador *</Label>
                <Input
                  placeholder="Ex: Atendimento Principal, WhatsApp João..."
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              {formNumberType === 'pessoal' && (
                <div className="space-y-2">
                  <Label>Vendedor *</Label>
                  <Select value={formVendedorId} onValueChange={setFormVendedorId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o vendedor" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendedores.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.nome} ({v.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <Separator />

            {/* Meta API Fields */}
            {formApiType === 'meta' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <h4 className="font-semibold text-foreground mb-2">Instruções para Configurar na Meta</h4>
                      <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                        <li>Acesse o <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">Meta for Developers</a></li>
                        <li>Selecione seu App → WhatsApp → Configuração</li>
                        <li>Copie o <strong>Phone Number ID</strong> e <strong>Access Token</strong></li>
                        <li>Configure o Webhook com a URL abaixo:</li>
                      </ol>
                      <div className="mt-3 p-3 rounded bg-background border border-blue-500/20">
                        <div className="flex items-center justify-between gap-2">
                          <code className="text-xs break-all flex-1">
                            {getWebhookUrl()}
                          </code>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyToClipboard(getWebhookUrl())}
                            className="flex-shrink-0"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          Cole esta URL no campo "URL de retorno de chamada" na Meta
                        </p>
                      </div>
                      <div className="mt-3 p-3 rounded bg-amber-500/10 border border-amber-500/30">
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          <strong>Webhook Verify Token:</strong> Crie um token secreto e use o mesmo valor aqui e na Meta. 
                          Exemplo: "meu_token_secreto_123"
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <h4 className="font-medium text-sm text-foreground">Credenciais Meta Cloud API</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Access Token *</Label>
                    <Input
                      type="password"
                      placeholder="EAAxxxxxxxxx..."
                      value={formAccessToken}
                      onChange={(e) => setFormAccessToken(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Token de acesso permanente do WhatsApp Business API
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Phone Number ID *</Label>
                    <Input
                      placeholder="1234567890123456"
                      value={formPhoneNumberId}
                      onChange={(e) => setFormPhoneNumberId(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      ID do número de telefone do WhatsApp Business
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Business Account ID (Opcional)</Label>
                    <Input
                      placeholder="1234567890123456"
                      value={formBusinessAccountId}
                      onChange={(e) => setFormBusinessAccountId(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      ID da conta comercial (não obrigatório)
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Webhook Verify Token (Opcional)</Label>
                    <Input
                      placeholder="seu_token_secreto"
                      value={formWebhookToken}
                      onChange={(e) => setFormWebhookToken(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Token de verificação do webhook (deve ser o mesmo configurado na Meta)
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Evolution API Fields */}
            {formApiType === 'evolution' && (
              <div className="space-y-4">
                <h4 className="font-medium text-sm text-muted-foreground">Configuração Evolution API</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Instância Evolution *</Label>
                    <Select 
                      value={formEvolutionInstance} 
                      onValueChange={(value) => {
                        setFormEvolutionInstance(value);
                        // Auto-fill phone number if available
                        const instance = evolutionInstances.find(i => i.name === value);
                        if (instance && instance.phone) {
                          setFormEvolutionPhone(instance.phone);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione a instância" />
                      </SelectTrigger>
                      <SelectContent>
                        {evolutionInstances.map((instance) => (
                          <SelectItem key={instance.name} value={instance.name}>
                            <div className="flex items-center gap-2">
                              <span>{instance.name}</span>
                              {instance.phone && (
                                <Badge variant="outline" className="text-xs">
                                  {instance.phone}
                                </Badge>
                              )}
                              {instance.status === 'connected' && (
                                <Badge variant="default" className="bg-green-500 text-xs">
                                  Conectado
                                </Badge>
                              )}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {evolutionInstances.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Nenhuma instância encontrada. Configure a Evolution API primeiro.
                      </p>
                    )}
                    {evolutionInstances.length > 0 && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={fetchEvolutionInstances}
                          className="text-xs"
                        >
                          <Loader2 className="h-3 w-3 mr-1" />
                          Atualizar Lista
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          {evolutionInstances.filter(i => i.status === 'connected').length} conectada(s)
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Número de Telefone</Label>
                    <Input
                      placeholder="5511999999999 (preenchido automaticamente se disponível)"
                      value={formEvolutionPhone}
                      onChange={(e) => setFormEvolutionPhone(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Será preenchido automaticamente se a instância estiver conectada
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              <Button
                onClick={saveNumber}
                className="flex-1"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Validando...
                  </>
                ) : (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Cadastrar Número
                  </>
                )}
              </Button>
              <Button variant="outline" onClick={resetForm}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Numbers List - Principal */}
      <div className="space-y-3">
        <h4 className="font-medium text-foreground flex items-center gap-2">
          <Building className="h-4 w-4 text-blue-500" />
          Números Principais
        </h4>
        
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : principalNumbers.length === 0 ? (
          <div className="text-center py-8 rounded-lg border border-dashed">
            <Building className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nenhum número principal cadastrado</p>
          </div>
        ) : (
          <div className="space-y-2">
            {principalNumbers.map((number) => (
              <NumberCard 
                key={number.id} 
                number={number} 
                onToggle={toggleStatus} 
                onDelete={deleteNumber}
                onAssign={handleAssignClick}
                vendedores={vendedores}
              />
            ))}
          </div>
        )}
      </div>

      {/* Numbers List - Personal */}
      <div className="space-y-3">
        <h4 className="font-medium text-foreground flex items-center gap-2">
          <User className="h-4 w-4 text-green-500" />
          Números Pessoais
        </h4>
        
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : pessoalNumbers.length === 0 ? (
          <div className="text-center py-8 rounded-lg border border-dashed">
            <User className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nenhum número pessoal cadastrado</p>
          </div>
        ) : (
          <div className="space-y-2">
            {pessoalNumbers.map((number) => (
              <NumberCard 
                key={number.id} 
                number={number} 
                onToggle={toggleStatus} 
                onDelete={deleteNumber}
                onAssign={handleAssignClick}
                vendedores={vendedores}
              />
            ))}
          </div>
        )}
      </div>

      {/* Dialog para atribuir vendedor */}
      <Dialog open={!!editingNumber} onOpenChange={(open) => !open && setEditingNumber(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Atribuir Vendedor</DialogTitle>
            <DialogDescription>
              {editingNumber?.number_type === 'principal' 
                ? 'Escolha um vendedor para atribuir a este número principal (opcional).'
                : 'Escolha um vendedor para atribuir a este número pessoal.'}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Número</Label>
              <p className="text-sm font-medium">{editingNumber?.name}</p>
              <p className="text-xs text-muted-foreground">
                {editingNumber?.phone_display || editingNumber?.evolution_phone_number || editingNumber?.evolution_instance_name}
              </p>
            </div>
            
            <div className="space-y-2">
              <Label>Vendedor {editingNumber?.number_type === 'pessoal' && '*'}</Label>
              <Select 
                value={assignVendedorId} 
                onValueChange={setAssignVendedorId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={editingNumber?.number_type === 'principal' ? "Nenhum (opcional)" : "Selecione o vendedor"} />
                </SelectTrigger>
                <SelectContent>
                  {editingNumber?.number_type === 'principal' && (
                    <SelectItem value="">
                      <span className="text-muted-foreground">Nenhum (número principal)</span>
                    </SelectItem>
                  )}
                  {vendedores.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome} ({v.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {editingNumber?.number_type === 'principal' && (
                <p className="text-xs text-muted-foreground">
                  Deixar sem vendedor para manter como número principal da empresa.
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditingNumber(null);
                setAssignVendedorId('');
              }}
              disabled={assigning}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (editingNumber) {
                  const vendedorId = assignVendedorId || null;
                  if (editingNumber.number_type === 'pessoal' && !vendedorId) {
                    toast({
                      title: "Vendedor obrigatório",
                      description: "Números pessoais devem ter um vendedor atribuído",
                      variant: "destructive",
                    });
                    return;
                  }
                  updateVendedorAssignment(editingNumber.id, vendedorId);
                }
              }}
              disabled={assigning || (editingNumber?.number_type === 'pessoal' && !assignVendedorId)}
            >
              {assigning ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Atualizando...
                </>
              ) : (
                'Salvar'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NumberCard({ 
  number, 
  onToggle, 
  onDelete,
  onAssign,
  vendedores
}: { 
  number: WhatsAppNumber; 
  onToggle: (id: string, status: boolean) => void; 
  onDelete: (id: string) => void;
  onAssign: (number: WhatsAppNumber) => void;
  vendedores: Vendedor[];
}) {
  const isEvolution = number.api_type === 'evolution';
  const isPrincipal = number.number_type === 'principal';

  return (
    <div
      className={`flex items-center justify-between p-4 rounded-lg border transition-colors ${
        number.is_active
          ? isPrincipal
            ? 'border-blue-500/30 bg-blue-500/5 hover:bg-blue-500/10'
            : 'border-green-500/30 bg-green-500/5 hover:bg-green-500/10'
          : 'border-muted bg-muted/30'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-full ${
          number.is_active
            ? isPrincipal ? 'bg-blue-500/20' : 'bg-green-500/20'
            : 'bg-muted'
        }`}>
          {isEvolution ? (
            <Smartphone className={`h-5 w-5 ${
              number.is_active
                ? isPrincipal ? 'text-blue-500' : 'text-green-500'
                : 'text-muted-foreground'
            }`} />
          ) : (
            <Phone className={`h-5 w-5 ${
              number.is_active
                ? isPrincipal ? 'text-blue-500' : 'text-green-500'
                : 'text-muted-foreground'
            }`} />
          )}
        </div>
        <div>
          <p className="font-medium text-foreground flex items-center gap-2">
            {number.name}
            <Badge variant="outline" className={`text-xs ${
              isEvolution ? 'border-purple-500 text-purple-500' : 'border-blue-500 text-blue-500'
            }`}>
              {isEvolution ? 'Evolution' : 'Meta'}
            </Badge>
          </p>
          <p className="text-sm text-muted-foreground">
            {number.verified_name || number.phone_display || number.evolution_phone_number || number.evolution_instance_name}
          </p>
          {isEvolution && number.evolution_status && (
            <div className="flex items-center gap-2 mt-1">
              <Badge 
                variant="outline" 
                className={`text-xs ${
                  number.evolution_status === 'connected' 
                    ? 'border-green-500 text-green-500' 
                    : number.evolution_status === 'connecting'
                    ? 'border-yellow-500 text-yellow-500'
                    : number.evolution_status === 'pending_qr'
                    ? 'border-blue-500 text-blue-500'
                    : 'border-gray-500 text-gray-500'
                }`}
              >
                {number.evolution_status === 'connected' && '✓ Conectado'}
                {number.evolution_status === 'connecting' && '⟳ Conectando'}
                {number.evolution_status === 'pending_qr' && '📱 QR Code'}
                {number.evolution_status === 'disconnected' && '✗ Desconectado'}
                {!['connected', 'connecting', 'pending_qr', 'disconnected'].includes(number.evolution_status) && number.evolution_status}
              </Badge>
            </div>
          )}
          <div className="flex items-center gap-2 mt-1">
            {number.vendedor ? (
              <p className="text-xs text-muted-foreground">
                Vendedor: <span className="font-medium">{number.vendedor.nome}</span>
              </p>
            ) : (
              number.number_type === 'principal' && (
                <p className="text-xs text-muted-foreground italic">
                  Sem vendedor atribuído (número principal)
                </p>
              )
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={number.is_active ? "default" : "secondary"} className={number.is_active ? "bg-success" : ""}>
          {number.is_active ? 'Ativo' : 'Inativo'}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onAssign(number)}
          title={number.vendedor ? "Editar atribuição" : "Atribuir vendedor"}
        >
          {number.vendedor ? (
            <Edit className="h-4 w-4" />
          ) : (
            <UserPlus className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onToggle(number.id, number.is_active)}
          title={number.is_active ? "Desativar" : "Ativar"}
        >
          {number.is_active ? (
            <ToggleRight className="h-4 w-4 text-success" />
          ) : (
            <ToggleLeft className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onDelete(number.id)}
          className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
