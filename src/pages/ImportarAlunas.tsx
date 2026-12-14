import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";
import { parseStudentsCsv, type StudentCsvRow } from "@/lib/parseStudentsCsv";

import { canResend, MAX_RESEND_STUDENTS } from "../../supabase/functions/import-students/logic";
const BATCH_SIZE = 100;
// Com envio de e-mail os lotes são menores, para cada chamada terminar a tempo.
const EMAIL_BATCH_SIZE = 20;

type ImportResult = {
  email: string;
  resultado: "criada" | "atualizada" | "ja_assinante" | "erro";
  access_until: string | null;
  email_enviado: boolean;
  erro: string | null;
};

const RESULT_LABELS: Record<ImportResult["resultado"], string> = {
  criada: "Criada",
  atualizada: "Atualizada",
  ja_assinante: "Já assinante",
  erro: "Erro",
};

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "sem data de fim";

const ImportarAlunas = () => {
  const { isAdmin, loading: adminLoading } = useAdmin();
  const navigate = useNavigate();
  const [csv, setCsv] = useState("");
  const [sendEmail, setSendEmail] = useState(false);
  const [resend, setResend] = useState(false);
  const [rows, setRows] = useState<StudentCsvRow[] | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [testPlan, setTestPlan] = useState<"vitalicia" | "anual">("vitalicia");
  const [testing, setTesting] = useState(false);
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const handleTestEmail = async () => {
    if (testing) return;
    setTesting(true);
    setTestNotice(null);
    const { data, error } = await supabase.functions.invoke("import-students", { body: { test_email: testPlan } });
    if (error || !data?.ok) {
      setTestNotice({ ok: false, text: `O teste não foi enviado: ${data?.erro || "tente de novo."}` });
    } else {
      setTestNotice({ ok: true, text: `Teste enviado para ${data.email}. O link do botão vale para a sua conta.` });
    }
    setTesting(false);
  };

  const validRows = useMemo(() => (rows ?? []).filter((r) => !r.erro), [rows]);
  const invalidCount = (rows?.length ?? 0) - validRows.length;

  const totals = useMemo(() => {
    const t: Record<ImportResult["resultado"], number> = { criada: 0, atualizada: 0, ja_assinante: 0, erro: 0 };
    (results ?? []).forEach((r) => { t[r.resultado] += 1; });
    return t;
  }, [results]);
  const emailsSent = (results ?? []).filter((r) => r.email_enviado).length;

  const handlePreview = () => {
    const parsed = parseStudentsCsv(csv);
    setRows(parsed.rows);
    setHeaderError(parsed.headerError);
    setResults(null);
  };

  const handleImport = async () => {
    if (validRows.length === 0 || importing) return;
    const resendNow = sendEmail && resend;
    if (resendNow && !canResend(validRows.length)) {
      window.alert(`Reenviar para quem já recebeu só funciona com até ${MAX_RESEND_STUDENTS} linhas na lista. Esta lista tem ${validRows.length}.`);
      return;
    }
    if (sendEmail && !window.confirm(`Isto vai enviar e-mail real para as alunas da lista (${validRows.length}). Continuar?`)) return;

    setImporting(true);
    setProgress({ done: 0, total: validRows.length });
    const all: ImportResult[] = [];
    const size = sendEmail ? EMAIL_BATCH_SIZE : BATCH_SIZE;
    for (let i = 0; i < validRows.length; i += size) {
      const batch = validRows.slice(i, i + size);
      const { data, error } = await supabase.functions.invoke("import-students", {
        body: {
          students: batch.map(({ nome, email, tipo, acesso_ate }) => ({ nome, email, tipo, acesso_ate })),
          send_email: sendEmail,
          resend: resendNow,
        },
      });
      if (error || !Array.isArray(data?.results)) {
        batch.forEach((b) =>
          all.push({ email: b.email, resultado: "erro", access_until: null, email_enviado: false, erro: "O lote não foi processado. Tente importar de novo." }),
        );
      } else {
        all.push(...(data.results as ImportResult[]));
      }
      setProgress({ done: Math.min(i + size, validRows.length), total: validRows.length });
      setResults([...all]);
    }
    setImporting(false);
  };

  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/trilha" replace />;

  const th = "text-left text-xs uppercase tracking-wider font-semibold text-muted-foreground px-3 py-2";
  const td = "px-3 py-2 text-sm text-foreground align-top";

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>Importar alunas | desperta.</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="bg-primary px-6 py-5 md:px-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <h1 className="font-display text-primary-foreground text-[28px]">Importar alunas</h1>
          <button
            onClick={() => navigate("/admin")}
            className="flex items-center gap-2 min-h-11 pr-3 text-primary-foreground font-medium text-sm transition-opacity hover:opacity-80"
          >
            <ArrowLeft size={16} /> Voltar ao painel
          </button>
        </div>
      </div>

      <div className="px-6 md:px-10 py-8 max-w-5xl mx-auto space-y-6">
        <section className="bg-card rounded-2xl border border-border p-6 space-y-4">
          <div>
            <label htmlFor="import-csv" className="block text-sm font-semibold text-foreground mb-1">
              Lista de alunas (CSV)
            </label>
            <p className="text-sm text-muted-foreground mb-3">
              Cole o CSV com o cabeçalho <code>nome,email,tipo,acesso_ate</code>. Tipo: vitalicia ou anual. Data no formato AAAA-MM-DD.
            </p>
            <textarea
              id="import-csv"
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              rows={10}
              spellCheck={false}
              placeholder={"nome,email,tipo,acesso_ate\nAna Silva,ana@email.com,vitalicia,2030-12-31"}
              className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:border-primary"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="w-4 h-4 accent-[hsl(var(--primary))]"
            />
            Enviar e-mail de boas-vindas com o link de criar senha
          </label>
          {sendEmail && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              Atenção: vai enviar e-mail real para todas as alunas da lista.{" "}
              {resend
                ? "Quem já recebeu o e-mail de boas-vindas vai receber de novo."
                : "Quem já recebeu o e-mail de boas-vindas não recebe de novo."}
            </p>
          )}
          {sendEmail && (
            <div>
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={resend}
                  onChange={(e) => setResend(e.target.checked)}
                  className="w-4 h-4 accent-[hsl(var(--primary))]"
                />
                Reenviar mesmo para quem já recebeu
              </label>
              <p className="text-xs text-muted-foreground mt-1">
                Só para contas de teste: funciona com no máximo {MAX_RESEND_STUDENTS} linhas na lista.
              </p>
              {resend && rows !== null && !canResend(validRows.length) && (
                <p role="alert" className="text-sm font-semibold text-destructive mt-1">
                  Esta lista tem {validRows.length} linhas válidas. Reduza para até {MAX_RESEND_STUDENTS} ou desmarque o reenvio.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handlePreview}
              disabled={importing || !csv.trim()}
              className="px-5 py-2.5 rounded-xl border border-primary text-primary font-semibold text-sm hover:bg-secondary transition-colors disabled:opacity-50"
            >
              Pré-visualizar
            </button>
            <button
              onClick={handleImport}
              disabled={importing || validRows.length === 0 || results !== null}
              className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
            >
              {importing && <Loader2 size={16} className="animate-spin" />}
              {importing ? `Importando ${progress.done} de ${progress.total}...` : "Importar"}
            </button>
          </div>
          {results !== null && !importing && (
            <p className="text-sm text-muted-foreground">
              Importação concluída. Para importar outra lista, cole o novo CSV e clique em Pré-visualizar.
            </p>
          )}
        </section>

        <section className="bg-card rounded-2xl border border-border p-6 space-y-3">
          <h2 className="font-display text-2xl text-foreground">Testar o e-mail de migração</h2>
          <p className="text-sm text-muted-foreground">
            Manda o e-mail de boas-vindas só para você, com um link de criar senha válido para a sua conta.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="test-plan" className="text-sm font-semibold text-foreground">Versão</label>
            <select
              id="test-plan"
              value={testPlan}
              onChange={(e) => setTestPlan(e.target.value as "vitalicia" | "anual")}
              className="px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm"
            >
              <option value="vitalicia">Vitalícia</option>
              <option value="anual">Anual</option>
            </select>
            <button
              onClick={handleTestEmail}
              disabled={testing || importing}
              className="px-5 py-2.5 rounded-xl border border-primary text-primary font-semibold text-sm hover:bg-secondary transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {testing && <Loader2 size={16} className="animate-spin" />}
              Enviar teste do e-mail de migração para mim
            </button>
          </div>
          {testNotice && (
            <p role="status" className={`text-sm font-semibold ${testNotice.ok ? "text-foreground" : "text-destructive"}`}>{testNotice.text}</p>
          )}
        </section>

        {headerError && (
          <p role="alert" className="text-sm font-semibold text-destructive">{headerError}</p>
        )}

        {rows && !headerError && results === null && (
          <section className="bg-card rounded-2xl border border-border p-6">
            <h2 className="font-display text-2xl text-foreground mb-1">Pré-visualização</h2>
            <p className="text-sm text-foreground mb-4" data-testid="preview-counts">
              {validRows.length} {validRows.length === 1 ? "linha válida" : "linhas válidas"}, {invalidCount}{" "}
              {invalidCount === 1 ? "inválida" : "inválidas"}. Só as válidas serão importadas.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className={th}>Linha</th><th className={th}>Nome</th><th className={th}>E-mail</th>
                    <th className={th}>Tipo</th><th className={th}>Acesso até</th><th className={th}>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line} className="border-b border-border last:border-0">
                      <td className={td}>{r.line}</td>
                      <td className={td}>{r.nome}</td>
                      <td className={td}>{r.email}</td>
                      <td className={td}>{r.tipo}</td>
                      <td className={td}>{r.acesso_ate}</td>
                      <td className={`${td} ${r.erro ? "text-destructive font-semibold" : ""}`}>{r.erro ?? "Válida"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {results !== null && (
          <section className="bg-card rounded-2xl border border-border p-6">
            <h2 className="font-display text-2xl text-foreground mb-3">Resultado</h2>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5" data-testid="result-totals">
              {(Object.keys(RESULT_LABELS) as ImportResult["resultado"][]).map((k) => (
                <div key={k} className="rounded-xl bg-secondary px-4 py-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">{RESULT_LABELS[k]}</p>
                  <p className={`text-2xl font-semibold ${k === "erro" && totals.erro > 0 ? "text-destructive" : "text-foreground"}`}>{totals[k]}</p>
                </div>
              ))}
              <div className="rounded-xl bg-secondary px-4 py-3">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">E-mails enviados</p>
                <p className="text-2xl font-semibold text-foreground">{emailsSent}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className={th}>E-mail</th><th className={th}>Resultado</th><th className={th}>Acesso até</th>
                    <th className={th}>E-mail enviado</th><th className={th}>Erro</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <tr key={`${r.email}-${i}`} className="border-b border-border last:border-0">
                      <td className={td}>{r.email}</td>
                      <td className={`${td} ${r.resultado === "erro" ? "text-destructive font-semibold" : ""}`}>{RESULT_LABELS[r.resultado] ?? r.resultado}</td>
                      <td className={td}>{r.resultado === "erro" ? "" : formatDate(r.access_until)}</td>
                      <td className={td}>{r.email_enviado ? "Sim" : "Não"}</td>
                      <td className={`${td} text-destructive`}>{r.erro ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default ImportarAlunas;
