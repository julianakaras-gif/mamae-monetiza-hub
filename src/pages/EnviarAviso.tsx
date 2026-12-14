import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";

const DEFAULT_SUBJECT = "Mamãe Monetiza: os robôs vão mudar de casa (e você vai junto)";
const DEFAULT_BODY = `Oi, {nome}!

Você está recebendo este e-mail porque é aluna do Método Mamãe Monetiza. Aqui é a Ju, criadora do Método.

Preciso te contar uma coisa importante, e quero que você saiba por mim antes de qualquer outra pessoa.

A OpenAI vai desligar os GPTs personalizados do ChatGPT nesta sexta-feira, 11/12. Isso inclui todos os robôs do Método Mamãe Monetiza. Não foi uma decisão minha, mas eu não ia deixar você sem eles.

Nos últimos meses eu construí uma casa nova para os robôs do Método: o desperta., um app só nosso, onde eles não dependem mais do ChatGPT.

O que vai acontecer:

- Sexta, 11/12: os robôs saem do ar no ChatGPT.

- Segunda, 14/12: o desperta. abre e você recebe um e-mail para criar sua senha de acesso.

São só o fim de semana de intervalo. Na segunda eu te explico tudo, inclusive quanto tempo de acesso você tem.

Fica de olho: o e-mail de segunda vai chegar com o nome desperta. no remetente. Se não aparecer na caixa de entrada, procure no spam ou em promoções.

Um beijo,

Ju`;

type Totals = { audience: number; sent: number; suppressed: number; errors: number; pending: number };
type Last = Totals & { id: string; subject: string; body: string; created_at: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("send-announcement", { body });
  if (error || !data || data.error) throw new Error(data?.error || "Não foi possível falar com o servidor. Tente de novo.");
  return data as T;
}

const EnviarAviso = () => {
  const { isAdmin, loading: adminLoading } = useAdmin();
  const navigate = useNavigate();
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [audience, setAudience] = useState<number | null>(null);
  const [adminEmail, setAdminEmail] = useState("");
  const [last, setLast] = useState<Last | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const stopRef = useRef(false);

  const loadStatus = useCallback(async () => {
    try {
      const s = await call<{ audience: number; admin_email: string; last: Last | null }>({ action: "status" });
      setAudience(s.audience);
      setAdminEmail(s.admin_email || "");
      setLast(s.last);
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Erro ao carregar." });
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadStatus();
  }, [isAdmin, loadStatus]);

  const filled = subject.trim().length > 0 && body.trim().length > 0;

  const handleTest = async () => {
    if (!filled || testing || sending) return;
    setTesting(true);
    setNotice(null);
    try {
      const r = await call<{ ok: boolean; email?: string; error?: string }>({ action: "test", subject, body });
      setNotice(r.ok ? { ok: true, text: `Teste enviado para ${r.email}.` } : { ok: false, text: `O teste não foi enviado: ${r.error}` });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "O teste não foi enviado." });
    }
    setTesting(false);
  };

  const run = async (runSubject: string, runBody: string) => {
    setSending(true);
    setNotice(null);
    stopRef.current = false;
    try {
      const start = await call<Totals & { announcement_id: string; run_started_at: string }>({
        action: "start", subject: runSubject, body: runBody,
      });
      setTotals(start);
      let remaining = start.pending;
      while (remaining > 0 && !stopRef.current) {
        const r = await call<Totals & { remaining: number; retry_after: number | null; fatal: string | null }>({
          action: "send_batch", announcement_id: start.announcement_id, run_started_at: start.run_started_at,
        });
        setTotals(r);
        remaining = r.remaining;
        if (r.fatal) {
          setNotice({ ok: false, text: `Envio interrompido: ${r.fatal} Nada foi perdido, dá para continuar depois.` });
          break;
        }
        if (r.retry_after) {
          setNotice({ ok: true, text: `Limite de envio atingido. Esperando ${r.retry_after} segundos para continuar. Deixe esta página aberta.` });
          await wait(r.retry_after * 1000);
          setNotice(null);
        } else if (remaining > 0) {
          await wait(1000);
        }
      }
      if (stopRef.current) setNotice({ ok: true, text: "Envio pausado. Clique em Continuar envio para retomar de onde parou." });
      else if (remaining === 0) setNotice({ ok: true, text: "Envio concluído." });
    } catch (e) {
      setNotice({ ok: false, text: `${e instanceof Error ? e.message : "Erro no envio."} Nada foi enviado em dobro: clique em Continuar envio para retomar.` });
    }
    setSending(false);
    loadStatus();
  };

  const handleSendAll = () => {
    if (!filled || sending || !audience) return;
    if (!window.confirm(`Isto vai enviar e-mail real para ${audience} alunas. Continuar?`)) return;
    run(subject.trim(), body.trim());
  };

  const handleContinue = () => {
    if (!last || sending) return;
    if (!window.confirm(`Isto vai enviar e-mail real para as ${last.pending} alunas que ainda não receberam "${last.subject}". Continuar?`)) return;
    setSubject(last.subject);
    setBody(last.body);
    run(last.subject, last.body);
  };

  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/trilha" replace />;

  const shown = totals ?? last;
  const input = "w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:border-primary";

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>Enviar aviso | desperta.</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="bg-primary px-6 py-5 md:px-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <h1 className="font-display text-primary-foreground text-[28px]">Enviar aviso</h1>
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
          <p className="text-sm text-foreground" data-testid="audience-count">
            Público: alunas migradas.{" "}
            <strong>{audience === null ? "Contando..." : `${audience} ${audience === 1 ? "aluna" : "alunas"}`}</strong>
          </p>
          <p className="text-sm text-muted-foreground">
            Use só para avisos sobre a conta e o acesso das alunas. Promoções e novidades não podem sair por aqui.
          </p>

          <div>
            <label htmlFor="aviso-assunto" className="block text-sm font-semibold text-foreground mb-1">Assunto</label>
            <input id="aviso-assunto" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} disabled={sending} className={input} />
          </div>
          <div>
            <label htmlFor="aviso-texto" className="block text-sm font-semibold text-foreground mb-1">Texto</label>
            <p className="text-sm text-muted-foreground mb-2">
              Texto simples. Cada linha vira um parágrafo e linhas começando com "-" viram lista. {"{nome}"} vira o primeiro nome da aluna (sem nome, "Oi, {"{nome}"}!" vira "Oi!").
            </p>
            <textarea id="aviso-texto" value={body} onChange={(e) => setBody(e.target.value)} rows={18} disabled={sending} className={input} />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleTest}
              disabled={!filled || testing || sending}
              className="px-5 py-2.5 rounded-xl border border-primary text-primary font-semibold text-sm hover:bg-secondary transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {testing && <Loader2 size={16} className="animate-spin" />}
              Enviar teste para mim
            </button>
            <button
              onClick={handleSendAll}
              disabled={!filled || sending || testing || !audience}
              className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
            >
              {sending && <Loader2 size={16} className="animate-spin" />}
              {sending ? "Enviando..." : "Enviar para todas"}
            </button>
            {sending && (
              <button
                onClick={() => { stopRef.current = true; }}
                className="px-5 py-2.5 rounded-xl border border-border text-foreground font-semibold text-sm hover:bg-secondary transition-colors"
              >
                Pausar
              </button>
            )}
          </div>
          {adminEmail && <p className="text-sm text-muted-foreground">O teste vai só para {adminEmail}.</p>}
          {notice && (
            <p role="status" className={`text-sm font-semibold ${notice.ok ? "text-foreground" : "text-destructive"}`}>{notice.text}</p>
          )}
        </section>

        {shown && (
          <section className="bg-card rounded-2xl border border-border p-6" data-testid="send-totals">
            <h2 className="font-display text-2xl text-foreground mb-1">{sending ? "Progresso" : "Último aviso"}</h2>
            {!sending && last && <p className="text-sm text-muted-foreground mb-3">"{last.subject}"</p>}
            <div className="w-full h-2 rounded-full bg-secondary overflow-hidden mb-4">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${shown.audience ? Math.round(((shown.sent + shown.suppressed) / shown.audience) * 100) : 0}%` }}
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ["Enviados", shown.sent, false],
                ["Erros", shown.errors, shown.errors > 0],
                ["Bloqueadas", shown.suppressed, false],
                ["Faltam", shown.pending, false],
              ].map(([label, value, bad]) => (
                <div key={label as string} className="rounded-xl bg-secondary px-4 py-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
                  <p className={`text-2xl font-semibold ${bad ? "text-destructive" : "text-foreground"}`}>{value}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-3">
              Bloqueadas são alunas que se descadastraram ou cujo e-mail devolveu mensagens antes. Erros são tentados de novo ao continuar.
            </p>
            {!sending && last && last.pending > 0 && (
              <button
                onClick={handleContinue}
                className="mt-4 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                Continuar envio ({last.pending} faltam)
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default EnviarAviso;
