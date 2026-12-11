import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { useAgentProgress } from "@/hooks/useAgentProgress";
import type { ReactNode } from "react";

const state = vi.hoisted(() => ({ user: { id: "student" }, projectId: "one", rows: [{ agent_id: "clara", completed: true, skipped: false }] }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/hooks/useAdmin", () => ({ useAdmin: () => ({ isAdmin: false }) }));
vi.mock("@/hooks/useProject", () => ({ useProject: () => ({ activeProjectId: state.projectId, activeProject: { trilha: "pp" } }) }));
vi.mock("@/hooks/useTrilhas", async () => {
  const { trilhaNodes } = await import("../../supabase/functions/_shared/trilhas");
  const nodesOf = (id: string) => trilhaNodes(id as never);
  return { useTrilhas: () => ({ nodesOf, trilhas: {}, loading: false }) };
});
vi.mock("@/contexts/AgentProgressContext", () => ({ useRealtimeProgress: () => ({ realtimeCompleted: new Set() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const query = { select: () => query, eq: () => query,
    then: (resolve: (value: unknown) => void) => Promise.resolve({ data: table === "user_progress" ? [...state.rows] : [], error: null }).then(resolve) };
  return query;
} } }));

describe("shared active project progress", () => {
  it("shows 5% for 1/19 and updates both consumers after a completion refetch", async () => {
    state.projectId = "one";
    state.rows = [{ agent_id: "clara", completed: true, skipped: false }];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result, rerender } = renderHook(() => ({ sidebar: useAgentProgress(), trail: useAgentProgress() }), { wrapper });
    await waitFor(() => expect(result.current.trail.getTrilhaProgress()).toEqual({ done: 1, total: 19 }));
    expect(result.current.sidebar.progressPercent).toBe(5);
    state.rows.push({ agent_id: "aya", completed: true, skipped: false });
    await act(async () => { await result.current.trail.refetch(); });
    await waitFor(() => expect(result.current.sidebar.progressPercent).toBe(11));
    expect(result.current.trail.getTrilhaProgress()).toEqual({ done: 2, total: 19 });
    state.projectId = "two";
    state.rows = [];
    rerender();
    await waitFor(() => expect(result.current.sidebar.progressPercent).toBe(0));
    expect(result.current.sidebar.completedAgents.size).toBe(0);
  });
});