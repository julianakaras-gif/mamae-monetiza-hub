import { useState, useEffect, useMemo } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";
import { AGENTS } from "@/data/agents";
import { ArrowLeft, Search, ChevronUp, ChevronDown, Users, FolderOpen, CheckCircle, Activity, X, UserPlus, Pencil, Upload, Mail, Download, LogIn, UserCheck, UserX, MailCheck } from "lucide-react";
import CreateAlunaModal from "@/components/CreateAlunaModal";
import EditAlunaModal from "@/components/EditAlunaModal";
import { deliverFile } from "@/lib/download";
import {
  ACCESS_FILTERS,
  ALL_PLANS,
  accessCounters,
  accessUntilLabel,
  buildStudentsCsv,
  compareLastAccess,
  dateBrasilia,
  lastAccessLabel,
  filterStudents,
  planOptions,
  parseAccessFilter,
  passwordLabel,
  type AccessStudent,
} from "@/lib/adminAccess";

const ALL_AGENTS = Object.values(AGENTS);
const TOTAL_AGENTS = ALL_AGENTS.length;

type SortKey = "name" | "created_at" | "progress" | "last_access";
type SortDir = "asc" | "desc";

interface Aluna {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  instagram_handle: string | null;
  niche: string | null;
  target_audience: string | null;
  subscription_plan: string | null;
  subscription_status: string;
  created_at: string;
  access_until: string | null;
  access_source: string | null;
  migration_email_sent_at: string | null;
  password_set_at: string | null;
  last_access_at: string | null;
  password_login: boolean;
  projects: { id: string; name: string; created_at: string | null }[];
  progress: { agent_id: string; completed: boolean }[];
}

function progressPercent(a: Aluna) {
  return Math.round((a.progress.filter((p) => p.completed).length / TOTAL_AGENTS) * 100);
}

function toAccess(a: Aluna): AccessStudent {
  return { ...a, projectCount: a.projects.length, progressPct: progressPercent(a) };
}

const AdminPage = () => {
  const { isAdmin, loading: adminLoading } = useAdmin();
  const navigate = useNavigate();
  const [alunas, setAlunas] = useState<Aluna[]>([]);
  const [sessions30d, setSessions30d] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selectedAluna, setSelectedAluna] = useState<Aluna | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editAluna, setEditAluna] = useState<Aluna | null>(null);
  const [accessError, setAccessError] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const accessFilter = parseAccessFilter(searchParams.get("filtro"));
  const planFilter = searchParams.get("plano") || ALL_PLANS;
  const search = searchParams.get("busca") || "";

  function setListParam(key: string, value: string, defaultValue = "") {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === defaultValue) next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  }

  function setAccessFilter(id: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id === "todas") next.delete("filtro");
      else next.set("filtro", id);
      return next;
    }, { replace: true });
  }

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin]);

  async function loadData() {
    setLoading(true);

    const { data: profiles } = await (supabase
      .from("profiles")
      .select("id, name, email, phone, instagram_handle, niche, target_audience, subscription_plan, subscription_status, created_at, access_until, access_source, migration_email_sent_at, password_set_at") as any)
      .eq("is_admin", false)
      .order("created_at", { ascending: false });

    const { data: projects } = await supabase
      .from("projects")
      .select("id, name, created_at, user_id");

    const { data: progress } = await supabase
      .from("user_progress")
      .select("user_id, agent_id, completed");

    // Último acesso real e login com senha: só a administradora consegue ler.
    const { data: access, error: accessErr } = await (supabase as any).rpc("admin_student_access");
    setAccessError(!!accessErr);
    const accessById = new Map<string, { last_access_at: string | null; password_login: boolean }>(
      ((access as any[]) || []).map((r) => [r.user_id, r]),
    );

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const { data: recentSessions } = await supabase
      .from("agent_sessions")
      .select("user_id")
      .gte("started_at", thirtyDaysAgo.toISOString());

    const activeUsers = new Set((recentSessions || []).map((s) => s.user_id));
    setSessions30d(activeUsers);

    const mapped: Aluna[] = (profiles || []).map((p) => ({
      ...p,
      last_access_at: accessById.get(p.id)?.last_access_at ?? null,
      password_login: accessById.get(p.id)?.password_login ?? false,
      projects: (projects || []).filter((pr) => pr.user_id === p.id).map(({ id, name, created_at }) => ({ id, name, created_at })),
      progress: (progress || []).filter((pr) => pr.user_id === p.id),
    }));

    setAlunas(mapped);
    setLoading(false);
  }

  const filtered = useMemo(() => {
    let list = filterStudents(alunas.map((a) => ({ ...a, ...toAccess(a) })), accessFilter, planFilter, search);
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = (a.name || "").localeCompare(b.name || "");
      else if (sortKey === "created_at") cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      else if (sortKey === "last_access") cmp = compareLastAccess(a, b);
      else if (sortKey === "progress") {
        const pa = a.progress.filter((p) => p.completed).length;
        const pb = b.progress.filter((p) => p.completed).length;
        cmp = pa - pb;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [alunas, search, sortKey, sortDir, accessFilter, planFilter]);

  const counters = useMemo(() => accessCounters(alunas.map(toAccess)), [alunas]);
  const plans = useMemo(() => planOptions(alunas), [alunas]);

  function downloadCsv() {
    const csv = buildStudentsCsv(filtered.map(toAccess));
    const day = dateBrasilia(new Date().toISOString()).split("/").reverse().join("-");
    void deliverFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), `alunas-${accessFilter}-${day}.csv`);
  }

  const totalProjects = alunas.reduce((s, a) => s + a.projects.length, 0);
  const totalDone = alunas.reduce((s, a) => s + a.progress.filter((p) => p.completed).length, 0);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "last_access" ? "desc" : "asc"); }
  }

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return null;
    return sortDir === "asc" ? <ChevronUp size={14} /> : <ChevronDown size={14} />;
  }

  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "hsl(var(--background))" }}>
        <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: "hsl(var(--muted-foreground))", borderTopColor: "transparent" }} />
      </div>
    );
  }

  if (!isAdmin) return <Navigate to="/trilha" replace />;

  return (
    <div className="min-h-screen" style={{ backgroundColor: "hsl(var(--background))" }}>
      {/* Header */}
      <div style={{ backgroundColor: "hsl(var(--primary))" }} className="px-6 py-5 md:px-10">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className="font-display text-primary-foreground" style={{ fontSize: 28 }}>Painel Admin - desperta</h1>
            <p style={{ fontSize: 14, color: "hsl(var(--primary-foreground) / 0.8)" }}>
              {alunas.length} aluna{alunas.length !== 1 ? "s" : ""} cadastrada{alunas.length !== 1 ? "s" : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              onClick={() => navigate("/admin/aviso")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-primary-foreground font-medium text-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              <Mail size={16} /> Enviar aviso
            </button>
            <button
              onClick={() => navigate("/admin/boas-vindas")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-primary-foreground font-medium text-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              <Mail size={16} /> Enviar boas-vindas
            </button>
            <button
              onClick={() => navigate("/admin/importar")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-primary-foreground font-medium text-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              <Upload size={16} /> Importar alunas
            </button>
            <button
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-primary-foreground font-medium text-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              <UserPlus size={16} /> Nova aluna
            </button>
            <button
              onClick={() => navigate("/home")}
              className="flex items-center gap-2 min-h-11 pr-3 text-primary-foreground font-medium transition-opacity hover:opacity-80"
              style={{ fontSize: 14 }}
            >
              <ArrowLeft size={16} /> Voltar ao app
            </button>
          </div>
        </div>
      </div>

      <div className="px-6 md:px-10 py-8 max-w-7xl mx-auto">
        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: "Total de alunas", value: alunas.length, icon: Users },
            { label: "Projetos criados", value: totalProjects, icon: FolderOpen },
            { label: "Agentes concluídos", value: totalDone, icon: CheckCircle },
            { label: "Ativas (30 dias)", value: sessions30d.size, icon: Activity },
          ].map((c) => (
            <div
              key={c.label}
              className="bg-card rounded-2xl p-5"
              style={{ border: "1px solid hsl(var(--border))", borderLeft: "4px solid hsl(var(--gold))" }}
            >
              <div className="flex items-center gap-2 mb-2">
                <c.icon size={18} style={{ color: "hsl(var(--muted-foreground))" }} />
                <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }} className="uppercase tracking-widest">{c.label}</span>
              </div>
              <p className="font-display" style={{ fontSize: 28, color: "hsl(var(--primary))" }}>{c.value}</p>
            </div>
          ))}
        </div>

        {/* Acessos */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: "Entraram hoje", value: counters.today, icon: LogIn },
            { label: "Já entraram (total)", value: counters.entered, icon: UserCheck },
            { label: "Ainda não entraram", value: counters.never, icon: UserX },
            { label: "Boas-vindas enviadas", value: counters.welcomed, icon: MailCheck },
          ].map((c) => (
            <div
              key={c.label}
              className="bg-card rounded-2xl p-5"
              style={{ border: "1px solid hsl(var(--border))", borderLeft: "4px solid hsl(var(--gold))" }}
            >
              <div className="flex items-center gap-2 mb-2">
                <c.icon size={18} style={{ color: "hsl(var(--muted-foreground))" }} />
                <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }} className="uppercase tracking-widest">{c.label}</span>
              </div>
              <p className="font-display" style={{ fontSize: 28, color: "hsl(var(--primary))" }}>{loading ? "-" : c.value}</p>
            </div>
          ))}
        </div>

        {accessError && (
          <p role="alert" className="mb-5 rounded-xl px-4 py-3" style={{ fontSize: 14, border: "1px solid hsl(var(--border))", color: "hsl(var(--primary))" }}>
            Não foi possível carregar os acessos agora. Os números de acesso e a coluna Último acesso podem estar incompletos; recarregue a página.
          </p>
        )}

        {/* Search */}
        <div className="relative mb-5">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "hsl(var(--muted-foreground))" }} />
          <input
            value={search}
            onChange={(e) => setListParam("busca", e.target.value)}
            aria-label="Buscar por nome, e-mail ou nicho"
            placeholder="Buscar por nome, e-mail ou nicho..."
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-card focus:outline-none focus:ring-2 focus:ring-ring"
            style={{ fontSize: 15, border: "1px solid hsl(var(--border))" }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-5">
          {ACCESS_FILTERS.map((f) => {
            const on = accessFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setAccessFilter(f.id)}
                className="px-4 py-2 rounded-full text-sm font-medium transition-colors"
                style={{
                  border: "1px solid hsl(var(--border))",
                  backgroundColor: on ? "hsl(var(--primary))" : "hsl(var(--card))",
                  color: on ? "hsl(var(--primary-foreground))" : "hsl(var(--primary))",
                }}
              >
                {f.label}
              </button>
            );
          })}
          <span className="ml-1" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
            {loading ? "" : `${filtered.length} na lista`}
          </span>
          <button
            type="button"
            onClick={downloadCsv}
            disabled={loading || filtered.length === 0}
            className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))" }}
          >
            <Download size={16} /> Baixar lista (CSV)
          </button>
        </div>

        <div role="group" aria-label="Filtrar por plano" className="flex flex-wrap items-center gap-2 mb-5">
          <span className="text-sm font-medium text-primary">Plano:</span>
          {plans.map((p) => {
            const on = planFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => setListParam("plano", p.id, ALL_PLANS)}
                className="px-4 py-2 rounded-full text-sm font-medium transition-colors"
                style={{
                  border: "1px solid hsl(var(--border))",
                  backgroundColor: on ? "hsl(var(--primary))" : "hsl(var(--card))",
                  color: on ? "hsl(var(--primary-foreground))" : "hsl(var(--primary))",
                }}
              >
                {p.label} ({loading ? "-" : p.count})
              </button>
            );
          })}
          <span className="text-xs text-muted-foreground">Contagens totais por plano</span>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: "hsl(var(--muted-foreground))", borderTopColor: "transparent" }} />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block bg-card rounded-2xl overflow-x-auto" style={{ border: "1px solid hsl(var(--border))" }}>
              <table className="w-full text-left" style={{ fontSize: 14 }}>
                <thead>
                  <tr style={{ backgroundColor: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))" }}>
                    {[
                      { label: "Nome", key: "name" as SortKey },
                      { label: "E-mail", key: null },
                      { label: "Instagram", key: null },
                      { label: "Nicho", key: null },
                      { label: "Plano", key: null },
                      { label: "Acesso até", key: null },
                      { label: "Senha criada", key: null },
                      { label: "Último acesso", key: "last_access" as SortKey },
                      { label: "Projetos", key: null },
                      { label: "Progresso", key: "progress" as SortKey },
                      { label: "Cadastro", key: "created_at" as SortKey },
                    ].map((col) => (
                      <th
                        key={col.label}
                        className={`px-4 py-3 font-medium ${col.key ? "cursor-pointer select-none" : ""}`}
                        onClick={col.key ? () => toggleSort(col.key!) : undefined}
                      >
                        <span className="flex items-center gap-1">
                          {col.label}
                          {col.key && <SortIcon col={col.key} />}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a) => {
                    const pct = progressPercent(a);
                    return (
                      <tr
                        key={a.id}
                        className="cursor-pointer transition-colors"
                        style={{ borderBottom: "1px solid hsl(var(--border))" }}
                        onClick={() => setSelectedAluna(a)}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "hsl(var(--secondary) / 0.2)")}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "")}
                      >
                        <td className="px-4 py-3 font-medium" style={{ color: "hsl(var(--primary))" }}>{a.name || "-"}</td>
                        <td className="px-4 py-3" style={{ color: "hsl(var(--foreground))" }}>{a.email || "-"}</td>
                        <td className="px-4 py-3">
                          {a.instagram_handle ? (
                            <a
                              href={`https://instagram.com/${a.instagram_handle.replace("@", "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                              style={{ color: "hsl(var(--primary))" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              @{a.instagram_handle.replace("@", "")}
                            </a>
                          ) : "-"}
                        </td>
                        <td className="px-4 py-3" style={{ color: "hsl(var(--foreground))" }}>{a.niche || "-"}</td>
                        <td className="px-4 py-3">
                          <span
                            className="px-2 py-0.5 rounded-full text-xs font-medium"
                            style={{
                              backgroundColor: a.subscription_status === "active" ? "hsl(var(--secondary))" : "hsl(var(--muted))",
                              color: a.subscription_status === "active" ? "hsl(var(--primary))" : "hsl(var(--primary))",
                            }}
                          >
                            {a.subscription_plan || "Sem plano"}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap" style={{ color: "hsl(var(--foreground))" }}>{accessUntilLabel(a.access_until)}</td>
                        <td className="px-4 py-3 whitespace-nowrap" style={{ color: "hsl(var(--foreground))" }}>{passwordLabel(a)}</td>
                        <td className="px-4 py-3 whitespace-nowrap" style={{ color: "hsl(var(--foreground))" }}>{lastAccessLabel(a.last_access_at)}</td>
                        <td className="px-4 py-3 text-center">{a.projects.length}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: "hsl(var(--secondary) / 0.3)" }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--gradient-progress)" }} />
                            </div>
                            <span className="text-xs font-medium" style={{ color: "hsl(var(--primary))", minWidth: 32 }}>{pct}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3" style={{ color: "hsl(var(--foreground))" }}>
                          {new Date(a.created_at).toLocaleDateString("pt-BR")}
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr><td colSpan={11} className="text-center py-10" style={{ color: "hsl(var(--muted-foreground))" }}>Nenhuma aluna encontrada.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden space-y-3">
              {filtered.map((a) => {
                const pct = progressPercent(a);
                return (
                  <div
                    key={a.id}
                    className="bg-card rounded-2xl p-4 cursor-pointer"
                    style={{ border: "1px solid hsl(var(--border))" }}
                    onClick={() => setSelectedAluna(a)}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium" style={{ color: "hsl(var(--primary))", fontSize: 15 }}>{a.name || "-"}</p>
                      <span
                        className="px-2 py-0.5 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor: a.subscription_status === "active" ? "hsl(var(--secondary))" : "hsl(var(--muted))",
                          color: a.subscription_status === "active" ? "hsl(var(--primary))" : "hsl(var(--primary))",
                        }}
                      >
                        {a.subscription_plan || "Sem plano"}
                      </span>
                    </div>
                    <p style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{a.email}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: "hsl(var(--secondary) / 0.3)" }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--gradient-progress)" }} />
                      </div>
                      <span className="text-xs font-medium" style={{ color: "hsl(var(--primary))" }}>{pct}%</span>
                    </div>
                    <div className="flex items-center gap-4 mt-2" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                      <span>{a.projects.length} projeto{a.projects.length !== 1 ? "s" : ""}</span>
                      <span>{new Date(a.created_at).toLocaleDateString("pt-BR")}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                      <span>Senha criada: {passwordLabel(a)}</span>
                      <span>Acesso até: {accessUntilLabel(a.access_until)}</span>
                      <span>Último acesso: {lastAccessLabel(a.last_access_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Detail drawer */}
      {selectedAluna && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-wine-dark/40" onClick={() => setSelectedAluna(null)} />
          <div
            className="relative w-full max-w-md h-full overflow-y-auto animate-fade-in"
            style={{ backgroundColor: "hsl(var(--background))" }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between p-5" style={{ backgroundColor: "hsl(var(--primary))" }}>
              <h2 className="font-display text-primary-foreground" style={{ fontSize: 20 }}>{selectedAluna.name || "Sem nome"}</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setEditAluna(selectedAluna)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  style={{ backgroundColor: "hsl(var(--primary))" }}
                >
                  <Pencil size={14} /> Editar
                </button>
                <button onClick={() => setSelectedAluna(null)} className="text-primary-foreground hover:opacity-80"><X size={20} /></button>
              </div>
            </div>
            <div className="p-5 space-y-5">
              {/* Info */}
              <div className="bg-card rounded-2xl p-5 space-y-3" style={{ border: "1px solid hsl(var(--border))" }}>
                <Info label="E-mail" value={selectedAluna.email} />
                <Info label="Telefone" value={selectedAluna.phone} />
                <Info label="Instagram" value={selectedAluna.instagram_handle ? `@${selectedAluna.instagram_handle.replace("@", "")}` : null} link={selectedAluna.instagram_handle ? `https://instagram.com/${selectedAluna.instagram_handle.replace("@", "")}` : undefined} />
                <Info label="Nicho" value={selectedAluna.niche} />
                <Info label="Público-alvo" value={selectedAluna.target_audience} />
                <Info label="Plano" value={selectedAluna.subscription_plan || "Sem plano"} />
                <Info label="Acesso até" value={accessUntilLabel(selectedAluna.access_until)} />
                <Info label="Cadastro" value={new Date(selectedAluna.created_at).toLocaleDateString("pt-BR")} />
                <Info label="Senha criada" value={passwordLabel(selectedAluna)} />
                <Info label="Último acesso" value={lastAccessLabel(selectedAluna.last_access_at)} />
              </div>

              {/* Projects */}
              <div className="bg-card rounded-2xl p-5" style={{ border: "1px solid hsl(var(--border))" }}>
                <h3 className="font-display mb-3" style={{ fontSize: 16, color: "hsl(var(--primary))" }}>
                  Projetos ({selectedAluna.projects.length})
                </h3>
                {selectedAluna.projects.length === 0 ? (
                  <p style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>Nenhum projeto criado.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedAluna.projects.map((pr) => (
                      <div key={pr.id} className="flex items-center justify-between py-1.5" style={{ borderBottom: "1px solid hsl(var(--border))" }}>
                        <span style={{ fontSize: 14, color: "hsl(var(--primary))" }}>{pr.name}</span>
                        <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                          {pr.created_at ? new Date(pr.created_at).toLocaleDateString("pt-BR") : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Agent progress */}
              <div className="bg-card rounded-2xl p-5" style={{ border: "1px solid hsl(var(--border))" }}>
                <h3 className="font-display mb-3" style={{ fontSize: 16, color: "hsl(var(--primary))" }}>
                  Progresso por agente ({selectedAluna.progress.filter((p) => p.completed).length}/{TOTAL_AGENTS})
                </h3>
                <div className="grid grid-cols-2 gap-1">
                  {ALL_AGENTS.map((ag) => {
                    const done = selectedAluna.progress.some((p) => p.agent_id === ag.id && p.completed);
                    const started = selectedAluna.progress.some((p) => p.agent_id === ag.id && !p.completed);
                    return (
                      <div key={ag.id} className="flex items-center gap-1.5 py-0.5" style={{ fontSize: 13 }}>
                        <span>{done ? "✓" : started ? "⏳" : "○"}</span>
                        <span style={{ color: done ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))" }}>{ag.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <CreateAlunaModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={loadData} />
      <EditAlunaModal
        open={!!editAluna}
        aluna={editAluna}
        onClose={() => setEditAluna(null)}
        onSuccess={async () => {
          await loadData();
          if (editAluna) {
            // refresh selected drawer with new data
            const updated = (await (supabase
              .from("profiles")
              .select("id, name, email, phone, instagram_handle, niche, target_audience, subscription_plan, subscription_status, created_at") as any)
              .eq("id", editAluna.id)
              .single()).data;
            if (updated && selectedAluna) {
              setSelectedAluna({ ...selectedAluna, ...updated });
            }
          }
        }}
      />
    </div>
  );
};

function Info({ label, value, link }: { label: string; value: string | null; link?: string }) {
  return (
    <div>
      <span className="text-xs uppercase tracking-widest" style={{ color: "hsl(var(--muted-foreground))" }}>{label}</span>
      {link ? (
        <a href={link} target="_blank" rel="noopener noreferrer" className="block hover:underline" style={{ fontSize: 15, color: "hsl(var(--primary))" }}>
          {value}
        </a>
      ) : (
        <p style={{ fontSize: 15, color: value ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))" }}>{value || "Não preenchido"}</p>
      )}
    </div>
  );
}

export default AdminPage;
