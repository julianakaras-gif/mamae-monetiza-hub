import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

// A seta de voltar sempre leva a algum lugar: volta uma página se a aluna já passou por
// outra tela do app nesta aba; se abriu direto (link de e-mail, favorito), vai para o destino fixo.
// O roteador numera cada página visitada em history.state.idx; 0 é a primeira aberta na aba.
export function hasAppHistory(state: unknown): boolean {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" && idx > 0;
}

export function useGoBack(fallback = "/home") {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hasAppHistory(window.history.state)) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
