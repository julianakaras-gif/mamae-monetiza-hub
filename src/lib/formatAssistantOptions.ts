// Only presentation is transformed; persisted message content stays untouched.
// `todas`: quebra também as opções e) a h) (perguntas com mais de quatro alternativas).
export function formatAssistantOptions(content: string, todas = false): string {
  const proxima = todas ? /\s+([b-h]\)) +/g : /\s+([bcd]\)) +/g;
  return content
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      return part
        .split(/(\n\s*\n)/)
        .map((paragraph) => {
          const start = paragraph.search(/(?:^|\s)a\)\s/);
          if (start < 0) return paragraph;
          return paragraph.slice(0, start) + paragraph.slice(start).replace(proxima, "  \n$1 ");
        })
        .join("");
    })
    .join("");
}
