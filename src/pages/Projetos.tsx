import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, FolderOpen, ChevronRight, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProject } from "@/hooks/useProject";
import { TRILHA_LABELS, countTrilhaProgress, type TrilhaId } from "@/data/agents";
import { useTrilhas } from "@/hooks/useTrilhas";
import { toast } from "sonner";

interface Project {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  trilha: TrilhaId | null;
  rows: { agent_id: string; completed: boolean; skipped: boolean }[];
}

const Projetos = () => {
  const { user, readOnly } = useAuth();
  const navigate = useNavigate();
  const { setProject, activeProjectId, loadProjects: reloadProjects } = useProject();
  const { nodesOf, promptPonte } = useTrilhas();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!user) return;
    loadProjects();
  }, [user]);

  const loadProjects = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("projects")
      .select("id, name, description, created_at, trilha")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (data) {
      const enriched = await Promise.all(
        data.map(async (p) => {
          const trilhaId = p.trilha as TrilhaId | null;

          const { data: progressRows } = await supabase
            .from("user_progress")
            .select("agent_id, completed, skipped")
            .eq("project_id", p.id);

          return { ...p, trilha: trilhaId, rows: progressRows || [] };
        })
      );
      setProjects(enriched);
    }
    setLoading(false);
  };

  const handleCreate = async () => {
    if (!newName.trim() || !user || readOnly) return;
    setCreating(true);
    const { data, error } = await supabase
      .from("projects")
      .insert({ user_id: user.id, name: newName.trim() })
      .select("id")
      .single();

    if (error || !data) {
      toast.error("Erro ao criar projeto");
      setCreating(false);
      return;
    }

    setNewName("");
    await reloadProjects();
    setProject(data.id);
    setCreating(false);
    navigate("/chat/sofia");
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto animate-fade-in">
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-display text-2xl text-foreground">Meus Projetos</h1>
        {promptPonte.length > 0 && !readOnly && (
          <Link to="/materiais" className="min-h-11 flex items-center text-sm font-semibold text-primary underline">
            Meus materiais
          </Link>
        )}
      </div>
      <p className="text-sm text-muted-foreground -mt-5 mb-6">
        Toque em um projeto para torná-lo o ativo. A trilha e as conversas com os robôs seguem sempre o projeto ativo.
      </p>

      {!readOnly && (
      <div className="flex gap-2 mb-8">
        <label htmlFor="projetos-novo-nome" className="sr-only">Nome do novo projeto</label>
        <input
          id="projetos-novo-nome"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          placeholder="Nome do novo projeto..."
          className="flex-1 min-w-0 rounded-xl border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          onClick={handleCreate}
          disabled={!newName.trim() || creating}
          className="px-4 py-2.5 rounded-xl bg-sage-dark text-primary-foreground text-sm font-semibold flex shrink-0 items-center gap-2 whitespace-nowrap disabled:opacity-50"
        >
          <Plus size={16} />
          Novo Projeto
        </button>
      </div>
      )}

      {projects.length === 0 ? (
        <div className="text-center py-16">
          <FolderOpen size={48} className="mx-auto text-muted-foreground/30 mb-4" />
          <p className="text-muted-foreground text-sm">{readOnly ? "Nenhum projeto por aqui." : "Nenhum projeto ainda. Crie o primeiro acima!"}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => {
            const trilhaInfo = p.trilha ? TRILHA_LABELS[p.trilha] : null;
            const isActive = p.id === activeProjectId;
            const { done: doneNodes, total: totalNodes } = countTrilhaProgress(nodesOf(p.trilha, p.id), p.rows);
            const pct = totalNodes > 0 ? Math.round((doneNodes / totalNodes) * 100) : 0;
            return (
              <div
                key={p.id}
                className={`min-w-0 bg-card rounded-2xl border transition-shadow hover:shadow-md ${
                  isActive ? "border-primary ring-1 ring-primary" : "border-border"
                }`}
              >
                <button
                  onClick={() => {
                    if (isActive) return;
                    setProject(p.id);
                    toast.success(`Projeto ativo: ${p.name}`);
                  }}
                  aria-pressed={isActive}
                  aria-label={isActive ? `${p.name}, projeto ativo` : `Tornar ${p.name} o projeto ativo`}
                  className="w-full text-left p-5 pb-3"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="font-bold text-foreground truncate">{p.name}</h2>
                      {trilhaInfo && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {trilhaInfo.emoji} {trilhaInfo.nome}
                        </p>
                      )}
                    </div>
                    {isActive ? (
                      <span className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                        <Check size={12} strokeWidth={3} />
                        Ativo
                      </span>
                    ) : (
                      <span className="shrink-0 px-2.5 py-1 rounded-full border border-border text-xs font-medium text-muted-foreground">
                        Tornar ativo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">
                    Criado em {new Date(p.created_at).toLocaleDateString("pt-BR")}
                    {trilhaInfo && totalNodes > 0 && ` · ${doneNodes} de ${totalNodes} etapas`}
                  </p>
                  {trilhaInfo ? (
                    <>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            background: "var(--gradient-progress)",
                          }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{pct}% da trilha</p>
                    </>
                  ) : (
                    <p className="text-xs text-primary">Trilha ainda não definida</p>
                  )}
                </button>
                <div className="flex items-center justify-between gap-3 px-5 pb-4">
                  <button
                    onClick={() => navigate(`/projetos/${p.id}`)}
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Ver conversas
                    <ChevronRight size={14} />
                  </button>
                  {isActive && !readOnly && (
                    <button
                      onClick={() => navigate("/trilha")}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Abrir trilha
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Projetos;
