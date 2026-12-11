// Gera o PDF do e-book no navegador (A5, fontes embutidas) a partir do e-book montado pelo servidor.
import type { Ebook, EbookBlock } from "../../supabase/functions/_shared/ebook";
import {
  contrast,
  FALLBACK_BODY_FONT,
  FALLBACK_HEADING_FONT,
  fontSlug,
  inlineRuns,
  pdfFileName,
  pickReadable,
  resolveTheme,
} from "@/lib/ebookTheme";

const PAGE = { width: 419.53, height: 595.28 }; // A5 em pontos
const MARGIN_X = 44;

async function fetchFontFile(family: string, weight: number, italic: boolean): Promise<string | null> {
  const url = `https://cdn.jsdelivr.net/fontsource/fonts/${fontSlug(family)}@latest/latin-${weight}-${italic ? "italic" : "normal"}.ttf`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 1000) return null;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch {
    return null;
  }
}

type FontFiles = { normal: string; bold: string; italics: string; bolditalics: string };

async function loadFamily(family: string): Promise<FontFiles | null> {
  const [normal, bold700, bold600, italic, boldItalic] = await Promise.all([
    fetchFontFile(family, 400, false),
    fetchFontFile(family, 700, false),
    fetchFontFile(family, 600, false),
    fetchFontFile(family, 400, true),
    fetchFontFile(family, 700, true),
  ]);
  if (!normal) return null;
  const bold = bold700 ?? bold600 ?? normal;
  return { normal, bold, italics: italic ?? normal, bolditalics: boldItalic ?? bold };
}

// Fonte indicada pela marca; se não estiver disponível, a equivalente gratuita.
async function loadWithFallback(family: string, fallback: string): Promise<FontFiles> {
  const files = (await loadFamily(family)) ?? (family === fallback ? null : await loadFamily(fallback));
  if (!files) throw new Error("FONTS");
  return files;
}

export async function buildEbookPdf(ebook: Ebook): Promise<{ blob: Blob; filename: string }> {
  const theme = resolveTheme(ebook.theme);
  const [heading, body, mod] = await Promise.all([
    loadWithFallback(theme.headingFont, FALLBACK_HEADING_FONT),
    loadWithFallback(theme.bodyFont, FALLBACK_BODY_FONT),
    import("pdfmake/build/pdfmake"),
  ]);
  const pdfMake: any = (mod as any).default ?? mod;

  const vfs: Record<string, string> = {};
  const fonts: Record<string, Record<string, string>> = { Heading: {}, Body: {} };
  for (const [name, files] of [["Heading", heading], ["Body", body]] as const) {
    for (const [style, data] of Object.entries(files)) {
      const file = `${name}-${style}.ttf`;
      vfs[file] = data;
      fonts[name][style] = file;
    }
  }

  const onCover = pickReadable(theme.accent, [theme.background, "#FFFFFF", theme.text]);
  const onBlock = pickReadable(theme.block, [theme.text, theme.background, "#FFFFFF"]);
  const headingColor = contrast45(theme.accent, theme.background) ? theme.accent : theme.text;

  const runs = (text: string) => inlineRuns(text);

  const block = (b: EbookBlock): any => {
    switch (b.type) {
      case "paragraph":
        return { text: runs(b.text), margin: [0, 0, 0, 9] };
      case "subheading":
        return { text: b.text, font: "Heading", bold: true, fontSize: 13, color: headingColor, margin: [0, 10, 0, 6], headlineLevel: 2 };
      case "list":
        return {
          [b.ordered ? "ol" : "ul"]: b.items.map((i) => ({ text: runs(i), margin: [0, 0, 0, 4] })),
          markerColor: headingColor,
          margin: [0, 0, 0, 9],
        };
      case "checklist":
        return {
          stack: b.items.map((i) => ({
            columns: [
              { width: 12, canvas: [{ type: "rect", x: 0, y: 2.5, w: 9, h: 9, r: 1.5, lineWidth: 0.9, lineColor: headingColor }] },
              { width: "*", text: runs(i) },
            ],
            columnGap: 7,
            margin: [0, 0, 0, 7],
          })),
          margin: [0, 2, 0, 6],
        };
      case "table": {
        const rows = b.rows.length ? b.rows : Array.from({ length: 5 }, () => b.headers.map(() => ""));
        return {
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: b.headers.map(() => "*"),
            heights: (row: number) => (row === 0 ? 18 : 30), // linhas altas para escrever à mão
            body: [
              b.headers.map((h) => ({ text: h, bold: true, fontSize: 9.5, color: onBlock, fillColor: theme.block })),
              ...rows.map((r) => r.map((c) => ({ text: c ? runs(c) : " ", fontSize: 9.5 }))),
            ],
          },
          layout: {
            hLineWidth: () => 0.7,
            vLineWidth: () => 0.7,
            hLineColor: () => theme.block,
            vLineColor: () => theme.block,
            paddingLeft: () => 6,
            paddingRight: () => 6,
            paddingTop: () => 6,
            paddingBottom: () => 6,
          },
          margin: [0, 4, 0, 12],
        };
      }
      case "callout":
        return {
          table: {
            widths: ["*"],
            body: [[{
              stack: [
                ...(b.title ? [{ text: b.title, font: "Heading", bold: true, fontSize: 11.5, color: onBlock, margin: [0, 0, 0, b.text ? 4 : 0] }] : []),
                ...(b.text ? [{ text: runs(b.text), color: onBlock }] : []),
              ],
              fillColor: theme.block,
            }]],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: () => 0,
            paddingLeft: () => 14,
            paddingRight: () => 14,
            paddingTop: () => 12,
            paddingBottom: () => 12,
          },
          unbreakable: (b.title + b.text).length < 900,
          margin: [0, 6, 0, 12],
        };
    }
  };

  const titleSize = ebook.title.length > 70 ? 21 : ebook.title.length > 40 ? 24 : 28;

  const content: any[] = [
    // Capa
    { text: ebook.title, font: "Heading", bold: true, fontSize: titleSize, lineHeight: 1.15, color: onCover, margin: [0, 110, 0, 14] },
    { canvas: [{ type: "rect", x: 0, y: 0, w: 46, h: 3, color: theme.block }], margin: [0, 0, 0, 14] },
    ...(ebook.subtitle ? [{ text: ebook.subtitle, fontSize: 12, lineHeight: 1.4, color: onCover }] : []),
    ...(ebook.author
      ? [{ text: ebook.author.toUpperCase(), font: "Heading", bold: true, fontSize: 10, characterSpacing: 1.5, color: onCover, absolutePosition: { x: MARGIN_X, y: PAGE.height - 84 } }]
      : []),
    // Sumário
    { text: "Sumário", font: "Heading", bold: true, fontSize: 22, color: headingColor, pageBreak: "before", margin: [0, 10, 0, 16] },
    { toc: { textStyle: { fontSize: 10.5, lineHeight: 1.6 }, numberStyle: { fontSize: 10.5, color: headingColor, bold: true } } },
    // Capítulos, cada um em página nova
    ...ebook.chapters.flatMap((c, i) => [
      { text: String(i + 1).padStart(2, "0"), font: "Heading", bold: true, fontSize: 30, color: theme.block, pageBreak: "before", margin: [0, 6, 0, 2] },
      { text: c.title, font: "Heading", bold: true, fontSize: 19, lineHeight: 1.2, color: headingColor, tocItem: true, margin: [0, 0, 0, 8] },
      { canvas: [{ type: "rect", x: 0, y: 0, w: 46, h: 2.5, color: theme.accent }], margin: [0, 0, 0, 16] },
      ...c.blocks.map(block),
    ]),
  ];

  const doc = {
    pageSize: "A5",
    pageOrientation: "portrait",
    pageMargins: [MARGIN_X, 52, MARGIN_X, 56],
    info: { title: ebook.title, author: ebook.author || undefined },
    defaultStyle: { font: "Body", fontSize: 10.5, lineHeight: 1.4, color: theme.text },
    background: (page: number, size: { width: number; height: number }) => ({
      canvas: [{ type: "rect", x: 0, y: 0, w: size.width, h: size.height, color: page === 1 ? theme.accent : theme.background }],
    }),
    footer: (page: number) =>
      page === 1 ? null : { text: String(page), alignment: "center", fontSize: 8.5, color: theme.text, margin: [0, 22, 0, 0] },
    // Um subtítulo nunca fica sozinho no fim da página.
    pageBreakBefore: (node: any, following: any[]) =>
      node.headlineLevel === 2 && following.length > 0 && following[0].pageNumbers?.[0] !== node.pageNumbers?.[0],
    content,
  };

  const blob: Blob = await new Promise((resolve, reject) => {
    try {
      pdfMake.createPdf(doc, undefined, fonts, vfs).getBlob((b: Blob) => resolve(b));
    } catch (e) {
      reject(e);
    }
  });
  return { blob, filename: pdfFileName(ebook.title) };
}

function contrast45(a: string, b: string): boolean {
  return contrast(a, b) >= 4.5;
}
