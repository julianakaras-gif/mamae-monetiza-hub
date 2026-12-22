// Copia um texto para a área de transferência. Devolve false quando o navegador não deixa,
// para a tela oferecer a cópia manual (acontece em alguns iPhones).
function legacyCopy(text: string): boolean {
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  // 16px evita o zoom do iPhone ao focar; fora da tela para não piscar
  el.style.cssText = "position:fixed;top:0;left:-9999px;font-size:16px;opacity:0";
  document.body.appendChild(el);
  try {
    el.focus();
    el.select();
    el.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    el.remove();
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* tenta o jeito antigo */
  }
  return legacyCopy(text);
}
