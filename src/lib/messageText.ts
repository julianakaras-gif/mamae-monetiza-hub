// Limpeza do texto das respostas dos robôs, só para exibir e copiar. O conteúdo salvo não muda.

// Tira os marcadores internos [[...]], inclusive um marcador ainda incompleto no fim (durante a transmissão).
export function stripInternalMarkers(text: string): string {
  return text
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/\[\[[^\]]*\]?$/, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s+$/, "");
}

// Texto limpo para copiar: sem marcadores internos e sem marcações de formatação.
export function toPlainText(content: string): string {
  const lines = stripInternalMarkers(content).split("\n");
  const out: string[] = [];
  for (let line of lines) {
    if (/^\s*```/.test(line)) continue;
    if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) continue; // linha separadora de tabela
    if (/^\s*\|.*\|\s*$/.test(line)) {
      line = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()).join("\t");
    }
    line = line
      .replace(/^\s{0,3}#{1,6}\s+/, "")
      .replace(/^\s{0,3}>\s?/, "")
      .replace(/^(\s*)[*+]\s+/, "$1- ")
      .replace(/^\s*([-*_])(\s*\1){2,}\s*$/, "")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(^|[\s(])\*(?=\S)(.+?)(?<=\S)\*(?=[\s).,;:!?]|$)/g, "$1$2")
      .replace(/(^|[\s(])_(?=\S)(.+?)(?<=\S)_(?=[\s).,;:!?]|$)/g, "$1$2")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\s+$/, "");
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
