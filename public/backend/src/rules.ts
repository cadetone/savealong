// Regras da caixinha — fonte única no servidor.
export const MULTA_ATRASO = 0.02;        // 2%
export const JUROS_DIA = 0.001;          // 0,1% ao dia
export const JUROS_EMPRESTIMO = 0.10;    // 10% sobre o valor pego
// Em cada rifa trimestral são sempre só 10 números por integrante.
export const NUMEROS_RIFA_POR_INTEGRANTE = 10;

export function valorComAtraso(valor: number, vencimento: string, pago: boolean): number {
  if (pago) return valor;
  const dias = Math.max(0, Math.floor((Date.now() - new Date(vencimento + 'T12:00:00').getTime()) / 86400000));
  return dias > 0 ? valor * (1 + MULTA_ATRASO) + valor * JUROS_DIA * dias : valor;
}

// Limite: saldo contribuído de quem solicita — nunca o total da caixinha.
export function podeEmprestar(valor: number, saldoContribuido: number): boolean {
  return valor > 0 && valor <= saldoContribuido;
}

export function numerosRifaValidos(numerosVendidos: number): boolean {
  return Number.isInteger(numerosVendidos)
    && numerosVendidos >= 0
    && numerosVendidos <= NUMEROS_RIFA_POR_INTEGRANTE;
}

// Quem não vender os 10 números deposita a diferença (ou empresta da caixinha).
export function diferencaRifa(numerosVendidos: number, valorNumero: number): number {
  const vendidos = Math.min(NUMEROS_RIFA_POR_INTEGRANTE, Math.max(0, numerosVendidos));
  return (NUMEROS_RIFA_POR_INTEGRANTE - vendidos) * valorNumero;
}

export interface IntegranteFechamento {
  id: number;
  contribuido: number;
  // Empréstimos aprovados e ainda não pagos (principal), sem os juros.
  emprestimosEmAberto: number;
}

export interface ParteFechamento {
  id: number;
  contribuido: number;
  evolucaoIgualitaria: number;
  abatimentoEmprestimoNaoPago: number; // principal em aberto + 10% de juros
  valorAReceber: number;
  saldoDevedorRestante: number;
}

// Fechamento: a evolução da caixinha (rifas + juros) é repartida igualmente
// entre todos. Quem pegou empréstimo e não pagou tem o valor em aberto + juros
// abatido da sua parte; se o abatimento passar da parte, o restante continua devido.
export function reparticaoFechamento(
  evolucao: number,
  integrantes: IntegranteFechamento[],
): ParteFechamento[] {
  const parteIgual = integrantes.length ? evolucao / integrantes.length : 0;
  return integrantes.map((integrante) => {
    const abatimento = integrante.emprestimosEmAberto * (1 + JUROS_EMPRESTIMO);
    const bruto = integrante.contribuido + parteIgual;
    return {
      id: integrante.id,
      contribuido: integrante.contribuido,
      evolucaoIgualitaria: parteIgual,
      abatimentoEmprestimoNaoPago: abatimento,
      valorAReceber: Math.max(0, bruto - abatimento),
      saldoDevedorRestante: Math.max(0, abatimento - bruto),
    };
  });
}
