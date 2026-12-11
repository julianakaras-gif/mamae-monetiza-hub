import { useState } from "react";
import { X, Eye, EyeOff, Copy, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateAlunaModal({ open, onClose, onSuccess }: Props) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [niche, setNiche] = useState("");
  const [instagram, setInstagram] = useState("");
  const [plan, setPlan] = useState("mensal");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // Senha forte criada pelo servidor: aparece uma única vez, para a administradora repassar.
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  if (!open) return null;

  function validate() {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = "Nome é obrigatório";
    else if (fullName.trim().split(/\s+/).length < 2) errs.fullName = "Informe nome e sobrenome";
    if (!email.trim()) errs.email = "E-mail é obrigatório";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "E-mail inválido";
    if (password && password.length < 8) errs.password = "Mínimo 8 caracteres";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);

    const { data: { session } } = await supabase.auth.getSession();

    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          ...(password ? { password } : {}),
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          niche: niche.trim() || null,
          instagram_handle: instagram.trim().replace(/^@/, "") || null,
          subscription_plan: plan,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      const msg = result.error || "Erro ao criar usuária";
      if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("existe") || msg.toLowerCase().includes("registered")) {
        setFieldErrors((p) => ({ ...p, email: "Este e-mail já está cadastrado na plataforma." }));
      } else {
        setError(msg);
      }
      setLoading(false);
      return;
    }

    toast.success("Aluna criada com sucesso!");
    const createdEmail = email.trim().toLowerCase();
    resetForm();
    onSuccess();
    setLoading(false);
    if (result.temp_password) {
      setCreated({ email: createdEmail, password: result.temp_password });
    } else {
      onClose();
    }
  }

  function resetForm() {
    setFullName(""); setEmail(""); setPassword(""); setPhone("");
    setNiche(""); setInstagram(""); setPlan("mensal");
    setShowPassword(false); setError(null); setFieldErrors({});
  }

  function handleClose() {
    setCreated(null);
    resetForm();
    onClose();
  }

  const inputStyle = "w-full px-3 py-2.5 rounded-xl bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring";
  const borderStyle = { border: "1px solid hsl(var(--border))" };
  const errorBorder = { border: "1px solid hsl(var(--destructive))" };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-wine-dark/40" onClick={handleClose} />
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl animate-fade-in"
        style={{ backgroundColor: "hsl(var(--background))" }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 rounded-t-2xl" style={{ backgroundColor: "hsl(var(--primary))" }}>
          <h2 className="font-display text-primary-foreground" style={{ fontSize: 20 }}>Nova aluna</h2>
          <button onClick={handleClose} className="text-primary-foreground hover:opacity-80"><X size={20} /></button>
        </div>

        {created ? (
          <div className="p-6 space-y-4">
            <p className="text-sm text-foreground">
              Conta criada para <strong>{created.email}</strong>. Esta senha temporária aparece só agora: copie e envie para a aluna.
            </p>
            <div className="flex items-center gap-2">
              <code data-testid="temp-password" className="flex-1 px-3 py-2.5 rounded-xl bg-card text-sm break-all" style={borderStyle}>
                {created.password}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(created.password);
                    toast.success("Copiado!");
                  } catch {
                    toast.error("Não consegui copiar. Selecione a senha e copie manualmente.");
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap"
                style={{ backgroundColor: "hsl(var(--secondary))", color: "hsl(var(--primary))" }}
              >
                <Copy size={14} /> Copiar
              </button>
            </div>
            <p className="text-xs" style={{ color: "hsl(var(--muted-foreground))" }}>
              A aluna poderá trocar a senha em Configurações &gt; Segurança.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 rounded-xl text-sm font-medium text-primary-foreground"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              Fechar
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-sm" style={{ backgroundColor: "hsl(var(--muted))", color: "hsl(var(--destructive))", border: "1px solid hsl(var(--border))" }}>
              {error}
            </div>
          )}

          {/* Nome */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Nome completo *</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputStyle} style={fieldErrors.fullName ? errorBorder : borderStyle} placeholder="Maria da Silva" />
            {fieldErrors.fullName && <p className="text-xs mt-1" style={{ color: "hsl(var(--destructive))" }}>{fieldErrors.fullName}</p>}
          </div>

          {/* Email */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>E-mail *</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputStyle} style={fieldErrors.email ? errorBorder : borderStyle} placeholder="aluna@email.com" />
            {fieldErrors.email && <p className="text-xs mt-1" style={{ color: "hsl(var(--destructive))" }}>{fieldErrors.email}</p>}
          </div>

          {/* Senha */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Senha temporária</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputStyle + " pr-10"}
                  style={fieldErrors.password ? errorBorder : borderStyle}
                  placeholder="Em branco: senha forte automática"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "hsl(var(--muted-foreground))" }}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {fieldErrors.password && <p className="text-xs mt-1" style={{ color: "hsl(var(--destructive))" }}>{fieldErrors.password}</p>}
            <p className="text-xs mt-1.5" style={{ color: "hsl(var(--muted-foreground))" }}>
Deixe em branco para o sistema criar uma senha forte e mostrá-la aqui depois de criar a conta. A aluna poderá trocar a senha em Configurações &gt; Segurança.
            </p>
          </div>

          {/* Telefone */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Telefone (WhatsApp)</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputStyle} style={borderStyle} placeholder="(11) 99999-9999" />
          </div>

          {/* Nicho */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Nicho</label>
            <input value={niche} onChange={(e) => setNiche(e.target.value)} className={inputStyle} style={borderStyle} placeholder="Ex: bem-estar, finanças, artesanato..." />
          </div>

          {/* Instagram */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Instagram</label>
            <input value={instagram} onChange={(e) => setInstagram(e.target.value)} className={inputStyle} style={borderStyle} placeholder="@handle" />
          </div>

          {/* Plano */}
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: "hsl(var(--muted-foreground))" }}>Plano *</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={inputStyle} style={borderStyle}>
              <option value="mensal">Mensal</option>
              <option value="anual">Anual</option>
              <option value="cortesia">Cortesia</option>
            </select>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={handleClose} className="flex-1 py-2.5 rounded-xl text-sm font-medium" style={{ border: "1px solid hsl(var(--border))", color: "hsl(var(--foreground))" }}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium text-primary-foreground flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: "hsl(var(--primary))" }}
            >
              {loading ? <><Loader2 size={16} className="animate-spin" /> Criando...</> : "Criar conta"}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
