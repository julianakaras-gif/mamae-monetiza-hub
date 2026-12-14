import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { SERENA } from "@/data/agents";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "serena_fab_pos_v1";
const FAB_SIZE = 72;
const MARGIN = 12;

function loadPos(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.x === "number" && typeof p?.y === "number") return p;
  } catch {}
  return null;
}

function clamp(x: number, y: number, width = FAB_SIZE, height = FAB_SIZE + 34) {
  const maxX = window.innerWidth - width - MARGIN;
  const maxY = window.innerHeight - height - MARGIN;
  return {
    x: Math.min(Math.max(MARGIN, x), maxX),
    y: Math.min(Math.max(MARGIN, y), maxY),
  };
}

const SerenaFAB = () => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isChat = location.pathname.startsWith("/chat/");
  const size = isChat ? 44 : FAB_SIZE;
  const width = isChat ? 112 : FAB_SIZE;
  const height = isChat ? 80 : FAB_SIZE + 34;
  // No chat, o botão mora dentro da faixa reservada acima da caixa de mensagem (a "doca"):
  // acompanha a faixa quando a caixa cresce ou o teclado abre, e por isso nunca fica em cima
  // da caixa nem do texto abaixo dela. Só passa a flutuar se a aluna arrastar.
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    setMoved(false);
    if (isChat) {
      const attach = () => setDock(document.getElementById("serena-chat-dock"));
      const mutations = new MutationObserver(attach);
      mutations.observe(document.body, { childList: true, subtree: true });
      const resize = () => setPos((p) => (p ? clamp(p.x, p.y, width, height) : p));
      attach();
      window.addEventListener("resize", resize);
      return () => {
        mutations.disconnect();
        window.removeEventListener("resize", resize);
        setDock(null);
      };
    }
    const saved = loadPos();
    if (saved) {
      setPos(clamp(saved.x, saved.y));
    } else {
      setPos(clamp(window.innerWidth - FAB_SIZE - 16, window.innerHeight / 2 - FAB_SIZE / 2));
    }
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isChat, location.pathname, width, height]);

  const docked = isChat && !moved;
  if (location.pathname === "/chat/serena") return null;
  if (isChat ? !dock : !pos) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = (e.currentTarget.closest("[data-serena-fab]") as HTMLElement).getBoundingClientRect();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: box.left, origY: box.top, moved: false };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 4) d.moved = true;
    if (d.moved) {
      if (isChat) setMoved(true);
      setPos(clamp(d.origX + dx, d.origY + dy, width, height));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    setDragging(false);
    dragRef.current = null;
    if (d?.moved) {
      if (!isChat) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pos)); } catch {}
      } else {
        // solto em cima da caixa de mensagem: volta para a faixa reservada
        const composer = document.querySelector("[data-chat-composer]")?.getBoundingClientRect();
        if (composer && pos && pos.y + height > composer.top) setMoved(false);
      }
    } else {
      setShowTooltip((v) => !v);
    }
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  // Tooltip opens to the left if FAB is on the right half
  const tooltipOnLeft = docked || !pos || pos.x > window.innerWidth / 2;

  const fab = (
    <div
      className={`${docked ? "absolute" : "fixed"} z-50 flex flex-col items-center`}
      data-serena-fab
      style={docked || !pos ? { right: MARGIN, top: 4, touchAction: "none" } : { left: pos.x, top: pos.y, touchAction: "none" }}
    >
      {showTooltip && (
        <div
          className="absolute bg-card border shadow-lg rounded-xl p-3 w-[220px] animate-fade-in"
          style={{
            ...(isChat ? { bottom: height + 8 } : { top: FAB_SIZE + 8 }),
            ...(tooltipOnLeft ? { right: 0 } : { left: 0 }),
          }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-display text-sm text-foreground">Serena</span>
            <Button variant="ghost" size="icon" onClick={() => setShowTooltip(false)} className="h-6 w-6 text-muted-foreground hover:text-foreground" aria-label="Fechar apoio da Serena">
              <X size={14} />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mb-2">{SERENA.role}</p>
          <Button
            onClick={() => { navigate(`/chat/${SERENA.id}`); setShowTooltip(false); }}
            className="w-full text-xs font-semibold py-1.5 rounded-lg text-primary-foreground bg-sage-mid"
          >
            Conversar com Serena
          </Button>
        </div>
      )}

      <Button
        aria-label="Serena, Apoio Emocional & Mindset"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { setDragging(false); dragRef.current = null; }}
        onClick={(e) => { if (e.detail === 0) setShowTooltip((v) => !v); }}
        className="rounded-full p-0 flex items-center justify-center select-none ring-4 ring-primary-foreground/70"
        style={{
          width: size,
          height: size,
          fontSize: isChat ? 24 : 34,
          background: "var(--gradient-serena)",
          boxShadow: "var(--shadow-serena)",
          cursor: dragging ? "grabbing" : "grab",
          touchAction: "none",
          transition: dragging ? "none" : "transform 0.15s",
          transform: dragging ? "scale(1.05)" : "scale(1)",
        }}
        title="Serena (arraste para mover)"
      >
        🧘‍♀️
      </Button>
      <div
        className="pointer-events-none mt-1.5 px-2 py-0.5 rounded-lg text-center"
        style={{
          width,
          fontFamily: "'Montserrat', sans-serif",
          fontSize: 10,
          fontWeight: 600,
          color: "hsl(var(--primary))",
          background: "hsl(var(--primary-foreground) / 0.85)",
          backdropFilter: "blur(4px)",
          lineHeight: 1.15,
        }}
      >
        Apoio Emocional & Mindset
      </div>
    </div>
  );

  return isChat && dock ? createPortal(fab, dock) : fab;
};

export default SerenaFAB;
