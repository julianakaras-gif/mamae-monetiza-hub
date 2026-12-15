import { applyUpdate, useUpdateReady } from "@/lib/appUpdate";

export function UpdateNotice() {
  const ready = useUpdateReady();
  if (!ready) return null;

  return (
    <div
      role="status"
      className="fixed left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 rounded-full px-4 py-2 shadow-lg text-[13px] max-w-[92vw]"
      style={{ top: "calc(var(--safe-top) + 0.75rem)", backgroundColor: "hsl(var(--primary))", color: "hsl(var(--background))" }}
    >
      <span className="whitespace-nowrap">Nova versão disponível.</span>
      <button
        type="button"
        onClick={applyUpdate}
        className="rounded-full px-3 py-1 font-bold"
        style={{ backgroundColor: "hsl(var(--gold))", color: "hsl(var(--foreground))" }}
      >
        Atualizar
      </button>
    </div>
  );
}
