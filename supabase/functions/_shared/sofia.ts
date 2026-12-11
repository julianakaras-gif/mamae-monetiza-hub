// Regras puras (sem imports do Deno) dos marcadores internos da Sofia.

export type SofiaAnswer = "a" | "b" | "c";

// Lê as respostas registradas nos marcadores [[Q1:a]] ... [[Q6:c]].
export function parseSofiaAnswers(text: string): Record<number, SofiaAnswer> {
  const out: Record<number, SofiaAnswer> = {};
  const re = /\[\[\s*Q([1-6])\s*:\s*([abc])\s*\]\]/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out[Number(m[1])] = m[2].toLowerCase() as SofiaAnswer;
  return out;
}

export function sofiaAnswersComplete(r: Record<number, SofiaAnswer>): boolean {
  return [1, 2, 3, 4, 5, 6].every((q) => !!r[q]);
}

// Só os marcadores de resposta de um texto, para guardar no histórico sem o resto.
export function sofiaAnswerTags(text: string): string {
  return (text.match(/\[\[\s*Q[1-6]\s*:\s*[abc]\s*\]\]/gi) || []).join("\n");
}

// Tira os marcadores [[...]] do texto transmitido à tela, mesmo quando "[[" ou "]]"
// chegam partidos entre dois trechos. A resposta bruta, com marcadores, segue para o banco.
export class TagStreamFilter {
  private pending = "";
  private inTag = false;

  push(chunk: string): string {
    let text = this.pending + chunk;
    this.pending = "";
    let output = "";
    while (text.length > 0) {
      if (this.inTag) {
        const closeIdx = text.indexOf("]]");
        if (closeIdx !== -1) {
          text = text.slice(closeIdx + 2);
          this.inTag = false;
        } else {
          // guarda só o último "]" possível; o resto do marcador é descartado
          this.pending = text.endsWith("]") ? "]" : "";
          return output;
        }
      } else {
        const openIdx = text.indexOf("[[");
        if (openIdx !== -1) {
          output += text.slice(0, openIdx);
          text = text.slice(openIdx + 2);
          this.inTag = true;
        } else if (text.endsWith("[")) {
          // pode ser o começo de "[[": segura até chegar o próximo trecho
          output += text.slice(0, -1);
          this.pending = "[";
          return output;
        } else {
          output += text;
          return output;
        }
      }
    }
    return output;
  }

  flush(): string {
    const text = this.inTag ? "" : this.pending;
    this.pending = "";
    this.inTag = false;
    return text;
  }
}
