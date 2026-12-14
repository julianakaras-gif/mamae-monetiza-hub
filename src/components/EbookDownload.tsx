import { useBusy } from "@/lib/appUpdate";
import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { deliverFile, downloadBlob, isTouchDevice } from "@/lib/download";

type State =
  | { step: "idle" }
  | { step: "building" }
  | { step: "ready"; blob: Blob; filename: string }
  | { step: "error"; message: string };

const GENERIC_ERROR = "Não consegui montar o e-book agora. Tente de novo em alguns minutos.";

// Botão do chat da Lira: monta o e-book no servidor, gera o PDF aqui no navegador e entrega o arquivo.
// conversationKey muda quando a conversa muda, e aí o PDF pronto deixa de valer.
const EbookDownload = ({ sessionId, conversationKey, disabled }: { sessionId: string; conversationKey: string; disabled?: boolean }) => {
  const [state, setState] = useState<State>({ step: "idle" });
  const keyRef = useRef(conversationKey);

  useEffect(() => {
    keyRef.current = conversationKey;
    setState((s) => (s.step === "building" ? s : { step: "idle" }));
  }, [conversationKey]);

  async function build() {
    const startedFor = conversationKey;
    setState({ step: "building" });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sessão expirada. Faça login novamente.");
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/build-ebook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ session_id: sessionId }),
      });
      const text = await resp.text();
      const last = text.split("\n").filter((l) => l.trim()).pop();
      let payload: any = null;
      try {
        payload = last ? JSON.parse(last) : null;
      } catch {
        payload = null;
      }
      if (!payload?.ebook) throw new Error(payload?.error || GENERIC_ERROR);

      const { buildEbookPdf } = await import("@/lib/ebookPdf");
      let file: { blob: Blob; filename: string };
      try {
        file = await buildEbookPdf(payload.ebook);
      } catch (e) {
        throw new Error(
          (e as Error)?.message === "FONTS"
            ? "Não consegui carregar as fontes do e-book. Confira sua internet e tente de novo."
            : "O e-book foi montado, mas não consegui gerar o PDF. Tente de novo.",
        );
      }
      if (keyRef.current !== startedFor) {
        setState({ step: "idle" });
        return;
      }
      setState({ step: "ready", ...file });
      // No computador o download começa sozinho; no celular precisa de um toque, que o botão oferece.
      if (!isTouchDevice()) downloadBlob(file.blob, file.filename);
    } catch (e) {
      setState({ step: "error", message: (e as Error)?.message || GENERIC_ERROR });
    }
  }

  const building = state.step === "building";
  useBusy("ebook", building);

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => (state.step === "ready" ? deliverFile(state.blob, state.filename) : build())}
        disabled={building || disabled}
        className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {building ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
        {building ? "Montando seu e-book…" : "Baixar meu e-book em PDF"}
      </button>
      {state.step === "ready" && (
        <p role="status" className="mt-1.5 text-xs text-foreground text-center">
          Seu e-book está pronto. Se o download não começou, toque no botão de novo.
        </p>
      )}
      {state.step === "error" && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive text-center">
          {state.message}
        </p>
      )}
      <p className="mt-1.5 text-[11px] text-muted-foreground text-center">
        Revise o PDF antes de vender. Você pode editar o texto aqui no chat e baixar de novo.
      </p>
    </div>
  );
};

export default EbookDownload;
