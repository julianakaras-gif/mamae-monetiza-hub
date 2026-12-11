// Senha temporária forte, gerada só no servidor com o gerador criptográfico da plataforma.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export const TEMP_PASSWORD_LENGTH = 20;

export function strongPassword(length: number = TEMP_PASSWORD_LENGTH): string {
  const size = Math.max(16, Math.floor(length));
  // Descarta bytes fora do múltiplo do alfabeto, para todas as letras terem a mesma chance.
  const limit = 256 - (256 % ALPHABET.length);
  let out = "";
  while (out.length < size) {
    const bytes = new Uint8Array(size * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit && out.length < size) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}
