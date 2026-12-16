// Regras da caixinha — fonte única no servidor.
export const MULTA_ATRASO = 0.02;        // 2%
export const JUROS_DIA = 0.001;          // 0,1% ao dia
export const JUROS_EMPRESTIMO = 0.10;    // 10% sobre o valor pego
export const MINIMO_NUMEROS_RIFA = 10;

export function valorComAtraso(valor: number, vencimento: string, pago: boolean): number {
  if (pago) return valor;
  const dias = Math.max(0, Math.floor((Date.now() - new Date(vencimento + 'T12:00:00').getTime()) / 86400000));
  return dias > 0 ? valor * (1 + MULTA_ATRASO) + valor * JUROS_DIA * dias : valor;
}

// Limite: saldo contribuído de quem solicita — nunca o total da caixinha.
export function podeEmprestar(valor: number, saldoContribuido: number): boolean {
  return valor > 0 && valor <= saldoContribuido;
}

export function diferencaRifa(numerosVendidos: number, valorNumero: number): number {
  return Math.max(0, MINIMO_NUMEROS_RIFA - numerosVendidos) * valorNumero;
}
