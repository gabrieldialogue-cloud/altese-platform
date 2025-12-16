import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Shield, User, Loader2, UserPlus, UserCog, Users, Phone, MessageSquare, CheckCircle, XCircle, AlertCircle, Smartphone } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResetUsersButton } from "@/components/ResetUsersButton";
import { EvolutionInstanceManager } from "@/components/superadmin/EvolutionInstanceManager";
import { WhatsAppNumberManager } from "@/components/superadmin/WhatsAppNumberManager";

const ADMIN_EMAIL = "gabriel.dialogue@gmail.com";
const ADMIN_PASSWORD = "0409L@ve";

export default function SuperAdmin() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [authenticated, setAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Supervisor form
  const [supervisorNome, setSupervisorNome] = useState("");
  const [supervisorEmail, setSupervisorEmail] = useState("");
  const [supervisorSenha, setSupervisorSenha] = useState("");
  const [supervisorLoading, setSupervisorLoading] = useState(false);

  // Vendedor form
  const [vendedorNome, setVendedorNome] = useState("");
  const [vendedorEmail, setVendedorEmail] = useState("");
  const [vendedorSenha, setVendedorSenha] = useState("");
  const [vendedorLoading, setVendedorLoading] = useState(false);

  // Assignment management
  const [supervisores, setSupervisores] = useState<any[]>([]);
  const [vendedores, setVendedores] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [selectedSupervisor, setSelectedSupervisor] = useState("");
  const [selectedVendedor, setSelectedVendedor] = useState("");
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (authenticated) {
      fetchSupervisoresAndVendedores();
      fetchAssignments();
    }
  }, [authenticated]);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: usuario } = await supabase
        .from('usuarios')
        .select('id')
        .eq('user_id', user.id)
        .single();
      
      if (usuario) {
        const { data: role } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .eq('role', 'super_admin')
          .single();
        
        if (role) {
          setAuthenticated(true);
          return;
        }
      }
    }
    setAuthenticated(false);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      await checkAuth();
    } catch (error) {
      toast({
        title: "Erro ao autenticar",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchSupervisoresAndVendedores = async () => {
    try {
      setDataLoading(true);

      // Fetch supervisores
      const { data: supervisorData, error: supervisorError } = await supabase
        .from('usuarios')
        .select('id, nome, email')
        .eq('role', 'supervisor');

      if (supervisorError) throw supervisorError;
      setSupervisores(supervisorData || []);

      // Fetch vendedores
      const { data: vendedorData, error: vendedorError } = await supabase
        .from('usuarios')
        .select('id, nome, email')
        .eq('role', 'vendedor');

      if (vendedorError) throw vendedorError;
      setVendedores(vendedorData || []);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({
        title: "Erro ao carregar usuários",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setDataLoading(false);
    }
  };

  const fetchAssignments = async () => {
    setAssignmentsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-vendedor-assignment', {
        body: { action: 'list' },
      });

      if (error) throw error;
      
      if (data?.success && data?.data) {
        setAssignments(data.data);
      } else {
        setAssignments([]);
      }
    } catch (error) {
      console.error('Error fetching assignments:', error);
      toast({
        title: "Erro ao carregar atribuições",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
      setAssignments([]);
    } finally {
      setAssignmentsLoading(false);
    }
  };

  const handleAssignVendedor = async () => {
    if (!selectedSupervisor || !selectedVendedor) {
      toast({
        title: "Seleção incompleta",
        description: "Selecione um supervisor e um vendedor",
        variant: "destructive",
      });
      return;
    }

    setAssignmentLoading(true);
    try {
      // A edge function espera supervisor_id e vendedor_id (snake_case)
      const requestBody = {
        action: 'assign',
        supervisor_id: selectedSupervisor,
        vendedor_id: selectedVendedor,
      };

      console.log('Enviando atribuição:', requestBody);

      const { data, error } = await supabase.functions.invoke('manage-vendedor-assignment', {
        body: requestBody,
      });

      if (error) {
        console.error('Erro na edge function:', error);
        // Tentar extrair mensagem de erro do body da resposta
        if (data?.error) {
          throw new Error(data.error);
        }
        throw error;
      }

      if (data?.success) {
        toast({
          title: "Vendedor atribuído",
          description: data.message || "Vendedor atribuído ao supervisor com sucesso",
        });
        setSelectedSupervisor("");
        setSelectedVendedor("");
        fetchAssignments();
      } else {
        const errorMsg = data?.error || "Erro ao atribuir vendedor";
        console.error('Erro na resposta:', errorMsg);
        toast({
          title: "Erro na atribuição",
          description: errorMsg,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error assigning vendedor:', error);
      toast({
        title: "Erro ao atribuir vendedor",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setAssignmentLoading(false);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-vendedor-assignment', {
        body: {
          action: 'remove',
          assignmentId,
        },
      });

      if (error) throw error;

      if (data?.success) {
        toast({
          title: "Atribuição removida",
          description: data.message || "Atribuição removida com sucesso",
        });
        fetchAssignments();
      }
    } catch (error) {
      console.error('Error removing assignment:', error);
      toast({
        title: "Erro ao remover atribuição",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    }
  };

  const handleCreateSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupervisorLoading(true);
    try {
      // Usar edge function que tem acesso à Service Role Key
      const { data, error } = await supabase.functions.invoke('create-supervisor', {
        body: {
          nome: supervisorNome,
          email: supervisorEmail,
          senha: supervisorSenha,
        },
      });

      if (error) throw error;

      if (!data?.success) {
        throw new Error(data?.error || 'Erro desconhecido ao criar supervisor');
      }

      toast({
        title: "Supervisor criado",
        description: `${supervisorNome} foi criado com sucesso`,
      });

      setSupervisorNome("");
      setSupervisorEmail("");
      setSupervisorSenha("");
      fetchSupervisoresAndVendedores();
    } catch (error) {
      console.error('Error creating supervisor:', error);
      toast({
        title: "Erro ao criar supervisor",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setSupervisorLoading(false);
    }
  };

  const handleCreateVendedor = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validação no frontend antes de enviar
    const nomeTrimmed = vendedorNome?.trim() || '';
    const emailTrimmed = vendedorEmail?.trim() || '';
    const senhaValue = vendedorSenha || '';

    if (!nomeTrimmed || !emailTrimmed || !senhaValue) {
      toast({
        title: "Campos obrigatórios",
        description: "Por favor, preencha todos os campos obrigatórios (Nome, Email e Senha)",
        variant: "destructive",
      });
      return;
    }

    if (senhaValue.length < 6) {
      toast({
        title: "Senha muito curta",
        description: "A senha deve ter no mínimo 6 caracteres",
        variant: "destructive",
      });
      return;
    }

    setVendedorLoading(true);
    try {
      // Usar fetch diretamente para ter melhor controle sobre a resposta de erro
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      
      // URL do Supabase (hardcoded conforme client.ts)
      const supabaseUrl = "https://ptwrrcqttnvcvlnxsvut.supabase.co";

      const requestBody = {
        nome: nomeTrimmed,
        email: emailTrimmed,
        senha: senhaValue,
        especialidade_marca: '', // Pode ser vazio inicialmente
      };

      console.log('Enviando dados para criar vendedor:', { ...requestBody, senha: '***' });

      const response = await fetch(
        `${supabaseUrl}/functions/v1/create-vendedor`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify(requestBody),
        }
      );

      let data;
      try {
        const text = await response.text();
        console.log('Resposta da edge function (texto):', text);
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        console.error('Erro ao fazer parse da resposta:', parseError);
        throw new Error('Erro ao processar resposta do servidor');
      }

      console.log('Resposta da edge function (parsed):', data);

      if (!response.ok) {
        // Se houver erro, usar a mensagem da resposta
        const errorMsg = data?.error || `Erro ${response.status}: ${response.statusText}`;
        console.error('Erro na resposta:', errorMsg);
        throw new Error(errorMsg);
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Erro desconhecido ao criar vendedor');
      }

      toast({
        title: "Vendedor criado",
        description: `${vendedorNome} foi criado com sucesso`,
      });

      setVendedorNome("");
      setVendedorEmail("");
      setVendedorSenha("");
      fetchSupervisoresAndVendedores();
    } catch (error) {
      console.error('Error creating vendedor:', error);
      toast({
        title: "Erro ao criar vendedor",
        description: error instanceof Error ? error.message : "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setVendedorLoading(false);
    }
  };

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Super Admin - Acesso Restrito
            </CardTitle>
            <CardDescription>
              Faça login para acessar o painel administrativo
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAuth} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="admin@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={authLoading}
              >
                {authLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Entrando...
                  </>
                ) : (
                  "Entrar"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-destructive to-accent shadow-lg">
              <Shield className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-foreground">Super Admin</h1>
              <p className="text-muted-foreground">
                Gerenciamento completo do sistema
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ResetUsersButton />
            <Badge className="bg-destructive text-destructive-foreground px-4 py-2 text-sm">
              Acesso Restrito
            </Badge>
          </div>
        </div>

        {/* Main Tabs */}
        <Tabs defaultValue="usuarios" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="usuarios" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Usuários
            </TabsTrigger>
            <TabsTrigger value="numeros" className="flex items-center gap-2">
              <Phone className="h-4 w-4" />
              Números WhatsApp
            </TabsTrigger>
            <TabsTrigger value="evolution" className="flex items-center gap-2">
              <Smartphone className="h-4 w-4" />
              Evolution API
            </TabsTrigger>
          </TabsList>

          {/* Usuários Tab */}
          <TabsContent value="usuarios" className="space-y-6 mt-6">
            {/* Create Supervisor Card */}
            <Card className="border-primary bg-gradient-to-br from-primary/5 to-transparent">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserCog className="h-5 w-5 text-primary" />
                  Criar Conta de Supervisor
                </CardTitle>
                <CardDescription>
                  Supervisores podem visualizar todos os atendimentos e gerenciar vendedores
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateSupervisor} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="supervisor-nome">Nome Completo</Label>
                    <Input
                      id="supervisor-nome"
                      placeholder="Ex: João Silva"
                      value={supervisorNome}
                      onChange={(e) => setSupervisorNome(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="supervisor-email">Email</Label>
                    <Input
                      id="supervisor-email"
                      type="email"
                      placeholder="supervisor@exemplo.com"
                      value={supervisorEmail}
                      onChange={(e) => setSupervisorEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="supervisor-senha">Senha</Label>
                    <Input
                      id="supervisor-senha"
                      type="password"
                      placeholder="Mínimo 6 caracteres"
                      value={supervisorSenha}
                      onChange={(e) => setSupervisorSenha(e.target.value)}
                      required
                      minLength={6}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-primary hover:bg-primary/90"
                    disabled={supervisorLoading}
                  >
                    {supervisorLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Criando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="mr-2 h-4 w-4" />
                        Criar Supervisor
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Create Vendedor Card */}
            <Card className="border-success bg-gradient-to-br from-success/5 to-transparent">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-success" />
                  Criar Conta de Vendedor
                </CardTitle>
                <CardDescription>
                  Vendedores receberão uma especialidade definida depois pelo supervisor
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateVendedor} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="vendedor-nome">Nome Completo</Label>
                    <Input
                      id="vendedor-nome"
                      placeholder="Ex: Maria Santos"
                      value={vendedorNome}
                      onChange={(e) => setVendedorNome(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vendedor-email">Email</Label>
                    <Input
                      id="vendedor-email"
                      type="email"
                      placeholder="vendedor@exemplo.com"
                      value={vendedorEmail}
                      onChange={(e) => setVendedorEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vendedor-senha">Senha</Label>
                    <Input
                      id="vendedor-senha"
                      type="password"
                      placeholder="Mínimo 6 caracteres"
                      value={vendedorSenha}
                      onChange={(e) => setVendedorSenha(e.target.value)}
                      required
                      minLength={6}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-success hover:bg-success/90"
                    disabled={vendedorLoading}
                  >
                    {vendedorLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Criando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="mr-2 h-4 w-4" />
                        Criar Vendedor
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Assignment Management Card */}
            <Card className="border-accent bg-gradient-to-br from-accent/5 to-transparent">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-accent" />
                  Atribuir Vendedores a Supervisores
                </CardTitle>
                <CardDescription>
                  Gerencie a hierarquia de vendedores e supervisores
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Assignment Form */}
                <div className="space-y-4 rounded-lg border border-accent/30 bg-accent/5 p-4">
                  <h3 className="font-semibold text-foreground">Nova Atribuição</h3>
                  
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="select-supervisor">Supervisor</Label>
                      <Select value={selectedSupervisor} onValueChange={setSelectedSupervisor}>
                        <SelectTrigger id="select-supervisor">
                          <SelectValue placeholder="Selecione um supervisor" />
                        </SelectTrigger>
                        <SelectContent>
                          {supervisores.map((sup) => (
                            <SelectItem key={sup.id} value={sup.id}>
                              {sup.nome} ({sup.email})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="select-vendedor">Vendedor</Label>
                      <Select value={selectedVendedor} onValueChange={setSelectedVendedor}>
                        <SelectTrigger id="select-vendedor">
                          <SelectValue placeholder="Selecione um vendedor" />
                        </SelectTrigger>
                        <SelectContent>
                          {vendedores.map((vend) => (
                            <SelectItem key={vend.id} value={vend.id}>
                              {vend.nome} ({vend.email})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Button
                    onClick={handleAssignVendedor}
                    className="w-full bg-accent hover:bg-accent/90"
                    disabled={assignmentLoading || !selectedSupervisor || !selectedVendedor}
                  >
                    {assignmentLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Atribuindo...
                      </>
                    ) : (
                      <>
                        <UserPlus className="mr-2 h-4 w-4" />
                        Atribuir Vendedor
                      </>
                    )}
                  </Button>
                </div>

                {/* Current Assignments */}
                <div className="space-y-3">
                  <h3 className="font-semibold text-foreground">Atribuições Atuais</h3>
                  
                  {assignmentsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  ) : assignments.length === 0 ? (
                    <div className="text-center py-8 rounded-lg border border-dashed">
                      <Users className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">
                        Nenhuma atribuição cadastrada
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {assignments.map((assignment) => (
                        <div
                          key={assignment.id}
                          className="flex items-center justify-between p-4 rounded-lg border border-border bg-background hover:bg-accent/5 transition-colors"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <UserCog className="h-4 w-4 text-primary" />
                              <span className="font-medium text-foreground">
                                {assignment.supervisor?.nome || 'N/A'}
                              </span>
                              <span className="text-muted-foreground">→</span>
                              <User className="h-4 w-4 text-success" />
                              <span className="font-medium text-foreground">
                                {assignment.vendedor?.nome || 'N/A'}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              Supervisor: {assignment.supervisor?.email || 'N/A'} | 
                              Vendedor: {assignment.vendedor?.email || 'N/A'}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveAssignment(assignment.id)}
                            className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                          >
                            Remover
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Números WhatsApp Tab */}
          <TabsContent value="numeros" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Phone className="h-5 w-5 text-blue-500" />
                  Gerenciamento de Números WhatsApp
                </CardTitle>
                <CardDescription>
                  Cadastre e gerencie números WhatsApp (Principais e Pessoais) usando Meta Cloud API ou Evolution API.
                  Aqui você pode atribuir números pessoais a vendedores.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <WhatsAppNumberManager vendedores={vendedores} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Evolution API Tab */}
          <TabsContent value="evolution" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Smartphone className="h-5 w-5 text-green-500" />
                  Gerenciamento Evolution API
                </CardTitle>
                <CardDescription>
                  Configure a conexão com Evolution API e gerencie instâncias WhatsApp.
                  Esta aba é apenas para gerenciar instâncias. Para atribuir números a vendedores, use a aba "Números WhatsApp".
                </CardDescription>
              </CardHeader>
              <CardContent>
                <EvolutionInstanceManager />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
