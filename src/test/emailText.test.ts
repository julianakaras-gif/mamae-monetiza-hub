import { describe, expect, it } from "vitest";
import { formatDateBr, parseBlocks, pendingRecipients, personalize } from "../../supabase/functions/_shared/email-text";

describe("announcement text rules", () => {
  it("replaces {nome} with the first name", () => {
    expect(personalize("Oi, {nome}!", "Ana Maria Silva")).toBe("Oi, Ana!");
  });

  it("falls back to Oi! when there is no name", () => {
    expect(personalize("Oi, {nome}!", null)).toBe("Oi!");
    expect(personalize("Oi, {nome}!", "   ")).toBe("Oi!");
  });

  it("turns lines into paragraphs and dash lines into one list", () => {
    expect(parseBlocks("O que vai acontecer:\n\n- Sexta\n\n- Segunda\n\nUm beijo,")).toEqual([
      { type: "p", text: "O que vai acontecer:" },
      { type: "ul", items: ["Sexta", "Segunda"] },
      { type: "p", text: "Um beijo," },
    ]);
  });

  it("shows the access end date in Brasília time", () => {
    expect(formatDateBr("2027-01-14T02:59:59.000Z")).toBe("13/01/2027");
    expect(formatDateBr(null)).toBeNull();
  });
});

describe("announcement recipients", () => {
  const audience = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const run = "2026-12-10T12:00:00.000Z";

  it("never sends the same announcement twice to the same student", () => {
    const sends = [
      { user_id: "a", status: "sent", attempted_at: "2026-12-10T11:00:00.000Z" },
      { user_id: "b", status: "suppressed", attempted_at: "2026-12-10T11:00:00.000Z" },
    ];
    expect(pendingRecipients(audience, sends, run).map((p) => p.id)).toEqual(["c", "d"]);
  });

  it("retries earlier errors when continuing, but not errors from the current run", () => {
    const sends = [
      { user_id: "a", status: "error", attempted_at: "2026-12-10T11:00:00.000Z" },
      { user_id: "b", status: "error", attempted_at: "2026-12-10T12:00:05.000Z" },
      { user_id: "c", status: "sending", attempted_at: "2026-12-10T11:00:00.000Z" },
      { user_id: "d", status: "sent", attempted_at: "2026-12-10T11:00:00.000Z" },
    ];
    expect(pendingRecipients(audience, sends, run).map((p) => p.id)).toEqual(["a", "c"]);
  });
});
