import { Home, Map, Star, FolderOpen, Settings } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { SERENA } from "@/data/agents";
import { useAuth } from "@/hooks/useAuth";

const navItems = [
  { title: "Início", path: "/home", icon: Home },
  { title: "Trilha", path: "/trilha", icon: Map },
  { title: "Projetos", path: "/projetos", icon: FolderOpen },
  { title: "Favoritos", path: "/favoritos", icon: Star },
];

// Acesso encerrado: só as telas de leitura.
const readOnlyItems = [
  { title: "Projetos", path: "/projetos", icon: FolderOpen },
  { title: "Configurações", path: "/configuracoes", icon: Settings },
];

const BottomNav = () => {
  const location = useLocation();
  const { readOnly } = useAuth();

  if (location.pathname.startsWith("/chat/")) return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden flex items-center justify-around border-t"
      style={{
        backgroundColor: "hsl(var(--primary))",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {(readOnly ? readOnlyItems : navItems).map((item) => {
        const isActive = location.pathname === item.path;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            className={`flex flex-col items-center gap-1 py-2.5 px-4 rounded-xl text-xs font-medium transition-colors ${
              isActive ? "bg-primary-foreground/15" : ""
            }`}
            style={{ color: isActive ? "hsl(var(--primary-foreground))" : "hsl(var(--primary-foreground) / 0.8)" }}
          >
            <item.icon size={20} />
            <span>{item.title}</span>
          </NavLink>
        );
      })}
      <NavLink
        to={`/chat/${SERENA.id}`}
        className={`flex flex-col items-center gap-1 py-2.5 px-4 rounded-xl text-xs font-medium transition-colors ${
          location.pathname === `/chat/${SERENA.id}` ? "bg-primary-foreground/15" : ""
        }`}
        style={{
          color: location.pathname === `/chat/${SERENA.id}` ? "hsl(var(--primary-foreground))" : "hsl(var(--primary-foreground) / 0.8)",
        }}
      >
        <span className="text-lg leading-none">🧘‍♀️</span>
        <span>Serena</span>
      </NavLink>
    </nav>
  );
};

export default BottomNav;