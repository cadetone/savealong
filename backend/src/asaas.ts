// Integração Asaas modelada — a chave vive SOMENTE na variável de ambiente do servidor.
// Sem ASAAS_API_KEY, nenhuma cobrança real é criada (modo demonstração).
const base = () => process.env.ASAAS_ENV === 'production'
  ? 'https://api.asaas.com/v3'
  : 'https://sandbox.asaas.com/api/v3';

export const asaasConfigurado = () => Boolean(process.env.ASAAS_API_KEY);

async function asaas(path: string, init: RequestInit = {}) {
  if (!asaasConfigurado()) throw new Error('ASAAS_API_KEY não configurada no servidor');
  const res = await fetch(base() + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', access_token: process.env.ASAAS_API_KEY!, ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error('Asaas ' + res.status + ': ' + (await res.text()));
  return res.json();
}

export async function criarClienteAsaas(nome: string, email: string) {
  return asaas('/customers', { method: 'POST', body: JSON.stringify({ name: nome, email }) });
}

// Assinatura recorrente mensal (Pix/boleto/cartão na fatura do Asaas).
export async function criarAssinaturaRecorrente(customerId: string, valorMensal: number, diaVencimento: number) {
  const hoje = new Date();
  const venc = new Date(hoje.getFullYear(), hoje.getMonth(), Math.min(diaVencimento, 28));
  if (venc < hoje) venc.setMonth(venc.getMonth() + 1);
  return asaas('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      customer: customerId, billingType: 'UNDEFINED', value: valorMensal, cycle: 'MONTHLY',
      nextDueDate: venc.toISOString().slice(0, 10),
      description: 'SaveAlong — depósito mensal da caixinha',
    }),
  });
}
