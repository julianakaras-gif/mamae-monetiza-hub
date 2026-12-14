import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BrowserRouter, Route, Routes, Link } from "react-router-dom";
import { hasAppHistory, useGoBack } from "@/lib/goBack";

function Back() {
  const goBack = useGoBack("/home");
  return <button onClick={goBack}>voltar</button>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/home" element={<p>tela inicio</p>} />
        <Route path="/trilha" element={<><p>tela trilha</p><Link to="/chat/sofia">abrir</Link></>} />
        <Route path="/chat/:id" element={<Back />} />
      </Routes>
    </BrowserRouter>
  );
}

describe("seta de voltar", () => {
  it("só considera página anterior quando a aluna já navegou dentro do app", () => {
    expect(hasAppHistory(null)).toBe(false);
    expect(hasAppHistory({})).toBe(false);
    expect(hasAppHistory({ idx: 0 })).toBe(false);
    expect(hasAppHistory({ idx: 1 })).toBe(true);
  });

  it("chat aberto direto pela URL, sem página anterior: vai para o Início", async () => {
    window.history.replaceState(null, "", "/chat/sofia");
    render(<App />);
    fireEvent.click(screen.getByText("voltar"));
    expect(await screen.findByText("tela inicio")).toBeTruthy();
  });

  it("com página anterior dentro do app: volta para ela", async () => {
    window.history.replaceState(null, "", "/trilha");
    render(<App />);
    fireEvent.click(screen.getByText("abrir"));
    fireEvent.click(await screen.findByText("voltar"));
    expect(await screen.findByText("tela trilha")).toBeTruthy();
  });
});
