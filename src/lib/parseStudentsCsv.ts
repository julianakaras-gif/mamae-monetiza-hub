export type StudentCsvRow = {
  line: number;
  nome: string;
  email: string;
  tipo: string;
  acesso_ate: string;
  erro: string | null;
};

const COLUMNS = ["nome", "email", "tipo", "acesso_ate"] as const;

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function normalizeDate(value: string): string | null {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else {
    m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (!m) return null;
    [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Lê o CSV colado (cabeçalho nome,email,tipo,acesso_ate) e marca cada linha como válida ou inválida.
export function parseStudentsCsv(text: string): { rows: StudentCsvRow[]; headerError: string | null } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.trim());
  if (lines.length === 0) return { rows: [], headerError: "Cole o CSV com o cabeçalho nome,email,tipo,acesso_ate." };

  const headerLine = lines[0].l;
  const sep = headerLine.includes(";") ? ";" : headerLine.includes("\t") ? "\t" : ",";
  const header = splitLine(headerLine, sep).map((h) => h.toLowerCase());
  const idx = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<(typeof COLUMNS)[number], number>;
  const missing = COLUMNS.filter((c) => idx[c] < 0);
  if (missing.length) {
    return { rows: [], headerError: `Cabeçalho inválido. Faltou: ${missing.join(", ")}. Use nome,email,tipo,acesso_ate.` };
  }

  const seen = new Set<string>();
  const rows = lines.slice(1).map(({ l, n }) => {
    const cells = splitLine(l, sep);
    const nome = cells[idx.nome] ?? "";
    const email = (cells[idx.email] ?? "").replace(/\s+/g, "").toLowerCase();
    const tipo = (cells[idx.tipo] ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const rawDate = cells[idx.acesso_ate] ?? "";
    const date = normalizeDate(rawDate);

    let erro: string | null = null;
    if (!nome) erro = "nome vazio";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erro = "e-mail inválido";
    else if (tipo !== "vitalicia" && tipo !== "anual") erro = "tipo deve ser vitalicia ou anual";
    else if (!date) erro = "data inválida (use AAAA-MM-DD)";
    else if (seen.has(email)) erro = "e-mail repetido na lista";
    if (!erro) seen.add(email);

    return { line: n, nome, email, tipo, acesso_ate: date ?? rawDate, erro };
  });
  return { rows, headerError: null };
}
