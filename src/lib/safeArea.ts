// Margens seguras do iPhone (barra de status em cima, barrinha embaixo), lidas das variáveis de src/index.css.

const MARGIN = 12;

export function readSafeArea(): { top: number; bottom: number } {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;padding-top:var(--safe-top);padding-bottom:var(--safe-bottom)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const top = parseFloat(cs.paddingTop) || 0;
  const bottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  return { top, bottom };
}

/** Posição vertical que mantém uma caixa inteira dentro da área útil; se não couber, encosta no topo útil. */
export function clampTop(top: number, height: number, viewportHeight: number, safeTop: number, safeBottom: number): number {
  const min = safeTop + MARGIN;
  const max = viewportHeight - safeBottom - MARGIN - height;
  return Math.max(min, Math.min(top, max));
}

/** Primeiro seletor cujo elemento está de fato na tela (a barra lateral some no celular). */
export function visibleElement(...selectors: string[]): Element {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el && el.getClientRects().length > 0) return el;
  }
  return document.querySelector(selectors[0]) ?? document.body;
}

/** Tour: o balão nunca fica por baixo do relógio nem da barrinha do iPhone. */
export function keepPopoverInSafeArea() {
  const popover = document.querySelector<HTMLElement>(".driver-popover");
  if (!popover) return;
  const rect = popover.getBoundingClientRect();
  const { top, bottom } = readSafeArea();
  const wanted = clampTop(rect.top, rect.height, window.innerHeight, top, bottom);
  if (Math.abs(wanted - rect.top) < 1) return;
  popover.style.top = `${wanted}px`;
  popover.style.bottom = "auto";
}
