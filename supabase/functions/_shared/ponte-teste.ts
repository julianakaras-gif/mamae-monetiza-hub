// Contas de teste do prompt-ponte. SÓ o servidor importa este arquivo: a tela nunca recebe a lista,
// só o resultado (get-trilhas devolve as especialistas liberadas para a conta logada).
// Estar aqui não muda papel, plano nem acesso da conta: ela continua aluna comum.
export const PONTE_CONTAS_TESTE: readonly string[] = ["juskaras@hotmail.com"];

/** Confere o e-mail da conta logada (vindo do token verificado, nunca do corpo do pedido nem do perfil editável). */
export function contaDeTestePonte(emailDaConta: unknown): boolean {
  if (typeof emailDaConta !== "string") return false;
  const e = emailDaConta.trim().toLowerCase();
  return e.length > 0 && PONTE_CONTAS_TESTE.includes(e);
}
