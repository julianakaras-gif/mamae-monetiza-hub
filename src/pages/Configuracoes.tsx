import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Plus, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProject } from "@/hooks/useProject";
import { useAdmin } from "@/hooks/useAdmin";
import { countTrilhaProgress } from "@/data/agents";
import { useTrilhas } from "@/hooks/useTrilhas";
import { accessUntilLabel, cancelMode, planDisplay } from "@/lib/planInfo";
import { useMessageUsage } from "@/hooks/useMessageUsage";
import { usageLabel, usagePercent } from "@/lib/messageUsage";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const Configuracoes = () => {
  const { user, profile, signOut } = useAuth();
  const { projects, activeProjectId, createProject } = useProject();
  const { nodesOf } = useTrilhas();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();

  // Section 1
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [savingPersonal, setSavingPersonal] = useState(false);

  // Section 2
  const [companyName, setCompanyName] = useState("");
  const [niche, setNiche] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [savingBusiness, setSavingBusiness] = useState(false);

  // Section 3
  const [projectProgress, setProjectProgress] = useState<Record<string, { agent_id: string; completed: boolean; skipped: boolean }[]>>({});
  const [showNewProject, setShowNewProject] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  // Section 5
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name || "");
      setPhone((profile as any).phone || "");
      setInstagram((profile as any).instagram_handle || "");
      setCompanyName((profile as any).company_name || "");
      setNiche((profile as any).niche || "");
      setTargetAudience((profile as any).target_audience || "");
    }
  }, [profile]);

  useEffect(() => {
    if (!user || projects.length === 0) return;
    loadProgress();
  }, [user, projects]);

  async function loadProgress() {
    if (!user) return;
    const { data } = await supabase
      .from("user_progress")
      .select("agent_id, project_id, completed, skipped")
      .eq("user_id", user.id);
    const rows: Record<string, { agent_id: string; completed: boolean; skipped: boolean }[]> = {};
    data?.forEach((r) => {
      const pid = r.project_id || "__none__";
      (rows[pid] ||= []).push(r);
    });
    setProjectProgress(rows);
  }

  async function savePersonal() {
    if (!user || !name.trim()) return;
    setSavingPersonal(true);
    await supabase.from("profiles").update({
      name: name.trim(),
      phone: phone.trim() || null,
      instagram_handle: instagram.trim() || null,
    }).eq("id", user.id);
    toast.success("Dados salvos com sucesso.");
    setSavingPersonal(false);
  }

  async function saveBusiness() {
    if (!user) return;
    setSavingBusiness(true);
    await supabase.from("profiles").update({
      company_name: companyName.trim() || null,
      niche: niche.trim() || null,
      target_audience: targetAudience.trim() || null,
    }).eq("id", user.id);
    toast.success("Dados do negócio salvos.");
    setSavingBusiness(false);
  }

  async function handleChangePassword() {
    setPasswordError("");
    if (newPassword.length < 6) {
      setPasswordError("A senha deve ter no mínimo 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("As senhas não coincidem.");
      return;
    }
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPasswordError("Erro ao alterar senha. Tente novamente.");
    } else {
      toast.success("Senha alterada com sucesso.");
      setNewPassword("");
      setConfirmPassword("");
    }
    setSavingPassword(false);
  }

  async function handleCreateProject() {
    if (!newName.trim()) return;
    setCreating(true);
    const result = await createProject(newName.trim(), newDesc.trim() || undefined);
    if (result) {
      setShowNewProject(false);
      setNewName("");
      setNewDesc("");
    }
    setCreating(false);
  }

  async function handleLogout() {
    await signOut();
    navigate("/login");
  }

  const plan = planDisplay((profile as any)?.subscription_plan, (profile as any)?.access_source);
  const messagesUsed = useMessageUsage();
  const accessUntil = accessUntilLabel((profile as any)?.access_until);
  const cancel = cancelMode((profile as any)?.access_source);
  const isActive = profile?.subscription_status === "active";

  const cardStyle = "bg-card rounded-2xl p-7 mb-5";
  const cardBorder = { border: "1px solid hsl(var(--border))" };
  const labelStyle = "block text-xs uppercase tracking-widest mb-1.5";
  const inputStyle = "w-full rounded-xl border px-3 py-2.5 bg-card focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="min-h-screen p-6 md:p-10 max-w-2xl mx-auto animate-fade-in" style={{ backgroundColor: "hsl(var(--background))" }}>
      <h1 className="font-display" style={{ fontSize: 32, color: "hsl(var(--primary))" }}>Configurações</h1>
      <p className="mb-8" style={{ fontSize: 15, color: "hsl(var(--muted-foreground))" }}>
        Gerencie sua conta, seus dados e seu plano.
      </p>

      {/* SEÇÃO 1 - Dados pessoais */}
      <div className={cardStyle} style={cardBorder}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display" style={{ fontSize: 20, color: "hsl(var(--primary))" }}>Dados pessoais</h2>
          <button
            onClick={savePersonal}
            disabled={savingPersonal}
            className="font-medium text-primary-foreground transition-all hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "hsl(var(--primary))", borderRadius: 12, fontSize: 14, padding: "8px 18px" }}
          >
            {savingPersonal ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label htmlFor="config-name" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Nome completo *</label>
            <input id="config-name" value={name} onChange={(e) => setName(e.target.value)} className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
          </div>
          <div>
            <label htmlFor="config-email" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Email</label>
            <input id="config-email" value={profile?.email || ""} readOnly className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))", color: "hsl(var(--muted-foreground))" }} />
          </div>
          <div>
            <label htmlFor="config-phone" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Telefone / WhatsApp</label>
            <input id="config-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
          </div>
          <div>
            <label htmlFor="config-instagram" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Instagram</label>
            <input id="config-instagram" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@seuperfil" className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
          </div>
        </div>
      </div>

      {/* SEÇÃO 2 - Dados do negócio */}
      <div className={cardStyle} style={cardBorder}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display" style={{ fontSize: 20, color: "hsl(var(--primary))" }}>Dados do negócio</h2>
          <button
            onClick={saveBusiness}
            disabled={savingBusiness}
            className="font-medium text-primary-foreground transition-all hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "hsl(var(--primary))", borderRadius: 12, fontSize: 14, padding: "8px 18px" }}
          >
            {savingBusiness ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
        <div className="rounded-lg p-3 mb-5" style={{ backgroundColor: "hsl(var(--secondary) / 0.25)", borderRadius: 8 }}>
          <p style={{ fontSize: 13, color: "hsl(var(--primary))" }}>
            Essas informações são usadas pelos agentes de conteúdo para personalizar os resultados sem você precisar repetir.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <label htmlFor="config-company" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Nome da empresa / marca</label>
            <input id="config-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
          </div>
          <div>
            <label htmlFor="config-niche" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Nicho principal</label>
            <input id="config-niche" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Ex: coaching, artesanato, educação infantil" className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
          </div>
          <div>
            <label htmlFor="config-audience" className={labelStyle} style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Público-alvo</label>
            <textarea
              id="config-audience"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="Descreva sua cliente ideal em 1 ou 2 frases"
              rows={3}
              className={`${inputStyle} resize-none`}
              style={{ fontSize: 15, borderColor: "hsl(var(--border))" }}
            />
          </div>
        </div>
      </div>

      {/* SEÇÃO 3 - Meus projetos */}
      <div className={cardStyle} style={cardBorder}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display" style={{ fontSize: 20, color: "hsl(var(--primary))" }}>Meus projetos</h2>
          <button
            onClick={() => navigate("/home")}
            className="font-medium transition-all hover:opacity-80"
            style={{ border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 14, padding: "8px 18px", color: "hsl(var(--primary))", backgroundColor: "transparent" }}
          >
            Ir para projetos
          </button>
        </div>
        <div className="space-y-0">
          {projects.map((project, idx) => (
            <div key={project.id}>
              <div className="py-3">
                <div className="flex items-center gap-2">
                  <span className="font-bold" style={{ fontSize: 15, color: "hsl(var(--primary))" }}>{project.name}</span>
                  {project.id === activeProjectId && (
                    <span className="px-2 py-0.5 font-medium" style={{ backgroundColor: "hsl(var(--secondary))", color: "hsl(var(--primary))", borderRadius: 20, fontSize: 11 }}>
                      Ativo
                    </span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
                  {(() => {
                    const { done, total } = countTrilhaProgress(nodesOf(project.trilha, project.id), projectProgress[project.id] || []);
                    return total > 0 ? `${done} de ${total} etapas` : "Trilha ainda não definida";
                  })()}
                </p>
                <p style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                  Criado em {project.created_at ? new Date(project.created_at).toLocaleDateString("pt-BR") : "..."}
                </p>
              </div>
              {idx < projects.length - 1 && <div style={{ borderTop: "1px solid hsl(var(--border))" }} />}
            </div>
          ))}
        </div>
        <button
          onClick={() => setShowNewProject(true)}
          className="flex items-center gap-2 mt-4 font-medium transition-all hover:opacity-80"
          style={{ color: "hsl(var(--primary))", fontSize: 14 }}
        >
          <Plus size={16} /> Criar novo projeto
        </button>
      </div>

      {/* SEÇÃO 4 - Meu plano */}
      <div className={cardStyle} style={cardBorder}>
        <h2 className="font-display mb-4" style={{ fontSize: 20, color: "hsl(var(--primary))" }}>Meu plano</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
          <span className="font-display" style={{ fontSize: 24, color: "hsl(var(--primary))" }}>{plan.title}</span>
          {isActive && (
            <span className="px-2 py-0.5 font-medium" style={{ backgroundColor: "hsl(var(--secondary))", color: "hsl(var(--primary))", borderRadius: 20, fontSize: 11 }}>
              Ativo
            </span>
          )}
        </div>
        {plan.note && (
          <p className="mb-2" style={{ fontSize: 14, color: "hsl(var(--primary))" }}>
            {plan.note}
          </p>
        )}
        {accessUntil && (
          <p className="mb-2 font-medium" style={{ fontSize: 14, color: "hsl(var(--primary))" }}>
            {accessUntil}
          </p>
        )}
        <p className="mb-4" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
          Cadastrado em {profile ? new Date((profile as any).created_at).toLocaleDateString("pt-BR") : "..."}
        </p>
        {messagesUsed !== null && (
          <div className="mb-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 mb-1.5">
              <span className="font-medium" style={{ fontSize: 14, color: "hsl(var(--primary))" }}>
                {usageLabel(messagesUsed)}
              </span>
              <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>Renova no dia 1º</span>
            </div>
            <Progress value={usagePercent(messagesUsed)} className="h-2" aria-label="Mensagens usadas neste mês" />
          </div>
        )}
        <ul className="space-y-2 mb-6">
          {[
            "Acesso a todos os agentes",
            "Histórico de conversas salvo por projeto",
            "Serena disponível a qualquer momento",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2" style={{ fontSize: 15, color: "hsl(var(--primary))" }}>
              <Check size={16} style={{ color: "hsl(var(--muted-foreground))" }} /> {item}
            </li>
          ))}
        </ul>
        {cancel === "kiwify" && (
          <p style={{ fontSize: 14, color: "hsl(var(--muted-foreground))" }}>
            Para cancelar sua assinatura, use o link do e-mail de compra da Kiwify ou fale comigo.
          </p>
        )}
      </div>

      {/* SEÇÃO 5 - Segurança */}
      <div className={cardStyle} style={cardBorder}>
        <h2 className="font-display mb-4" style={{ fontSize: 20, color: "hsl(var(--primary))" }}>Segurança</h2>
        <p className="mb-3 font-medium" style={{ fontSize: 15, color: "hsl(var(--primary))" }}>Alterar senha</p>
        <div className="space-y-3 max-w-sm">
          <label htmlFor="config-new-password" className="sr-only">Nova senha</label>
          <input
            id="config-new-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nova senha"
            className={inputStyle}
            style={{ fontSize: 15, borderColor: "hsl(var(--border))" }}
          />
          <label htmlFor="config-confirm-password" className="sr-only">Confirmar nova senha</label>
          <input
            id="config-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirmar nova senha"
            className={inputStyle}
            style={{ fontSize: 15, borderColor: "hsl(var(--border))" }}
          />
          {passwordError && <p style={{ fontSize: 13, color: "hsl(var(--primary))" }}>{passwordError}</p>}
          <button
            onClick={handleChangePassword}
            disabled={savingPassword}
            className="font-medium text-primary-foreground transition-all hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "hsl(var(--primary))", borderRadius: 12, fontSize: 14, padding: "8px 18px" }}
          >
            {savingPassword ? "Alterando..." : "Alterar senha"}
          </button>
        </div>
      </div>

      {/* Admin link */}
      {isAdmin && (
        <div className="mb-4">
          <button
            onClick={() => navigate("/admin")}
            className="flex items-center gap-2 font-medium transition-all hover:opacity-80"
            style={{ border: "1px solid hsl(var(--gold))", borderRadius: 12, fontSize: 15, padding: "10px 24px", color: "hsl(var(--primary))", backgroundColor: "hsl(var(--gold) / 0.1)" }}
          >
            <Shield size={16} style={{ color: "hsl(var(--gold))" }} /> Painel Admin
          </button>
        </div>
      )}

      {/* RODAPÉ */}
      <div className="mt-4 mb-10">
        <button
          onClick={handleLogout}
          className="font-medium transition-all hover:opacity-80"
          style={{ border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 15, padding: "10px 24px", color: "hsl(var(--primary))", backgroundColor: "transparent" }}
        >
          Sair da conta
        </button>
      </div>

      {/* Modal novo projeto */}
      <Dialog open={showNewProject} onOpenChange={(v) => !v && setShowNewProject(false)}>
        <DialogContent className="bg-card p-8" style={{ borderRadius: 20, maxWidth: 460 }}>
          <DialogHeader>
            <DialogTitle className="font-display" style={{ fontSize: 24, color: "hsl(var(--primary))" }}>Novo projeto</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <label htmlFor="config-new-project-name" className="block text-sm font-medium mb-1.5" style={{ color: "hsl(var(--primary))" }}>Nome do projeto *</label>
              <input id="config-new-project-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Meu curso de meditação" className={inputStyle} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
            </div>
            <div>
              <label htmlFor="config-new-project-desc" className="block text-sm font-medium mb-1.5" style={{ color: "hsl(var(--primary))" }}>Descrição (opcional)</label>
              <textarea id="config-new-project-desc" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Curso para mulheres que querem meditar" rows={3} className={`${inputStyle} resize-none`} style={{ fontSize: 15, borderColor: "hsl(var(--border))" }} />
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={() => setShowNewProject(false)} className="flex-1 py-2.5 font-medium" style={{ color: "hsl(var(--muted-foreground))", fontSize: 15 }}>Cancelar</button>
            <button onClick={handleCreateProject} disabled={!newName.trim() || creating} className="flex-1 py-2.5 font-medium text-primary-foreground disabled:opacity-50" style={{ backgroundColor: "hsl(var(--primary))", borderRadius: 12, fontSize: 15 }}>
              {creating ? "Criando..." : "Criar projeto"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Configuracoes;
