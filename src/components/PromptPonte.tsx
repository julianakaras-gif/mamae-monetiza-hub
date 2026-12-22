import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { copyText } from "@/lib/copyText";
import { saveBridgePrompt, type BridgePrompt } from "@/lib/bridgePrompts";
import { useBusy } from "@/lib/appUpdate";

type Props = {
  ponte: Pick<BridgePrompt, "id" | "content" | "delivery_type" | "copied_at">;
  /** A aluna escolheu a entrega direta (a especialista escreve o material na conversa). */
  direct?: boolean;
  /** Enquanto uma resposta está chegando, a escolha fica bloqueada. */
  directDisabled?: boolean;
  /** Sem esta função, o botão "Prefiro receber aqui dentro" não aparece. */
  onDirectChange?: (direct: boolean) => void;
  onSaved?: (patch: { content?: string; copied_at?: string }) => void;
};

// Cartão do prompt-ponte: a aluna copia o texto e cola no Muse dela, que monta o material.
const PromptPonte = ({ ponte, direct = false, directDisabled = false, onDirectChange, onSaved }: Props) => {
  const [text, setText] = useState(ponte.content);
  const [saved, setSaved] = useState(ponte.content);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = `ponte-texto-${ponte.id}`;
  const dirty = text !== saved;
  // Uma edição ainda não salva não se perde numa atualização do app.
  useBusy(`ponte-${ponte.id}`, dirty);

  useEffect(() => {
    setText(ponte.content);
    setSaved(ponte.content);
    setCopied(false);
    setManual(false);
    // só quando muda o prompt mostrado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ponte.id]);

  const save = async (patch: { content?: string; copied_at?: string }) => {
    if (patch.content !== undefined && !patch.content.trim()) return;
    try {
      await saveBridgePrompt(ponte.id, patch);
      if (patch.content !== undefined) setSaved(patch.content);
      setSaveError(false);
      onSaved?.(patch);
    } catch {
      setSaveError(true);
    }
  };

  // A edição fica salva: um instante depois de parar de digitar e ao sair do campo.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => save({ content: text }), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, dirty]);

  // Cópia manual: abre o texto já selecionado.
  useEffect(() => {
    if (!manual || !open) return;
    const el = areaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
  }, [manual, open]);

  const copy = async () => {
    const value = text;
    if (!value.trim()) return;
    const ok = await copyText(value);
    if (ok) {
      setCopied(true);
      setManual(false);
      save({ ...(value !== saved ? { content: value } : {}), copied_at: new Date().toISOString() });
    } else {
      setCopied(false);
      setOpen(true);
      setManual(true);
    }
  };

  if (direct) {
    return (
      <section aria-label="Entrega aqui dentro" className="w-full max-w-full rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-lg text-foreground m-0">A Lira escreve o material aqui na conversa</h2>
        <p className="mt-1 text-sm text-foreground">
          {ponte.delivery_type === "ebook"
            ? "Ela parte do título e dos capítulos que você aprovou. Quando o texto estiver escrito, o botão “Baixar meu e-book em PDF” aparece abaixo."
            : "Ela parte do título e da lista que você aprovou, uma parte por vez."}
        </p>
        <button
          type="button"
          onClick={() => onDirectChange?.(false)}
          className="mt-3 min-h-11 px-3 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors"
        >
          Ver o prompt para o Muse
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Prompt para o Muse" className="w-full max-w-full min-w-0 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-display text-xl text-foreground m-0">Seu material está desenhado</h2>
      <p className="mt-1 text-sm text-foreground">
        Copie o texto abaixo e cole no seu Muse. Ele monta o material com tudo o que você decidiu aqui.
      </p>

      <button
        type="button"
        onClick={copy}
        disabled={!text.trim()}
        className="mt-3 w-full min-h-12 flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-primary-foreground text-base font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        {copied ? "Copiado" : "Copiar meu prompt"}
      </button>
      <p role="status" className="sr-only">{copied ? "Copiado" : ""}</p>

      {manual && (
        <p role="alert" className="mt-2 text-sm text-foreground">
          Não consegui copiar sozinha. O texto está selecionado logo abaixo: toque nele e escolha Copiar.
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={fieldId}
        className="mt-3 min-h-11 w-full flex items-center justify-between gap-2 px-1 text-sm font-semibold text-foreground"
      >
        {open ? "Esconder o texto" : "Ver e editar o texto"}
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-1">
          <label htmlFor={fieldId} className="sr-only">Texto do prompt</label>
          <textarea
            id={fieldId}
            ref={areaRef}
            value={text}
            onChange={(e) => { setText(e.target.value); setCopied(false); }}
            onBlur={() => dirty && save({ content: text })}
            rows={12}
            maxLength={60000}
            className="block w-full max-w-full box-border rounded-xl border border-border bg-background px-3 py-2.5 text-base leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <p role="status" className="mt-1 text-xs text-muted-foreground">
            {saveError
              ? "Não consegui salvar a sua edição. Ela continua aqui na tela e vale para a cópia."
              : !text.trim()
                ? "O texto está vazio. Escreva algo para copiar."
                : dirty ? "Salvando sua edição…" : "Sua edição fica salva."}
          </p>
        </div>
      )}

      {onDirectChange && (
        <button
          type="button"
          onClick={() => onDirectChange(true)}
          disabled={directDisabled}
          className="disabled:opacity-60 mt-2 w-full min-h-11 px-3 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors"
        >
          Prefiro receber aqui dentro
        </button>
      )}
    </section>
  );
};

export default PromptPonte;
