import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface AlunaData {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  instagram_handle: string | null;
  niche: string | null;
  target_audience: string | null;
  subscription_plan: string | null;
  subscription_status: string;
}

interface Props {
  open: boolean;
  aluna: AlunaData | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditAlunaModal({ open, aluna, onClose, onSuccess }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [niche, setNiche] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [plan, setPlan] = useState("mensal");
  const [status, setStatus] = useState("active");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (aluna) {
      setName(aluna.name || "");
      setPhone(aluna.phone || "");
      setInstagram(aluna.instagram_handle || "");
      setNiche(aluna.niche || "");
      setTargetAudience(aluna.target_audience || "");
      setPlan(aluna.subscription_plan || "mensal");
      setStatus(aluna.subscription_status || "active");
    }
  }, [aluna]);

  if (!open || !aluna) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!aluna) return;
    setLoading(true);

    // A edição passa pelo servidor (função create-user, ação "update"), que confere se quem pede é admin.
    let error: string | null = null;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          action: "update",
          user_id: aluna.id,
          name: name.trim() || null,
          phone: phone.trim() || null,
          instagram_handle: instagram.trim().replace(/^@/, "") || null,
          niche: niche.trim() || null,
          target_audience: targetAudience.trim() || null,
          subscription_plan: plan,
          subscription_status: status,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) error = result.error || "Erro ao salvar";
    } catch (err) {
      error = err instanceof Error ? err.message : "Erro ao salvar";
    }

    setLoading(false);

    if (error) {
      toast.error("Erro ao salvar: " + error);
      return;
    }

    toast.success("Dados atualizados!");
    onClose();
    onSuccess();
  }

  const inputStyle = "w-full px-3 py-2.5 rounded-xl bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring";
  const borderStyle = { border: "1px solid hsl(var(--border))" };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-wine-dark/40" onClick={onClose} />
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl animate-fade-in"
        style={{ backgroundColor: "hsl(var(--background))" }}
      >
        <div
          className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 rounded-t-2xl"
          style={{ backgroundColor: "hsl(var(--primary))" }}
        >
          <h2 className="font-display text-primary-foreground" style={{ fontSize: 20 }}>
            Editar aluna
          </h2>
          <button onClick={onClose} className="text-primary-foreground hover:opacity-80">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              E-mail (não editável)
            </label>
            <input value={aluna.email || ""} disabled className={inputStyle + " opacity-60"} style={borderStyle} />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Nome completo
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputStyle} style={borderStyle} />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Telefone
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputStyle}
              style={borderStyle}
              placeholder="(11) 99999-9999"
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Instagram
            </label>
            <input
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              className={inputStyle}
              style={borderStyle}
              placeholder="@handle"
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Nicho
            </label>
            <input
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className={inputStyle}
              style={borderStyle}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-widest mb-1 block"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Público-alvo
            </label>
            <textarea
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              rows={2}
              className={inputStyle + " resize-none"}
              style={borderStyle}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                className="text-xs uppercase tracking-widest mb-1 block"
                style={{ color: "hsl(var(--muted-foreground))" }}
              >
                Plano
              </label>
              <select value={plan} onChange={(e) => setPlan(e.target.value)} className={inputStyle} style={borderStyle}>
                <option value="mensal">Mensal</option>
                <option value="anual">Anual</option>
                <option value="cortesia">Cortesia</option>
              </select>
            </div>
            <div>
              <label
                className="text-xs uppercase tracking-widest mb-1 block"
                style={{ color: "hsl(var(--muted-foreground))" }}
              >
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={inputStyle}
                style={borderStyle}
              >
                <option value="active">Ativo</option>
                <option value="inactive">Inativo</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium"
              style={{ border: "1px solid hsl(var(--border))", color: "hsl(var(--foreground))" }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium text-primary-foreground flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Salvando...
                </>
              ) : (
                "Salvar alterações"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
