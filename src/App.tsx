import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ProjectProvider } from "@/hooks/useProject";
import { AgentProgressProvider } from "@/contexts/AgentProgressContext";
import AppLayout from "@/components/AppLayout";
import Login from "@/pages/Login";
import ResetPassword from "@/pages/ResetPassword";
import Index from "@/pages/Index";
import Conheca from "@/pages/Conheca";
import AcessoBloqueado from "@/pages/AcessoBloqueado";
import Home from "@/pages/Home";
import Trilha from "@/pages/Trilha";
import Favoritos from "@/pages/Favoritos";
import Projetos from "@/pages/Projetos";
import ProjetoDetalhe from "@/pages/ProjetoDetalhe";
import Chat from "@/pages/Chat";
import Configuracoes from "@/pages/Configuracoes";
import AdminPage from "@/pages/AdminPage";
import ImportarAlunas from "@/pages/ImportarAlunas";
import EnviarAviso from "@/pages/EnviarAviso";
import EnviarBoasVindas from "@/pages/EnviarBoasVindas";
import Materiais from "@/pages/Materiais";
import NotFound from "@/pages/NotFound";
import { InstallBanner } from "@/components/InstallBanner";
import { UpdateNotice } from "@/components/UpdateNotice";
import { isReadOnlyPath } from "@/lib/access";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, access, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-ciano border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  // Conta nunca liberada (ou sem perfil): não entra.
  if (access === "none") return <Navigate to="/acesso-bloqueado" replace />;

  // Acesso encerrado: só as telas de leitura (projetos, conversas e configurações).
  if (access === "ended" && !isReadOnlyPath(pathname)) return <Navigate to="/projetos" replace />;

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, access, loading } = useAuth();

  if (loading) return null;

  if (user) {
    if (access === "none") return <Navigate to="/acesso-bloqueado" replace />;
    return <Navigate to={access === "ended" ? "/projetos" : "/home"} replace />;
  }

  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <InstallBanner />
      <UpdateNotice />
      <BrowserRouter>
        <AuthProvider>
          <ProjectProvider>
            <AgentProgressProvider>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route
                  path="/login"
                  element={
                    <PublicRoute>
                      <Login />
                    </PublicRoute>
                  }
                />
                <Route path="/conheca" element={<Conheca />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/acesso-bloqueado" element={<AcessoBloqueado />} />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/home" element={<Home />} />
                  <Route path="/trilha" element={<Trilha />} />
                  <Route path="/favoritos" element={<Favoritos />} />
                  <Route path="/projetos" element={<Projetos />} />
                  <Route path="/projetos/:projectId" element={<ProjetoDetalhe />} />
                  <Route path="/chat/:agentId" element={<Chat />} />
                  <Route path="/materiais" element={<Materiais />} />
                  <Route path="/configuracoes" element={<Configuracoes />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/admin/importar" element={<ImportarAlunas />} />
                  <Route path="/admin/aviso" element={<EnviarAviso />} />
                  <Route path="/admin/boas-vindas" element={<EnviarBoasVindas />} />
                </Route>

                <Route path="*" element={<NotFound />} />
              </Routes>
            </AgentProgressProvider>
          </ProjectProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
