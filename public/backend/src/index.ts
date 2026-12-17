import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from './db.js';
import { diferencaRifa, podeEmprestar, reparticaoFechamento, valorComAtraso, JUROS_EMPRESTIMO, NUMEROS_RIFA_POR_INTEGRANTE } from './rules.js';
import { asaasConfigurado } from './asaas.js';

interface AuthUser { id: number; papel: 'admin' | 'integrante'; }
declare global { namespace Express { interface Request { user?: AuthUser; } } }

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true }));
app.use(express.json());

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET não configurado');
  return process.env.JWT_SECRET;
};

function auth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ erro: 'Não autenticado' });
  try { req.user = jwt.verify(token, secret()) as AuthUser; next(); }
  catch { return res.status(401).json({ erro: 'Sessão inválida' }); }
}
const adminOnly = (req: Request, res: Response, next: NextFunction) =>
  req.user?.papel === 'admin' ? next() : res.status(403).json({ erro: 'Somente o líder/admin' });

app.get('/health', (_req, res) => res.json({ ok: true, asaas: asaasConfigurado() ? 'configurado' : 'demonstração' }));

// Cadastro: o primeiro usuário vira admin; depois, só admin cadastra integrantes.
app.post('/auth/register', async (req, res) => {
  const { nome, email, senha } = req.body ?? {};
  if (!nome || !email || !senha || String(senha).length < 6) return res.status(400).json({ erro: 'Nome, e-mail e senha (6+ caracteres) obrigatórios' });
  const total = await query('SELECT COUNT(*)::int AS n FROM integrantes');
  const papel = total.rows[0].n === 0 ? 'admin' : 'integrante';
  if (papel === 'integrante') {
    const token = req.headers.authorization?.replace('Bearer ', '');
    let ok = false;
    try { ok = (jwt.verify(token ?? '', secret()) as AuthUser).papel === 'admin'; } catch { ok = false; }
    if (!ok) return res.status(403).json({ erro: 'Somente o líder cadastra integrantes' });
  }
  const hash = await bcrypt.hash(String(senha), 10);
  const r = await query(
    'INSERT INTO integrantes (nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4) RETURNING id, nome, email, papel',
    [nome, String(email).toLowerCase(), hash, papel]);
  res.status(201).json(r.rows[0]);
});

app.post('/auth/login', async (req, res) => {
  const { email, senha } = req.body ?? {};
  const r = await query('SELECT * FROM integrantes WHERE email = $1', [String(email ?? '').toLowerCase()]);
  const user = r.rows[0];
  if (!user || !(await bcrypt.compare(String(senha ?? ''), user.senha_hash)))
    return res.status(401).json({ erro: 'E-mail ou senha inválidos' });
  const token = jwt.sign({ id: user.id, papel: user.papel }, secret(), { expiresIn: '30d' });
  res.json({ token, usuario: { id: user.id, nome: user.nome, email: user.email, papel: user.papel } });
});

// Dashboard: integrante vê os próprios dados + saldo total; admin vê todos.
app.get('/dashboard', auth, async (req, res) => {
  const me = (await query('SELECT id, nome, papel, saldo_contribuido FROM integrantes WHERE id = $1', [req.user!.id])).rows[0];
  const total = (await query('SELECT COALESCE(SUM(saldo_contribuido),0) AS total FROM integrantes')).rows[0].total;
  const config = (await query('SELECT * FROM configuracoes WHERE id = 1')).rows[0];
  const cobrancas = (await query('SELECT * FROM cobrancas WHERE integrante_id = $1 ORDER BY vencimento', [req.user!.id])).rows
    .map((c: any) => ({ ...c, valor_atual: valorComAtraso(Number(c.valor), c.vencimento.toISOString().slice(0, 10), c.pago) }));
  res.json({ eu: me, saldo_total_caixinha: Number(total), configuracoes: config, minhas_cobrancas: cobrancas });
});

app.get('/admin/integrantes', auth, adminOnly, async (_req, res) => {
  const rows = (await query(`
    SELECT i.id, i.nome, i.email, i.papel, i.saldo_contribuido,
      COALESCE(SUM(c.valor) FILTER (WHERE NOT c.pago AND c.vencimento < CURRENT_DATE), 0) AS vencido
    FROM integrantes i LEFT JOIN cobrancas c ON c.integrante_id = i.id
    GROUP BY i.id ORDER BY vencido DESC, i.nome`)).rows;
  res.json(rows.map((r: any) => ({ ...r, inadimplente: Number(r.vencido) > 0 })));
});

app.put('/admin/configuracoes', auth, adminOnly, async (req, res) => {
  const { valor_mensal, dia_vencimento } = req.body ?? {};
  const r = await query(
    'UPDATE configuracoes SET valor_mensal = COALESCE($1, valor_mensal), dia_vencimento = COALESCE($2, dia_vencimento) WHERE id = 1 RETURNING *',
    [valor_mensal ?? null, dia_vencimento ?? null]);
  res.json(r.rows[0]);
});

app.post('/emprestimos', auth, async (req, res) => {
  const valor = Number(req.body?.valor);
  const me = (await query('SELECT saldo_contribuido FROM integrantes WHERE id = $1', [req.user!.id])).rows[0];
  // Limite = saldo contribuído de quem pede, nunca o total da caixinha.
  if (!podeEmprestar(valor, Number(me.saldo_contribuido)))
    return res.status(400).json({ erro: 'Limite é o seu saldo contribuído de R$ ' + Number(me.saldo_contribuido).toFixed(2) });
  const r = await query(
    'INSERT INTO emprestimos (integrante_id, valor, juros_percentual, motivo) VALUES ($1,$2,$3,$4) RETURNING *',
    [req.user!.id, valor, JUROS_EMPRESTIMO * 100, req.body?.motivo ?? 'Urgência']);
  res.status(201).json(r.rows[0]);
});

app.patch('/admin/emprestimos/:id', auth, adminOnly, async (req, res) => {
  const status = req.body?.status;
  if (!['aprovado', 'recusado', 'quitado'].includes(status)) return res.status(400).json({ erro: 'Status inválido' });
  const r = await query('UPDATE emprestimos SET status = $1 WHERE id = $2 RETURNING *', [status, req.params.id]);
  res.json(r.rows[0]);
});

app.get('/rifas', auth, async (req, res) => {
  const rifas = (await query('SELECT * FROM rifas ORDER BY data_sorteio')).rows;
  const vendas = (await query('SELECT * FROM rifa_vendas')).rows;
  res.json(rifas.map((r: any) => {
    const minhas = vendas.find((v: any) => v.rifa_id === r.id && v.integrante_id === req.user!.id)?.numeros ?? 0;
    return { ...r, numeros_por_integrante: NUMEROS_RIFA_POR_INTEGRANTE, meus_numeros: minhas,
      diferenca_a_depositar: diferencaRifa(minhas, Number(r.valor_numero)),
      vendas: req.user!.papel === 'admin' ? vendas.filter((v: any) => v.rifa_id === r.id) : undefined };
  }));
});

// Fechamento: evolução repartida igualmente; empréstimo não pago + juros
// é abatido da parte de quem pegou. Integrante vê só a própria parte.
app.get('/fechamento', auth, async (req, res) => {
  const rifas = (await query(`
    SELECT r.custo_produto, r.valor_numero, COALESCE(SUM(v.numeros), 0) AS vendidos
    FROM rifas r LEFT JOIN rifa_vendas v ON v.rifa_id = r.id
    GROUP BY r.id`)).rows;
  const lucroRifas = rifas.reduce(
    (soma: number, r: any) => soma + Number(r.vendidos) * Number(r.valor_numero) - Number(r.custo_produto), 0);
  const juros = (await query(
    "SELECT COALESCE(SUM(valor), 0) AS total FROM emprestimos WHERE status IN ('aprovado', 'quitado')")).rows[0].total;
  const evolucao = lucroRifas + Number(juros) * JUROS_EMPRESTIMO;

  const integrantes = (await query(`
    SELECT i.id, i.nome, i.saldo_contribuido,
      COALESCE(SUM(e.valor) FILTER (WHERE e.status = 'aprovado'), 0) AS emprestimos_em_aberto
    FROM integrantes i LEFT JOIN emprestimos e ON e.integrante_id = i.id
    GROUP BY i.id ORDER BY i.nome`)).rows;
  const partes = reparticaoFechamento(evolucao, integrantes.map((i: any) => ({
    id: i.id,
    contribuido: Number(i.saldo_contribuido),
    emprestimosEmAberto: Number(i.emprestimos_em_aberto),
  }))).map((parte, indice) => ({ ...parte, nome: integrantes[indice].nome }));

  res.json({
    evolucao,
    parte_igualitaria: integrantes.length ? evolucao / integrantes.length : 0,
    partes: req.user!.papel === 'admin' ? partes : partes.filter((parte) => parte.id === req.user!.id),
  });
});

// Webhook Asaas: confirma pagamento e credita o saldo contribuído.
app.post('/webhooks/asaas', async (req, res) => {
  if (process.env.ASAAS_WEBHOOK_TOKEN && req.headers['asaas-access-token'] !== process.env.ASAAS_WEBHOOK_TOKEN)
    return res.status(401).json({ erro: 'Token inválido' });
  const { event, payment } = req.body ?? {};
  if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(event) && payment?.id) {
    const c = (await query('SELECT * FROM cobrancas WHERE asaas_payment_id = $1 AND NOT pago', [payment.id])).rows[0];
    if (c) {
      await query('UPDATE cobrancas SET pago = TRUE, pago_em = now() WHERE id = $1', [c.id]);
      await query('UPDATE integrantes SET saldo_contribuido = saldo_contribuido + $1 WHERE id = $2', [c.valor, c.integrante_id]);
      await query('INSERT INTO transacoes (integrante_id, tipo, valor, descricao) VALUES ($1,$2,$3,$4)',
        [c.integrante_id, 'deposito', c.valor, 'Pagamento confirmado via Asaas']);
    }
  }
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 3333);
app.listen(port, () => console.log('SaveAlong API na porta ' + port));
