import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";

type Failure = { email: string; error: string; attempts: number; final: boolean };
type Status = {
  run: { status: "idle" | "running" | "paused" | "done"; started_at: string | null; wait_until: string | null; note: string | null };
  sent: number;
  suppressed: number;
  pending: number;
  failed: number;
  to_send: number;
  failures: Failure[];
  batch_size: number;
  pause_seconds: number;
  error?: string;
};

const KEY = ["migration-welcome-status"];

async function call(body: Record<string, unknown>): Promise<Status> {
  const { data, error } = await supabase.functions.invoke("send-migration-welcome", { body });
  if (error || !data) throw new Error("Não foi possível falar com o servidor. Tente de novo.");
  return data as Status;
}

const STATE_LABEL: Record<Status["run"]["status"], string> = {
  idle: "Ainda não iniciado",
  running: "Enviando em segundo plano",
  paused: "Pausado",
  done: "Concluído",
};

const EnviarBoasVindas = () => {
  const { isAdmin, loading: adminLoading } = useAdmin();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: KEY,
    queryFn: () => call({ action: "status" }),
    enabled: isAdmin === true,
    // Enquanto envia, a tela se atualiza sozinha; o envio não depende dela.
    refetchInterval: (query) => (query.state.data?.run.status === "running" ? 5000 : false),
  });

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await call(body);
      queryClient.setQueryData(KEY, result);
      if (result.error) setNotice({ ok: false, text: result.error });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Erro inesperado." });
    }
    setBusy(false);
  };

  const handleStart = () => {
    if (!data || data.to_send === 0) return;
    const n = data.to_send;
    if (!window.confirm(`Isto vai enviar e-mail real de boas-vindas para exatamente ${n} ${n === 1 ? "aluna" : "alunas"}. Continuar?`)) return;
    act({ action: "start", expected: n });
  };

  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/trilha" replace />;

  const running = data?.run.status === "running";
  const total = data ? data.sent + data.suppressed + data.pending + data.failed : 0;
  const perHour = data ? Math.round((3600 / (data.pause_seconds + 15)) * data.batch_size) : 0;

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>Enviar boas-vindas | desperta.</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="bg-primary px-6 py-5 md:px-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <h1 className="font-display text-primary-foreground text-[28px]">Enviar boas-vindas</h1>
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
          <p className="text-sm text-foreground">
            Envia o e-mail de boas-vindas da migração (versão vitalícia ou anual, conforme o plano de cada uma), com o link de criar senha.
          </p>
          <p className="text-sm text-muted-foreground">
            Público: alunas migradas, com acesso ativo, que ainda não receberam. Quem já recebeu nunca recebe de novo. Datas de acesso e planos não são alterados.
          </p>
          {data && (
            <p className="text-sm text-muted-foreground">
              Ritmo: {data.batch_size} e-mails por vez, com pausa de {data.pause_seconds} segundos (cerca de {perHour} por hora). Se o limite do serviço de e-mail for atingido, o envio espera e continua sozinho.
            </p>
          )}
          <p className="text-sm font-semibold text-foreground">O envio continua mesmo se você fechar esta página.</p>

          {isLoading && <Loader2 size={20} className="animate-spin text-muted-foreground" />}
          {isError && <p role="alert" className="text-sm font-semibold text-destructive">Não foi possível carregar a situação do envio.</p>}

          {data && (
            <>
              <p className="text-sm text-foreground" data-testid="welcome-state">
                Situação: <strong>{STATE_LABEL[data.run.status]}</strong>
                {data.run.note ? ` · ${data.run.note}` : ""}
              </p>
              <div className="flex flex-wrap gap-3">
                {!running && (
                  <button
                    onClick={handleStart}
                    disabled={busy || data.to_send === 0}
                    className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
                  >
                    {busy && <Loader2 size={16} className="animate-spin" />}
                    {data.run.status === "idle" ? "Iniciar envio" : "Continuar envio"} ({data.to_send})
                  </button>
                )}
                {running && (
                  <button
                    onClick={() => act({ action: "pause" })}
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl border border-border text-foreground font-semibold text-sm hover:bg-secondary transition-colors disabled:opacity-50"
                  >
                    Pausar
                  </button>
                )}
              </div>
            </>
          )}
          {notice && (
            <p role="status" className={`text-sm font-semibold ${notice.ok ? "text-foreground" : "text-destructive"}`}>{notice.text}</p>
          )}
        </section>

        {data && (
          <section className="bg-card rounded-2xl border border-border p-6" data-testid="welcome-totals">
            <h2 className="font-display text-2xl text-foreground mb-3">Progresso</h2>
            <div className="w-full h-2 rounded-full bg-secondary overflow-hidden mb-4">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${total ? Math.round(((data.sent + data.suppressed) / total) * 100) : 0}%` }}
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ["Enviados", data.sent, false],
                ["Pendentes", data.pending, false],
                ["Falhas", data.failed, data.failed > 0],
                ["Bloqueadas", data.suppressed, false],
              ].map(([label, value, bad]) => (
                <div key={label as string} className="rounded-xl bg-secondary px-4 py-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
                  <p className={`text-2xl font-semibold ${bad ? "text-destructive" : "text-foreground"}`}>{value}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-3">
              Bloqueadas são alunas que se descadastraram ou cujo e-mail devolveu mensagens antes. Um erro é tentado de novo sozinho, até 3 vezes; depois vira falha e só volta quando você clicar em Continuar envio.
            </p>

            {data.failures.length > 0 && (
              <div className="mt-5 overflow-x-auto">
                <h3 className="text-sm font-semibold text-foreground mb-2">Erros e falhas</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-1 pr-4 font-medium">E-mail</th>
                      <th className="py-1 pr-4 font-medium">Motivo</th>
                      <th className="py-1 font-medium">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.failures.map((f) => (
                      <tr key={f.email} className="border-t border-border">
                        <td className="py-1.5 pr-4 text-foreground">{f.email}</td>
                        <td className="py-1.5 pr-4 text-foreground">{f.error}</td>
                        <td className={`py-1.5 ${f.final ? "text-destructive font-semibold" : "text-muted-foreground"}`}>
                          {f.final ? "Falhou" : "Vai tentar de novo"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default EnviarBoasVindas;
