import { Fragment, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useGoBack } from "@/lib/goBack";
import { ArrowLeft, Send, Star, CheckCircle2, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAgentProgress } from "@/hooks/useAgentProgress";
import { useProject } from "@/hooks/useProject";
import { useTrilhas } from "@/hooks/useTrilhas";
import { findAgent, TRILHA_LABELS, SERENA, type TrilhaId } from "@/data/agents";
import { getAgentPhotoUrl } from "@/data/agentPhotos";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import ChatMessageContent from "@/components/ChatMessage";
import { messageUsageKey, useMessageUsage } from "@/hooks/useMessageUsage";
import { usageWarning } from "@/lib/messageUsage";
import { stripInternalMarkers, toPlainText } from "@/lib/messageText";
import EbookDownload from "@/components/EbookDownload";
import { useBusy } from "@/lib/appUpdate";
import { accessEndedMessage } from "@/lib/access";
import { countLiraReplies, MIN_LIRA_REPLIES } from "../../supabase/functions/_shared/ebook";
import { ponteDaMensagem, PONTE_MENSAGEM_DIRETA } from "../../supabase/functions/_shared/prompt-ponte";
import PromptPonte from "@/components/PromptPonte";
import { askedDirect, BRIDGE_PROMPT_COLUMNS, bridgePromptKeys, repliesAfterDirect, type BridgePrompt } from "@/lib/bridgePrompts";
import { artigoDoRobo, enterEnvia, entregaProntaNaConversa, lerFormato, mostraConcluirDiscreto, mostraEbook, proximaEtapa, rotuloConcluir, temEtapaPronta } from "../../supabase/functions/_shared/melhorias";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  /** Prompt-ponte entregue nesta resposta (vem do marcador salvo na conversa). */
  ponteId?: string | null;
  /** O robô sinalizou que terminou a entrega desta etapa (sinal interno, nunca aparece na tela). */
  pronta?: boolean;
}

// Abertura com contexto: uma conversa só pede a abertura uma vez, mesmo que a tela monte duas vezes.
const aberturasEmCurso = new Map<string, Promise<ChatMessage[] | null>>();

// Concluir e seguir: a próxima conversa abre na hora, com um aviso, enquanto o resumo da etapa anterior termina
// no servidor. A abertura da próxima só é pedida depois que o resumo foi salvo.
let conclusaoEmCurso: { de: string; para: string; promise: Promise<void> } | null = null;

// Mensagem salva → mensagem da tela: guarda o prompt-ponte ligado a ela e tira os marcadores internos.
const fromSaved = (m: { id: string; role: string; content: string }): ChatMessage => ({
  id: m.id,
  role: m.role as "user" | "assistant",
  content: m.role === "assistant" ? stripInternalMarkers(m.content) : m.content,
  ponteId: m.role === "assistant" ? ponteDaMensagem(m.content) : null,
  pronta: m.role === "assistant" && temEtapaPronta(m.content),
});

const SOFIA_AGENT = {
  id: "sofia",
  name: "Sofia",
  role: "Guia de Entrada",
  desc: "",
};

const SERENA_AGENT = {
  id: "serena",
  name: "Serena",
  role: SERENA.role,
  desc: "",
};

const Chat = () => {
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const { user, readOnly: accountReadOnly, profile, refreshProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSession = searchParams.get("session");
  const [historical, setHistorical] = useState(false);
  const readOnly = accountReadOnly || historical;
  const [previousSofia, setPreviousSofia] = useState<{ id: string; started_at: string }[]>([]);
  const [sofiaCurrent, setSofiaCurrent] = useState<string | null>(null);
  // Sem página anterior no app (link direto, recarga), a seta leva ao Início; nunca à Trilha,
  // que devolve para a Sofia quando o projeto ainda não tem trilha.
  const goBack = useGoBack(readOnly ? "/projetos" : "/home");
  const queryClient = useQueryClient();
  const usageNotice = usageWarning(useMessageUsage());
  const { favorites, toggleFavorite, refetch, completedAgents, skippedAgents } = useAgentProgress();
  const { activeProject, activeProjectId, projects, loading: projectsLoading, loadProjects, setProject } = useProject();

  const { welcomes, error: welcomeError, retry: retryWelcomes, sofiaNova, resetProjects, promptPonte, melhorias, nodesOf } = useTrilhas();
  const welcome = agentId ? welcomes[agentId] : undefined;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [initializing, setInitializing] = useState(true);
  // Pacote de melhorias (só para quem o servidor liberou): abertura sendo escrita, aviso de busca e confirmação de concluir.
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);
  // Chegou aqui por "Concluir e seguir": o resumo da etapa anterior ainda está sendo passado para esta especialista.
  const [passing, setPassing] = useState(false);
  // Celular (toque): Enter pula linha e só o botão envia. No computador, Enter envia.
  const [touch] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches);
  // A new version never reloads the page over a draft or a pending answer.
  useBusy("chat", isStreaming || isCompleting || opening || input.trim() !== "");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isSerena = agentId === "serena";
  const isSofia = agentId === "sofia";

  const agent = isSofia ? SOFIA_AGENT : isSerena ? SERENA_AGENT : agentId ? findAgent(agentId) : null;

  const trilhaId = (activeProject as any)?.trilha as TrilhaId | undefined;
  const trilha = trilhaId ? TRILHA_LABELS[trilhaId] : undefined;

  const themeColor = isSofia ? "hsl(var(--primary))" : isSerena ? SERENA.color : trilha?.cor ?? "hsl(var(--primary))";
  const headerEmoji = isSofia ? "🌿" : isSerena ? "💛" : trilha?.emoji ?? "";
  const headerLabel = isSofia ? "Diagnóstico" : isSerena ? "Apoio" : trilha?.nome ?? "";

  const photoUrl = agentId ? getAgentPhotoUrl(agentId) : null;

  const isFav = agentId ? favorites.has(agentId) : false;
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const hasUserMessage = messages.some((m) => m.role === "user");
  // Prompt-ponte: só para quem o servidor liberou nesta especialista. Para as demais, nada muda.
  const ponteOn = !!agentId && promptPonte.includes(agentId);
  const { data: ponte = null } = useQuery({
    queryKey: bridgePromptKeys.session(sessionId),
    enabled: ponteOn && !!sessionId,
    queryFn: async (): Promise<BridgePrompt | null> => {
      const { data, error } = await supabase
        .from("bridge_prompts")
        .select(BRIDGE_PROMPT_COLUMNS)
        .eq("session_id", sessionId!)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  // "Prefiro receber aqui dentro": a Lira ainda não escreveu o material, então o botão pede que ela escreva
  // aqui na conversa. O pedido fica na própria conversa, e é por ele que a tela sabe da escolha.
  const ponteIdx = ponte ? messages.findIndex((m) => m.ponteId === ponte.id) : -1;
  const directAsked = ponteIdx >= 0 && askedDirect(messages, ponteIdx);
  const [showPromptAgain, setShowPromptAgain] = useState(false);
  useEffect(() => { setShowPromptAgain(false); }, [ponte?.id, directAsked]);
  const choosePreferDirect = (value: boolean) => {
    if (!value) { setShowPromptAgain(true); return; }
    setShowPromptAgain(false);
    if (!directAsked) sendMessage(PONTE_MENSAGEM_DIRETA);
  };
  // O e-book em PDF aparece quando há conteúdo escrito, como hoje. Numa conversa com prompt-ponte,
  // o conteúdo só começa a ser escrito depois do pedido de entrega aqui dentro.
  const hasPonte = ponteOn && messages.some((m) => !!m.ponteId);
  // Com o pacote de melhorias: só depois de "Prefiro receber aqui dentro", com o material escrito, e só para e-book.
  // Depois de "Prefiro receber aqui dentro", a entrega só volta a estar pronta com o material escrito.
  const pronta = melhorias && entregaProntaNaConversa(messages, ponteOn ? PONTE_MENSAGEM_DIRETA : null);
  const showEbook = !readOnly && agentId === "lira" && !!sessionId && (melhorias
    ? mostraEbook({ temPonte: hasPonte, tipo: ponte?.delivery_type, pediuAqui: directAsked, respostasDepois: repliesAfterDirect(messages), respostas: countLiraReplies(messages), pronta, minimo: MIN_LIRA_REPLIES })
    : (hasPonte ? repliesAfterDirect(messages) : countLiraReplies(messages)) >= MIN_LIRA_REPLIES);
  const conversationKey = `${messages.length}:${messages[messages.length - 1]?.content.length ?? 0}`;

  const copyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(toPlainText(content));
      toast.success("Copiado!");
    } catch {
      toast.error("Não consegui copiar. Selecione o texto e copie manualmente.");
    }
  };

  const canComplete = !readOnly && !isSerena && !isSofia && hasUserMessage && !!lastAssistant && !isStreaming;

  // Pacote de melhorias: para onde o botão "Concluir e seguir" leva. A escolha de formato (Lira, Noa ou Eron)
  // vem do sinal que a Aya (ou, em projeto antigo, a Talia) deixou na conversa; sem sinal, a aluna escolhe na Trilha.
  const nodes = useMemo(() => nodesOf(trilhaId), [nodesOf, trilhaId]);
  const nodeIdx = agentId ? nodes.findIndex((n) => n.includes(agentId)) : -1;
  const precisaFormato = melhorias && nodeIdx >= 0 && (nodes[nodeIdx + 1]?.length ?? 0) > 1;
  const { data: formato = null } = useQuery({
    queryKey: ["formato-etapa", user?.id, activeProjectId],
    enabled: precisaFormato && !!user && !!activeProjectId,
    queryFn: async (): Promise<string | null> => {
      const { data: sessions } = await supabase.from("agent_sessions").select("id").eq("user_id", user!.id).eq("project_id", activeProjectId!).in("agent_id", ["aya", "talia"]);
      const ids = (sessions ?? []).map((x) => x.id);
      if (!ids.length) return null;
      const { data: msgs } = await supabase.from("messages").select("content, created_at").in("session_id", ids).eq("role", "assistant").ilike("content", "%[[FORMATO:%").order("created_at", { ascending: false }).limit(1);
      return lerFormato(msgs?.[0]?.content);
    },
  });
  const proxima = useMemo(
    () => proximaEtapa(nodes, agentId ?? "", formato, new Set([...completedAgents, ...skippedAgents])),
    [nodes, agentId, formato, completedAgents, skippedAgents],
  );
  // O nome da próxima vem da mesma regra que o servidor passa para a especialista que encerra a etapa.
  const rotuloFinal = rotuloConcluir(proxima);
  const showDiscreet = melhorias && canComplete && mostraConcluirDiscreto(messages);

  const [resolvedSession, setResolvedSession] = useState<string | null>(null);
  useEffect(() => {
    if (!requestedSession || !user) { setResolvedSession(null); return; }
    let cancelled = false;
    supabase.from("agent_sessions").select("id,project_id").eq("id", requestedSession).eq("user_id", user.id).eq("agent_id", agentId).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      if (data?.project_id) setProject(data.project_id);
      if (!data) { toast.error("Conversa não encontrada."); setSearchParams({}, { replace: true }); }
      else setResolvedSession(data.id);
    });
    return () => { cancelled = true; };
  }, [requestedSession, user, agentId, setProject, setSearchParams]);

  // Guard: non-Serena chats require an active project
  useEffect(() => {
    if (isSerena || projectsLoading || (requestedSession && resolvedSession !== requestedSession)) return;
    if (!activeProjectId) {
      if (readOnly) {
        navigate("/projetos", { replace: true });
      } else if (projects.length === 0) {
        navigate("/home?new=1", { replace: true });
      } else {
        toast("Selecione um projeto para continuar.");
        navigate("/home", { replace: true });
      }
    }
  }, [isSerena, projectsLoading, activeProjectId, projects.length, navigate, readOnly, requestedSession, resolvedSession]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isSofia ? "auto" : "smooth" });
  }, [messages, isSofia]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      // No celular, com o pacote de melhorias, o campo cresce mais, porque Enter pula linha.
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, melhorias && touch ? 200 : 120) + "px";
    }
  }, [input, melhorias, touch]);

  // For non-Serena agents we require a project; Serena runs free.
  const sessionProjectId = isSerena ? null : activeProjectId;
  const ready = isSerena || !!activeProjectId;

  useEffect(() => {
    if (!user || !agentId || !agent || !ready || !welcome || (requestedSession && resolvedSession !== requestedSession)) return;
    let cancelled = false;

    // Abertura com contexto, pedida ao servidor. Devolve null quando não deu (a tela usa a abertura fixa).
    const openWithContext = (sid: string): Promise<ChatMessage[] | null> => {
      const running = aberturasEmCurso.get(sid);
      if (running) return running;
      const p = (async (): Promise<ChatMessage[] | null> => {
        try {
          const { data: { session: authSession } } = await supabase.auth.getSession();
          if (!authSession?.access_token) return null;
          const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${authSession.access_token}` },
            body: JSON.stringify({ agent_id: agentId, session_id: sid, project_id: sessionProjectId, abertura: true }),
          });
          if (!resp.ok) return null;
          const data = await resp.json();
          return Array.isArray(data?.messages) && data.messages.length > 0 ? data.messages.map(fromSaved) : null;
        } catch {
          return null;
        } finally {
          aberturasEmCurso.delete(sid);
        }
      })();
      aberturasEmCurso.set(sid, p);
      return p;
    };

    const init = async () => {
      setInitializing(true);
      setOpening(false);

      // Veio de "Concluir e seguir": espera o resumo da etapa anterior ser salvo antes de abrir esta conversa.
      const pendente = conclusaoEmCurso;
      if (pendente && pendente.para === agentId) {
        setPassing(true);
        try {
          await pendente.promise;
        } catch (err: any) {
          if (conclusaoEmCurso === pendente) {
            conclusaoEmCurso = null;
            toast.error(err?.message || "Erro ao concluir etapa");
          }
          if (cancelled) return;
          setPassing(false);
          setIsCompleting(false);
          navigate(`/chat/${pendente.de}`, { replace: true });
          return;
        }
        if (conclusaoEmCurso === pendente) {
          conclusaoEmCurso = null;
          toast.success("Etapa concluída! 🎉");
        }
        if (cancelled) return;
        setPassing(false);
        setIsCompleting(false);
      } else {
        setPassing(false);
      }

      setHistorical(false);
      setPreviousSofia([]);
      setSofiaCurrent(null);

      // Sofia nova abre pelo servidor: ele escolhe a conversa atual e mantém as antigas salvas.
      if (isSofia && sofiaNova && sessionProjectId) {
        const { data, error } = await supabase.functions.invoke("open-sofia", { body: { project_id: sessionProjectId, ...(requestedSession ? { session_id: requestedSession } : {}) } });
        if (cancelled) return;
        if (error) { toast.error("Não consegui abrir a Sofia. Tente novamente."); setInitializing(false); return; }
        if (data?.nova) {
          setHistorical(!!data.historico);
          setPreviousSofia(data.anteriores ?? []);
          setSofiaCurrent(data.current_session_id);
          const loaded: ChatMessage[] = (data.messages ?? []).map(fromSaved);
          if (data.retomada) loaded.push({ role: "assistant", content: data.retomada });
          setMessages(loaded.length ? loaded : [{ role: "assistant", content: welcome }]);
          setSessionId(data.session_id);
          setInitializing(false);
          return;
        }
      }
      if (!isSofia && agentId === "clara" && !requestedSession && sessionProjectId && resetProjects.includes(sessionProjectId)) {
        navigate("/chat/sofia", { replace: true });
        return;
      }

      let query = supabase
        .from("agent_sessions")
        .select("id, status")
        .eq("user_id", user.id)
        .eq("agent_id", agentId)
        .order("started_at", { ascending: false })
        .limit(10);

      if (sessionProjectId) {
        query = query.eq("project_id", sessionProjectId);
      } else {
        query = query.is("project_id", null);
      }

      if (requestedSession) query = query.eq("id", requestedSession);
      const { data: existingSessions } = await query;
      if (cancelled) return;

      let sid: string | null = null;

      if (existingSessions && existingSessions.length > 0) {
        const sessionsWithHistory = await Promise.all(
          existingSessions.map(async (session) => {
            const { data: historyMessages } = await supabase
              .from("messages")
              .select("id, role, content")
              .eq("session_id", session.id)
              .order("created_at", { ascending: true });

            return {
              session,
              historyMessages: historyMessages ?? [],
            };
          })
        );

        const selectedSession =
          sessionsWithHistory.find(({ historyMessages }) =>
            historyMessages.some((message) => message.role === "user")
          ) ?? sessionsWithHistory[0];

        sid = selectedSession.session.id;
        const historyMessages = selectedSession.historyMessages;

        if (historyMessages && historyMessages.length > 0) {
          setMessages(historyMessages.map(fromSaved));
        } else if (melhorias && !isSofia && !isSerena && !accountReadOnly && !requestedSession) {
          // Conversa aberta e ainda vazia: pede a abertura com contexto (o servidor nunca repete).
          setMessages([]); setSessionId(sid); setInitializing(false); setOpening(true);
          const opened = await openWithContext(sid);
          if (cancelled) return;
          setOpening(false);
          setMessages(opened ?? [{ role: "assistant", content: welcome }]);
          return;
        } else {
          setMessages([{ role: "assistant", content: welcome }]);
        }
      } else if (accountReadOnly) {
        // Acesso encerrado: não abre conversa nova, só mostra o que já existe.
        setMessages([{ role: "assistant", content: welcome }]);
      } else {
        const insertData: any = { user_id: user.id, agent_id: agentId };
        if (sessionProjectId) insertData.project_id = sessionProjectId;

        const { data: newSession, error } = await supabase
          .from("agent_sessions")
          .insert(insertData)
          .select("id")
          .single();

        if (error || !newSession) {
          toast.error("Erro ao criar sessão");
          setInitializing(false);
          return;
        }

        sid = newSession.id;

        // Pacote de melhorias: a abertura é escrita pelo servidor, com o que as etapas anteriores já decidiram.
        // Sem contexto ou se algo falhar, entra a abertura fixa, como sempre.
        let opened: ChatMessage[] | null = null;
        if (melhorias && !isSofia && !isSerena) {
          setMessages([]); setSessionId(sid); setInitializing(false); setOpening(true);
          opened = await openWithContext(sid);
          if (cancelled) return;
          setOpening(false);
        }
        if (opened) {
          setMessages(opened);
        } else {
          await supabase.from("messages").insert({
            session_id: sid,
            role: "assistant",
            content: welcome,
          });

          setMessages([{ role: "assistant", content: welcome }]);
        }
      }

      setSessionId(sid);
      setInitializing(false);
    };

    init().catch(() => { if (!cancelled) { toast.error("Não consegui abrir a conversa. Tente novamente."); setInitializing(false); } });
    return () => { cancelled = true; };
  }, [user, agentId, ready, sessionProjectId, accountReadOnly, welcome, sofiaNova, melhorias, requestedSession, resolvedSession]);

  const sendMessage = useCallback(async (override?: string) => {
    const fromButton = typeof override === "string";
    const userMessage = (fromButton ? override : input).trim();
    if (!userMessage || !sessionId || isStreaming || opening || !agent || readOnly) return;

    // Mensagem enviada por um botão não apaga o que a aluna estava digitando.
    if (!fromButton) setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsStreaming(true);

    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const accessToken = authSession?.access_token;
      if (!accessToken) {
        toast.error("Sessão expirada. Faça login novamente.");
        setIsStreaming(false);
        return;
      }
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          agent_id: agentId,
          session_id: sessionId,
          project_id: sessionProjectId,
          message: userMessage,
        }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        // Acesso pode ter terminado com a tela aberta: confere de novo e passa para o modo de leitura.
        if (resp.status === 403) refreshProfile();
        throw new Error(errData.error || "Erro ao enviar mensagem");
      }

      if (!resp.body) throw new Error("No response body");

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let assistantSoFar = "";
      let textBuffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") continue;
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.error) { toast.error(parsed.error); continue; }
            if (parsed.ponte?.id) {
              // O servidor guardou o prompt-ponte desta resposta: o cartão aparece logo abaixo dela.
              const row = parsed.ponte as BridgePrompt;
              queryClient.setQueryData(bridgePromptKeys.session(sessionId), row);
              queryClient.invalidateQueries({ queryKey: bridgePromptKeys.mine(user?.id) });
              setMessages((prev) => {
                const idx = prev.map((m) => m.role).lastIndexOf("assistant");
                return prev.map((m, i) => (i === idx ? { ...m, ponteId: row.id } : m));
              });
              continue;
            }
            if (typeof parsed.status === "string") { setStatus(parsed.status); continue; }
            if (parsed.pronta === true) {
              // O robô terminou a entrega: aparece o botão de concluir e seguir, no fim da conversa.
              setMessages((prev) => {
                const idx = prev.map((m) => m.role).lastIndexOf("assistant");
                return prev.map((m, i) => (i === idx ? { ...m, pronta: true } : m));
              });
              continue;
            }
            if (typeof parsed.replace === "string") {
              // O servidor conferiu a resposta (um link sem fonte perdeu o endereço): vale o texto conferido.
              assistantSoFar = parsed.replace;
              const checked = assistantSoFar;
              setMessages((prev) => {
                const idx = prev.map((m) => m.role).lastIndexOf("assistant");
                return prev.map((m, i) => (i === idx && !m.id ? { ...m, content: checked } : m));
              });
              continue;
            }
            const text = parsed.text;
            if (text) {
              setStatus(null);
              assistantSoFar += text;
              const currentContent = assistantSoFar;
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last?.role === "assistant" && !last.id) {
                  return prev.map((m, i) =>
                    i === prev.length - 1 ? { ...m, content: currentContent } : m
                  );
                }
                return [...prev, { role: "assistant", content: currentContent }];
              });
            }
          } catch {
            /* wait for more data */
          }
        }
      }
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar mensagem");
    } finally {
      setIsStreaming(false);
      setStatus(null);
      queryClient.invalidateQueries({ queryKey: messageUsageKey(user?.id) });
      // O formato fechado nesta conversa muda a etapa seguinte da trilha e o botão de concluir.
      if (melhorias && (agentId === "aya" || agentId === "talia")) {
        queryClient.invalidateQueries({ queryKey: ["trilhas"] });
        queryClient.invalidateQueries({ queryKey: ["formato-etapa"] });
      }
    }

    // Sofia: assim que a trilha for definida no projeto, segue para a trilha
    if (isSofia && sessionProjectId && !historical) {
      const { data: proj } = await supabase
        .from("projects")
        .select("trilha")
        .eq("id", sessionProjectId)
        .maybeSingle();
      const newConfirmed = sofiaCurrent
        ? await supabase.functions.invoke("open-sofia", { body: { project_id: sessionProjectId } })
        : null;
      if ((proj as any)?.trilha && (!sofiaCurrent || newConfirmed?.data?.confirmed)) {
        await loadProjects();
        await queryClient.invalidateQueries({ queryKey: ["trilhas"] });
        toast.success("Sua trilha foi definida! 🎉");
        navigate("/trilha", { replace: true });
      }
    }
  }, [input, sessionId, isStreaming, opening, agentId, agent, sessionProjectId, isSofia, loadProjects, navigate, readOnly, refreshProfile, historical, sofiaCurrent, melhorias]);

  const handleComplete = async () => {
    if (!sessionId || !user || !agent || readOnly || isCompleting) return;
    setIsCompleting(true);

    const concluir = async () => {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-agent`;
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const accessToken = authSession?.access_token;
      if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          agent_id: agentId,
          agent_name: agent.name,
          agent_role: agent.role,
          session_id: sessionId,
          project_id: sessionProjectId,
        }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        if (resp.status === 403) refreshProfile();
        throw new Error(errData.error || "Erro ao concluir etapa");
      }
      await refetch();
    };

    // Pacote de melhorias: a próxima conversa abre na hora, com um aviso, enquanto o resumo termina no servidor.
    // A etapa só fica concluída (e a próxima liberada) quando o servidor responde; se falhar, a aluna volta para cá.
    if (melhorias && proxima.tipo === "robo" && agentId) {
      const promise = concluir().then(() => {
        queryClient.invalidateQueries({ queryKey: ["formato-etapa"] });
        queryClient.invalidateQueries({ queryKey: ["trilhas"] });
      });
      promise.catch(() => undefined);
      conclusaoEmCurso = { de: agentId, para: proxima.agentId, promise };
      navigate(`/chat/${proxima.agentId}`);
      return;
    }

    try {
      await concluir();
      toast.success("Etapa concluída! 🎉");
      navigate("/trilha");
    } catch (err: any) {
      toast.error(err.message || "Erro ao concluir etapa");
    } finally {
      setIsCompleting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (melhorias) {
      // No celular (toque), Enter pula linha e só o botão envia; no computador, Enter envia.
      if (enterEnvia({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing }, touch)) {
        e.preventDefault();
        sendMessage();
      }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!agent) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Agente não encontrado.</p>
      </div>
    );
  }

  if (welcomeError) {
    return <div className="p-8 text-center"><p>Não foi possível carregar o robô.</p>
      <button onClick={() => retryWelcomes()} className="mt-4 text-primary underline">Tentar novamente</button></div>;
  }

  if (!ready || initializing) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        {passing && (
          <p role="status" data-testid="passando-etapa" className="text-sm text-muted-foreground max-w-xs">
            Passando tudo o que vocês decidiram para {artigoDoRobo(agent.id)} {agent.name}...
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col h-[calc(100dvh-var(--safe-top))] md:h-[calc(100vh-var(--safe-top))] bg-background">
        {/* Header */}
        <div
          className="relative z-20 flex items-center gap-1 md:gap-3 px-1.5 md:px-4 pt-1.5 pb-1.5 md:pb-3 border-b bg-card shrink-0"
        >
          <button
            type="button"
            onClick={goBack}
            className="h-11 w-11 shrink-0 flex items-center justify-center rounded-lg hover:bg-muted transition-colors"
            style={{ touchAction: "manipulation" }}
            aria-label="Voltar"
          >
            <ArrowLeft size={18} className="text-foreground" />
          </button>

          {photoUrl ? (
            <img
              src={photoUrl}
              alt={`Foto da agente ${agent.name}`}
              className="w-8 h-8 md:w-10 md:h-10 rounded-full object-cover shrink-0"
            />
          ) : (
            <div
              className="w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center text-xs md:text-sm font-bold shrink-0"
              style={{ backgroundColor: `color-mix(in srgb, ${themeColor} 8%, transparent)`, color: themeColor }}
              aria-hidden="true"
            >
              {agent.name.charAt(0)}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-sm text-foreground m-0">{agent.name}</h1>
              {headerLabel && (
                <Badge
                  className="text-xs px-2 py-0 border-0 hidden sm:inline-flex"
                  style={{ backgroundColor: `color-mix(in srgb, ${themeColor} 13%, transparent)`, color: themeColor }}
                >
                  {headerEmoji} {headerLabel}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{agent.role}</p>
          </div>

          {showDiscreet && (
            <button
              onClick={() => (pronta ? handleComplete() : setConfirmComplete(true))}
              disabled={isCompleting || isStreaming}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium bg-card hover:bg-muted transition-colors disabled:opacity-50"
              aria-label="Concluir esta etapa"
            >
              <CheckCircle2 size={14} />
              <span className="hidden xs:inline">Concluir</span>
            </button>
          )}

          {!melhorias && canComplete && (
            <button
              onClick={handleComplete}
              disabled={isCompleting || isStreaming}
              className="md:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-sage-mid text-sage-mid text-xs font-semibold bg-card disabled:opacity-50"
              aria-label="Concluir esta etapa"
            >
              <CheckCircle2 size={14} />
              <span className="hidden xs:inline">Concluir</span>
            </button>
          )}

          {!isSerena && (
            <button
              onClick={() => agentId && toggleFavorite(agentId)}
              className="p-1.5"
              aria-label={isFav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            >
              <Star
                size={18}
                className={isFav ? "fill-gold text-gold" : "text-muted-foreground/40 hover:text-gold"}
              />
            </button>
          )}
        </div>

        {isSofia && previousSofia.length > 0 && (
        <div className="px-4 py-2 border-b border-border bg-card text-sm">
          <label className="text-muted-foreground flex flex-wrap items-center gap-2">
            Conversa da Sofia
            <select aria-label="Conversa da Sofia" className="min-w-0 max-w-full bg-background border border-border rounded-lg p-2" value={requestedSession ?? sofiaCurrent ?? ""} onChange={(e) => setSearchParams(e.target.value === sofiaCurrent ? {} : { session: e.target.value })}>
              <option value={sofiaCurrent ?? ""}>Diagnóstico atual</option>
              {previousSofia.map((s) => <option key={s.id} value={s.id}>Conversa anterior: {new Date(s.started_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</option>)}
            </select>
          </label>
          {historical && <p className="mt-2 text-muted-foreground">Esta conversa está salva no histórico. Para continuar, escolha “Diagnóstico atual”.</p>}
        </div>
      )}

      {/* Messages */}
        <div data-chat-messages className="flex-1 min-h-0 overflow-y-auto px-3 md:px-4 py-4 space-y-4">
          {messages.map((msg, i) => (
            <Fragment key={i}>
            <div
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"} animate-fade-in`}
            >
              {msg.role === "assistant" &&
                (photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={`Foto da agente ${agent.name}`}
                    className="w-[36px] h-[36px] rounded-full object-cover shrink-0 mr-2 mt-1"
                  />
                ) : (
                  <div
                    className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mr-2 mt-1"
                    style={{ backgroundColor: `color-mix(in srgb, ${themeColor} 8%, transparent)`, color: themeColor }}
                    aria-hidden="true"
                  >
                    {agent.name.charAt(0)}
                  </div>
                ))}
              <div
                className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-3.5 md:px-4 py-2.5 md:py-3 text-sm leading-relaxed ${
                  msg.role === "user" ? "rounded-br-md text-primary-foreground" : "rounded-bl-md bg-card border-l-[3px]"
                }`}
                style={
                  msg.role === "user"
                    ? { backgroundColor: themeColor }
                    : { borderLeftColor: themeColor }
                }
              >
                <ChatMessageContent content={msg.content} role={msg.role} enhanced={melhorias} />
                {msg.role === "assistant" && !(isStreaming && i === messages.length - 1) && (
                  <div className="flex justify-end -mb-1 mt-1">
                    <button
                      type="button"
                      onClick={() => copyMessage(msg.content)}
                      className="p-1 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
                      aria-label="Copiar resposta"
                      title="Copiar"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
            {ponte && msg.ponteId === ponte.id && (
              <div className="md:pl-[44px] animate-fade-in">
                <PromptPonte
                  ponte={ponte}
                  direct={directAsked && !showPromptAgain}
                  directDisabled={isStreaming || readOnly}
                  onDirectChange={choosePreferDirect}
                  onSaved={(patch) => {
                    queryClient.setQueryData(bridgePromptKeys.session(sessionId), { ...ponte, ...patch });
                    queryClient.invalidateQueries({ queryKey: bridgePromptKeys.mine(user?.id) });
                  }}
                />
              </div>
            )}
            </Fragment>
          ))}

          {(((isStreaming || opening) && messages[messages.length - 1]?.role !== "assistant") || (isStreaming && !!status)) && (
            <div className="flex justify-start">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={`Foto da agente ${agent.name}`}
                  className="w-[36px] h-[36px] rounded-full object-cover shrink-0 mr-2 mt-1"
                />
              ) : (
                <div
                  className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mr-2 mt-1"
                  style={{ backgroundColor: `color-mix(in srgb, ${themeColor} 8%, transparent)`, color: themeColor }}
                  aria-hidden="true"
                >
                  {agent.name.charAt(0)}
                </div>
              )}
              <div
                className="bg-card border-l-[3px] rounded-2xl rounded-bl-md px-4 py-3"
                style={{ borderLeftColor: themeColor }}
              >
                <div className="flex items-center gap-1" role={status ? "status" : undefined}>
                  {status && <span className="mr-1.5 text-sm text-muted-foreground">{status}</span>}
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}

          {melhorias && canComplete && pronta && (
            <div className="md:pl-[44px] animate-fade-in">
              <button
                type="button"
                onClick={handleComplete}
                disabled={isCompleting}
                data-testid="concluir-e-seguir"
                className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-primary-foreground text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: themeColor }}
              >
                <CheckCircle2 size={18} className="shrink-0" />
                <span className="text-left">{isCompleting ? "Concluindo..." : rotuloFinal}</span>
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {!isSerena && <div id="serena-chat-dock" className="relative h-[88px] shrink-0" />}

        {/* Footer */}
        <div
          data-chat-composer
          className="border-t bg-card px-3 md:px-4 py-2.5 md:py-3 shrink-0"
          style={{ paddingBottom: "max(0.625rem, var(--safe-bottom))" }}
        >
          {!melhorias && canComplete && (
            <button
              onClick={handleComplete}
              disabled={isCompleting || isStreaming}
              className="hidden md:flex w-full mb-3 items-center justify-center gap-2 py-2 rounded-xl border-2 border-sage-mid text-sage-mid text-sm font-semibold bg-card hover:bg-sage-pale/20 transition-colors disabled:opacity-50"
              aria-label="Concluir esta etapa"
            >
              <CheckCircle2 size={16} />
              {isCompleting ? "Concluindo..." : "Concluir esta etapa"}
            </button>
          )}

          {showEbook && <EbookDownload sessionId={sessionId!} conversationKey={conversationKey} disabled={isStreaming} />}

          {readOnly ? (
            <p role="status" data-testid="access-ended" className="py-2 text-sm text-foreground text-center">
              {historical ? "Esta conversa está salva no histórico. Para continuar, escolha Diagnóstico atual acima." : accessEndedMessage(profile?.access_until)}
            </p>
          ) : (
          <>
          {usageNotice && (
            <p role="status" className="mb-2 text-xs text-muted-foreground text-center">
              {usageNotice}
            </p>
          )}

          <div className="flex items-end gap-2">
            <label htmlFor="chat-message-input" className="sr-only">Mensagem para o agente</label>
            <textarea
              id="chat-message-input"
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              enterKeyHint={melhorias && touch ? "enter" : undefined}
              placeholder="Digite sua mensagem..."
              rows={1}
              className="flex-1 resize-none rounded-xl border bg-background px-3 md:px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={isStreaming || opening}
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || isStreaming || opening}
              className="p-2.5 rounded-xl text-primary-foreground transition-colors disabled:opacity-30"
              style={{ backgroundColor: themeColor }}
              aria-label="Enviar mensagem"
            >
              <Send size={18} />
            </button>
          </div>

          {!isSerena && (
            <p className="mt-2 text-[11px] text-muted-foreground/70 text-center">
              Para iniciar uma nova conversa com este agente, crie um novo projeto em Início.
            </p>
          )}
          </>
          )}
        </div>
      </div>

      <AlertDialog open={confirmComplete} onOpenChange={setConfirmComplete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Concluir esta etapa agora?</AlertDialogTitle>
            <AlertDialogDescription>
              {agent.name} ainda não terminou a entrega desta etapa. Se você concluir agora, as próximas especialistas recebem só o que já foi conversado até aqui.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar a conversa</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmComplete(false); handleComplete(); }}>Concluir mesmo assim</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default Chat;
