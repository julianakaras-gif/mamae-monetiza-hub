import { afterEach, describe, expect, it } from "vitest";
import { canReloadNow, isPreviewHostname, setBusy } from "@/lib/appUpdate";

afterEach(() => {
  setBusy("chat", false);
  document.body.innerHTML = "";
});

describe("atualização automática só quando não perde mensagem", () => {
  it("recarrega sozinho quando ela não está digitando nem esperando resposta", () => {
    document.body.innerHTML = "<textarea></textarea>";
    expect(canReloadNow()).toBe(true);
  });

  it("não recarrega enquanto espera a resposta de um robô", () => {
    setBusy("chat", true);
    expect(canReloadNow()).toBe(false);
    setBusy("chat", false);
    expect(canReloadNow()).toBe(true);
  });

  it("não recarrega com mensagem digitada e ainda não enviada", () => {
    document.body.innerHTML = "<textarea></textarea>";
    document.querySelector("textarea")!.value = "minha ideia de e-book";
    expect(canReloadNow()).toBe(false);
  });

  it("não recarrega com um campo preenchido em foco", () => {
    document.body.innerHTML = '<input type="text" />';
    const input = document.querySelector("input")!;
    input.value = "Juliana";
    input.focus();
    expect(canReloadNow()).toBe(false);
  });
});

describe("cópia offline só no site publicado", () => {
  it("vale para o endereço publicado", () => {
    expect(isPreviewHostname("sejadesperta.lovable.app")).toBe(false);
  });

  it("não vale para as prévias", () => {
    expect(isPreviewHostname("id-preview--9437f71c-1623-400e-8ad3-22a29e88d760.lovable.app")).toBe(true);
    expect(isPreviewHostname("preview-2--sejadesperta.lovable.app")).toBe(true);
    expect(isPreviewHostname("abc.lovableproject.com")).toBe(true);
  });
});
