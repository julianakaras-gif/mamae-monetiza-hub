import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PromptPonte from "@/components/PromptPonte";
import { copyText } from "@/lib/copyText";

const saveBridgePrompt = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/bridgePrompts", async (orig) => ({ ...(await orig<typeof import("@/lib/bridgePrompts")>()), saveBridgePrompt }));

const ponte = { id: "3f2b1c9e-8a47-4d21-9b6e-0c5d7e1f2a34", content: "Monte o planner Semana Leve.", delivery_type: "planner", copied_at: null };
const writeText = vi.fn();

beforeEach(() => {
  saveBridgePrompt.mockReset().mockResolvedValue(undefined);
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  document.execCommand = vi.fn(() => false);
  localStorage.clear();
});

describe("cartão do prompt-ponte", () => {
  it("mostra o título, a instrução e o texto recolhido", () => {
    render(<PromptPonte ponte={ponte} onDirectChange={() => {}} />);
    expect(screen.getByRole("heading", { name: "Seu material está desenhado" })).toBeInTheDocument();
    expect(screen.getByText("Copie o texto abaixo e cole no seu Muse. Ele monta o material com tudo o que você decidiu aqui.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Texto do prompt")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver e editar o texto" })).toHaveAttribute("aria-expanded", "false");
  });

  it("copiar: copia o texto completo, mostra Copiado e registra a cópia", async () => {
    render(<PromptPonte ponte={ponte} />);
    fireEvent.click(screen.getByRole("button", { name: "Copiar meu prompt" }));
    expect(await screen.findByRole("button", { name: "Copiado" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("Monte o planner Semana Leve.");
    await waitFor(() => expect(saveBridgePrompt).toHaveBeenCalledTimes(1));
    const [id, patch] = saveBridgePrompt.mock.calls[0];
    expect(id).toBe(ponte.id);
    expect(patch.content).toBeUndefined();
    expect(Number.isNaN(Date.parse(patch.copied_at))).toBe(false);
  });

  it("editar e copiar: copia o texto com a edição e salva a edição", async () => {
    render(<PromptPonte ponte={ponte} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver e editar o texto" }));
    const campo = screen.getByLabelText("Texto do prompt");
    expect(campo).toHaveClass("text-base");
    fireEvent.change(campo, { target: { value: "Monte o planner Semana Leve, em tons de verde." } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar meu prompt" }));
    await screen.findByRole("button", { name: "Copiado" });
    expect(writeText).toHaveBeenCalledWith("Monte o planner Semana Leve, em tons de verde.");
    await waitFor(() => expect(saveBridgePrompt).toHaveBeenCalled());
    expect(saveBridgePrompt.mock.calls[0][1].content).toBe("Monte o planner Semana Leve, em tons de verde.");
  });

  it("a edição fica salva ao sair do campo, sem precisar copiar", async () => {
    render(<PromptPonte ponte={ponte} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver e editar o texto" }));
    const campo = screen.getByLabelText("Texto do prompt");
    fireEvent.change(campo, { target: { value: "Texto novo." } });
    fireEvent.blur(campo);
    await waitFor(() => expect(saveBridgePrompt).toHaveBeenCalledWith(ponte.id, { content: "Texto novo." }));
    expect(await screen.findByText("Sua edição fica salva.")).toBeInTheDocument();
  });

  it("se a cópia falhar, abre o texto selecionado para copiar à mão", async () => {
    writeText.mockRejectedValue(new Error("NotAllowedError"));
    render(<PromptPonte ponte={ponte} />);
    fireEvent.click(screen.getByRole("button", { name: "Copiar meu prompt" }));
    const campo = (await screen.findByLabelText("Texto do prompt")) as HTMLTextAreaElement;
    expect(screen.getByRole("alert")).toHaveTextContent("O texto está selecionado logo abaixo");
    await waitFor(() => expect(campo).toHaveFocus());
    expect(campo.selectionStart).toBe(0);
    expect(campo.selectionEnd).toBe(ponte.content.length);
    expect(screen.queryByRole("button", { name: "Copiado" })).not.toBeInTheDocument();
    expect(saveBridgePrompt).not.toHaveBeenCalled();
  });

  it("Prefiro receber aqui dentro avisa a tela, e a entrega direta permite rever o prompt", () => {
    const onDirectChange = vi.fn();
    const { rerender } = render(<PromptPonte ponte={{ ...ponte, delivery_type: "ebook" }} onDirectChange={onDirectChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Prefiro receber aqui dentro" }));
    expect(onDirectChange).toHaveBeenCalledWith(true);
    rerender(<PromptPonte ponte={{ ...ponte, delivery_type: "ebook" }} direct onDirectChange={onDirectChange} />);
    expect(screen.getByRole("heading", { name: "A Lira escreve o material aqui na conversa" })).toBeInTheDocument();
    expect(screen.getByText(/Quando o texto estiver escrito, o botão “Baixar meu e-book em PDF” aparece abaixo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copiar meu prompt" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver o prompt para o Muse" }));
    expect(onDirectChange).toHaveBeenLastCalledWith(false);
  });

  it("enquanto uma resposta está chegando, a escolha fica bloqueada", () => {
    render(<PromptPonte ponte={ponte} directDisabled onDirectChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Prefiro receber aqui dentro" })).toBeDisabled();
  });

  it("sem a função da entrega direta (Meus materiais), o botão não aparece", () => {
    render(<PromptPonte ponte={ponte} />);
    expect(screen.queryByRole("button", { name: "Prefiro receber aqui dentro" })).not.toBeInTheDocument();
  });
});

describe("cópia e escolha da entrega", () => {
  it("usa o jeito antigo de copiar quando o navegador não tem a área de transferência nova", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    document.execCommand = vi.fn(() => true);
    expect(await copyText("abc")).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    document.execCommand = vi.fn(() => false);
    expect(await copyText("abc")).toBe(false);
  });
});
