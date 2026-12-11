// Regras puras da aparência do e-book em PDF.
import type { EbookTheme } from "../../supabase/functions/_shared/ebook";

export type ResolvedTheme = {
  background: string;
  block: string;
  accent: string;
  text: string;
  headingFont: string;
  bodyFont: string;
};

// Paleta neutra do desperta, usada quando a etapa de identidade de marca não foi concluída.
export const NEUTRAL_THEME: ResolvedTheme = {
  background: "#FBF6F3",
  block: "#F0D9D3",
  accent: "#7A2E43",
  text: "#3D2A2E",
  headingFont: "Cormorant Garamond",
  bodyFont: "Montserrat",
};

// Fontes gratuitas usadas quando a fonte indicada não está disponível.
export const FALLBACK_HEADING_FONT = "Poppins";
export const FALLBACK_BODY_FONT = "Nunito Sans";

// Usa as cores da marca só quando as quatro vieram; as fontes valem separadamente.
export function resolveTheme(theme: EbookTheme | null | undefined): ResolvedTheme {
  const hasColors = !!(theme?.background && theme.block && theme.accent && theme.text);
  return {
    background: hasColors ? theme!.background! : NEUTRAL_THEME.background,
    block: hasColors ? theme!.block! : NEUTRAL_THEME.block,
    accent: hasColors ? theme!.accent! : NEUTRAL_THEME.accent,
    text: hasColors ? theme!.text! : NEUTRAL_THEME.text,
    headingFont: theme?.heading_font || (hasColors ? FALLBACK_HEADING_FONT : NEUTRAL_THEME.headingFont),
    bodyFont: theme?.body_font || (hasColors ? FALLBACK_BODY_FONT : NEUTRAL_THEME.bodyFont),
  };
}

export const fontSlug = (name: string) => name.trim().toLowerCase().replace(/\s+/g, "-");

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Entre as opções, a cor que mais se lê sobre o fundo dado.
export function pickReadable(bg: string, options: string[]): string {
  return options.reduce((best, c) => (contrast(bg, c) > contrast(bg, best) ? c : best));
}

// Nome do arquivo: o título do e-book, sem caracteres que o sistema não aceita.
export function pdfFileName(title: string): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 120);
  return `${clean || "Meu e-book"}.pdf`;
}

// Separa **negrito** do resto, para o PDF.
export function inlineRuns(text: string): { text: string; bold?: boolean }[] {
  const runs: { text: string; bold?: boolean }[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index) });
    runs.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs.length ? runs : [{ text }];
}
