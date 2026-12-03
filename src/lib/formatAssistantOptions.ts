// Only presentation is transformed; persisted message content stays untouched.
export function formatAssistantOptions(content: string): string {
  return content
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      return part
        .split(/(\n\s*\n)/)
        .map((paragraph) => {
          const start = paragraph.search(/(?:^|\s)a\)\s/);
          if (start < 0) return paragraph;
          return (
            paragraph.slice(0, start) + paragraph.slice(start).replace(/[ \t]*\n?[ \t]*(?<=\s)([bcd]\)) +/g, "  \n$1 ")
          );
        })
        .join("");
    })
    .join("");
}
