import { useEffect, useMemo, useState, type ReactNode } from 'react';

type Role = 'admin' | 'member';
type View = 'inicio' | 'debitos' | 'rifas' | 'emprestimos' | 'fechamento' | 'admin';

interface Member { id: string; name: string; email: string; contributed: number; }
interface Charge { id: string; memberId: string; label: string; amount: number; due: string; paid: boolean; }
interface Raffle { id: string; title: string; product: string; productCost: number; numberPrice: number; drawDate: string; sales: Record<string, number>; }
interface Loan { id: string; memberId: string; amount: number; status: 'pendente' | 'aprovado' | 'recusado' | 'quitado'; reason: string; }
interface State {
  monthly: number; dueDay: number; cycleMonth: number;
  members: Member[]; charges: Charge[]; raffles: Raffle[]; loans: Loan[];
}

const KEY = 'savealong-v2';
const API_URL = (import.meta as any).env?.VITE_API_URL as string | undefined;
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const today = () => new Date();
const isoDaysAgo = (d: number) => { const x = today(); x.setDate(x.getDate() - d); return x.toISOString().slice(0, 10); };
const isoDaysAhead = (d: number) => isoDaysAgo(-d);
const daysLate = (due: string) => Math.max(0, Math.floor((today().getTime() - new Date(due + 'T12:00:00').getTime()) / 86400000));
const withLate = (c: Charge) => { const d = daysLate(c.due); return d > 0 && !c.paid ? c.amount * 1.02 + c.amount * 0.001 * d : c.amount; };

const NAMES = ['Carlos (líder)', 'Ana Paula', 'Bruno', 'Camila', 'Diego', 'Fernanda', 'Gustavo', 'Juliana', 'Marcos', 'Patrícia'];

function seed(): State {
  const members: Member[] = NAMES.map((name, i) => ({
    id: 'm' + (i + 1), name, email: 'amigo' + (i + 1) + '@savealong.demo',
    contributed: i === 8 ? 400 : 600,
  }));
  const charges: Charge[] = members.map((m, i) => ({
    id: 'c' + (i + 1), memberId: m.id, label: 'Depósito mensal — mês 3/12', amount: 200,
    due: i === 8 ? isoDaysAgo(12) : isoDaysAhead(6), paid: i !== 8 && i % 3 !== 2,
  }));
  // quem já pagou o mês 3 tem o próximo vencimento em aberto
  charges.forEach((c) => { if (c.paid) { c.paid = false; c.label = 'Depósito mensal — mês 4/12'; c.due = isoDaysAhead(20); } });
  return {
    monthly: 200, dueDay: 10, cycleMonth: 3, members, charges,
    raffles: [{
      id: 'r1', title: 'Rifa do trimestre 1', product: 'Smart TV 50"', productCost: 1800, numberPrice: 25,
      drawDate: isoDaysAhead(18),
      sales: { m1: 10, m2: 10, m3: 10, m4: 10, m5: 8, m6: 10, m7: 10, m8: 10, m9: 4, m10: 10 },
    }],
    loans: [{ id: 'l1', memberId: 'm5', amount: 300, status: 'aprovado', reason: 'Urgência — conserto do carro' }],
  };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      // Regra atual: cada integrante tem exatamente 10 números por rifa.
      parsed.raffles = parsed.raffles.map((r) => ({
        ...r,
        sales: Object.fromEntries(Object.entries(r.sales).map(([id, n]) => [id, Math.min(10, Math.max(0, n))])),
      }));
      return parsed;
    }
  } catch { /* demo */ }
  return seed();
}

export default function App() {
  const [state, setState] = useState<State>(load);
  const [session, setSession] = useState<{ role: Role; memberId: string } | null>(null);
  const [view, setView] = useState<View>('inicio');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('savealong-theme') as any) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [loginError, setLoginError] = useState('');
  const [filter, setFilter] = useState<'todos' | 'em-dia' | 'inadimplente'>('todos');
  const [loanAmount, setLoanAmount] = useState(''); const [loanReason, setLoanReason] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('savealong-theme', theme); }, [theme]);

  const me = session ? state.members.find((m) => m.id === session.memberId) : undefined;
  const totalContributed = state.members.reduce((s, m) => s + m.contributed, 0);
  const raffleProfit = state.raffles.reduce((s, r) => s + Object.values(r.sales).reduce((a, b) => a + b, 0) * r.numberPrice - r.productCost, 0);
  const loanInterest = state.loans.filter((l) => l.status === 'aprovado' || l.status === 'quitado').reduce((s, l) => s + l.amount * 0.1, 0);
  const profit = raffleProfit + loanInterest;
  const totalBox = totalContributed + profit;
  const myCharges = me ? state.charges.filter((c) => c.memberId === me.id) : [];
  const myDebt = myCharges.filter((c) => !c.paid).reduce((s, c) => s + withLate(c), 0);
  const memberDebt = (id: string) => state.charges.filter((c) => c.memberId === id && !c.paid).reduce((s, c) => s + withLate(c), 0);
  const memberLate = (id: string) => state.charges.some((c) => c.memberId === id && !c.paid && daysLate(c.due) > 0);
  const lateCount = state.members.filter((m) => memberLate(m.id)).length;
  const myLoanLimit = me ? me.contributed : 0;
  const evolutionShare = state.members.length ? profit / state.members.length : 0;
  const openLoanDebt = (memberId: string) => state.loans
    .filter((l) => l.memberId === memberId && l.status === 'aprovado')
    .reduce((sum, l) => sum + l.amount * 1.1, 0);

  const loginDemo = (role: Role) => { setSession({ role, memberId: role === 'admin' ? 'm1' : 'm2' }); setView('inicio'); setLoginError(''); };
  const loginForm = () => {
    if (email.trim().toLowerCase() === 'admin@savealong.demo' && password === 'admin123') loginDemo('admin');
    else if (email.trim().toLowerCase() === 'amigo@savealong.demo' && password === 'amigo123') loginDemo('member');
    else setLoginError('Use as contas demo abaixo ou confira e-mail e senha.');
  };

  const payCharge = (id: string) => setState((s) => ({
    ...s,
    charges: s.charges.map((c) => c.id === id ? { ...c, paid: true } : c),
    members: s.members.map((m) => {
      const c = s.charges.find((x) => x.id === id);
      return c && m.id === c.memberId ? { ...m, contributed: m.contributed + c.amount } : m;
    }),
  }));

  const requestLoan = () => {
    const amount = Number(loanAmount.replace(',', '.'));
    if (!me || !amount || amount <= 0) return;
    if (amount > myLoanLimit) { setNotice('Limite excedido: o empréstimo é até o seu saldo contribuído de ' + money(myLoanLimit) + ', não sobre o total da caixinha.'); return; }
    setState((s) => ({ ...s, loans: [{ id: 'l' + Date.now(), memberId: me.id, amount, status: 'pendente', reason: loanReason || 'Urgência' }, ...s.loans] }));
    setLoanAmount(''); setLoanReason(''); setNotice('Pedido de empréstimo enviado para aprovação do líder.');
  };

  const chargeMessage = (m: Member) => {
    const debt = memberDebt(m.id);
    return 'Olá ' + m.name + ', tudo bem? Passando para lembrar do depósito da nossa caixinha SaveAlong. '
      + 'Consta em aberto ' + money(debt) + ' (já com multa de 2% + 0,1% ao dia). '
      + 'Consegue regularizar hoje? Qualquer dúvida me chama. Obrigado!';
  };

  if (!session) {
    return (
      <div className="login-wrap">
        <button className="theme-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙 Escuro' : '☀️ Claro'}</button>
        <img className="banner" src="/banner-savealong.png" alt="SaveAlong — Juntos no aporte, fortes no rendimento" />
        <p className="login-desc">Depósitos mensais de 10 amigos por 12 meses, rifas trimestrais, empréstimos de urgência e repartição igualitária da evolução no fechamento.</p>
        <PillarGrid className="login-pillars" />
        <div className="card login-card">
          <h1>Entrar</h1>
          <p className="demo-badge">Demonstração — sem dinheiro real{API_URL ? ' · API configurada' : ' · dados neste aparelho'}</p>
          <label>E-mail<input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@savealong.demo" /></label>
          <label>Senha<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="admin123" /></label>
          {loginError && <p className="error">{loginError}</p>}
          <button className="primary big" onClick={loginForm}>Entrar</button>
          <div className="demo-row">
            <button className="gold big" onClick={() => loginDemo('admin')}>Entrar como líder (demo)</button>
            <button className="outline big" onClick={() => loginDemo('member')}>Entrar como amigo (demo)</button>
          </div>
          <p className="muted small">Contas demo: admin@savealong.demo / admin123 · amigo@savealong.demo / amigo123</p>
          <p className="by-arthificial">SaveAlong · Um projeto by Arthificial</p>
        </div>
      </div>
    );
  }

  const tabs: { id: View; label: string; short: string; badge?: number }[] = [
    { id: 'inicio', label: 'Início', short: 'Início' }, { id: 'debitos', label: 'Débitos', short: 'Débitos' }, { id: 'rifas', label: 'Rifas', short: 'Rifas' },
    { id: 'emprestimos', label: 'Empréstimos', short: 'Emprést.' }, { id: 'fechamento', label: 'Fechamento', short: 'Fecha.' },
    ...(session.role === 'admin' ? [{ id: 'admin' as View, label: 'Admin', short: 'Admin', badge: lateCount || undefined }] : []),
  ];

  return (
    <div className="app">
      <header>
        <img src="/logo-savealong.png" alt="" className="logo" />
        <div className="brand"><strong>Save<span>Along</span></strong><small>Juntos no aporte, fortes no rendimento.</small><small className="by-arthificial">SaveAlong · Um projeto by Arthificial</small></div>
        <span className="demo-badge">Demo</span>
        <button className="theme-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙' : '☀️'}</button>
        <button className="outline" onClick={() => setSession(null)}>Sair</button>
      </header>

      <main>
        {notice && <div className="notice" onClick={() => setNotice('')}>{notice}</div>}

        {view === 'inicio' && (
          <>
            <div className="page-head">
              <h1>Olá, {me?.name.replace(' (líder)', '')}</h1>
              <p className="muted">{session.role === 'admin' ? 'Você é o líder/admin da caixinha.' : 'Acompanhe seu saldo, débitos e a evolução da caixinha.'}</p>
            </div>
            <section className="hero card">
              <p className="hero-label">Saldo total da caixinha <span className="hero-pill">mês {state.cycleMonth}/12</span></p>
              <h2>{money(totalBox)}</h2>
              <div className="progress"><div style={{ width: (state.cycleMonth / 12 * 100) + '%' }} /></div>
              <p className="muted">Contribuído {money(totalContributed)} · Evolução acumulada {money(profit)} (rifas + juros de empréstimos)</p>
            </section>
            <section className="grid">
              <div className="card"><p className="muted">Meu saldo contribuído</p><h3>{money(me?.contributed ?? 0)}</h3><p className="muted small">{me?.name} · {session.role === 'admin' ? 'líder/admin' : 'integrante'}</p></div>
              <div className="card"><p className="muted">Meus débitos em aberto</p><h3 className={myDebt > 0 ? 'danger' : ''}>{money(myDebt)}</h3><p className="muted small">Multa 2% + 0,1% ao dia no atraso</p></div>
              <div className="card"><p className="muted">Depósito mensal</p><h3>{money(state.monthly)}</h3><p className="muted small">Vencimento dia {state.dueDay} · recorrência via gateway</p></div>
              <div className="card"><p className="muted">Meu limite de empréstimo</p><h3>{money(myLoanLimit)}</h3><p className="muted small">Até o seu saldo contribuído + 10% de juros</p></div>
            </section>
            <Rules monthly={state.monthly} dueDay={state.dueDay} memberCount={state.members.length} cycleMonth={state.cycleMonth} />
            <Pillars />
          </>
        )}

        {view === 'debitos' && (
          <section className="card">
            <div className="section-head"><h2>Meus débitos</h2><p className="muted">Depósitos e cobranças em aberto, já com multa de 2% + 0,1% ao dia quando há atraso.</p></div>
            {myCharges.length === 0 && <p className="muted">Nenhum débito.</p>}
            {myCharges.map((c) => (
              <div className="row" key={c.id}>
                <div><strong>{c.label}</strong><p className="muted small">Vence {new Date(c.due + 'T12:00:00').toLocaleDateString('pt-BR')}{!c.paid && daysLate(c.due) > 0 ? ' · ' + daysLate(c.due) + ' dia(s) de atraso' : ''}</p></div>
                <strong className={!c.paid && daysLate(c.due) > 0 ? 'danger' : ''}>{money(withLate(c))}</strong>
                {c.paid ? <span className="ok">Pago ✓</span> : <button className="primary" onClick={() => payCharge(c.id)}>Pagar (demo)</button>}
              </div>
            ))}
            <p className="muted small">Na produção, a cobrança recorrente é feita pelo gateway (Asaas) na conta do MEI do líder, com confirmação automática por webhook.</p>
          </section>
        )}

        {view === 'rifas' && state.raffles.map((r) => {
          const sold = Object.values(r.sales).reduce((a, b) => a + b, 0);
          const mySold = me ? (r.sales[me.id] ?? 0) : 0;
          const missing = Math.max(0, 10 - mySold);
          return (
            <section className="card" key={r.id}>
              <div className="section-head"><h2>{r.title} — {r.product}</h2><p className="muted">Rifa trimestral: sempre só 10 números para cada integrante vender.</p></div>
              <p className="muted">Número {money(r.numberPrice)} · sorteio {new Date(r.drawDate + 'T12:00:00').toLocaleDateString('pt-BR')} · {sold} números vendidos · arrecadado {money(sold * r.numberPrice)}</p>
              <div className="progress"><div style={{ width: Math.min(100, sold / (state.members.length * 10) * 100) + '%' }} /></div>
              <p>São sempre <strong>10 números por integrante</strong> em cada rifa. Você vendeu <strong>{mySold}</strong> dos seus <strong>10</strong> números.{missing > 0
                ? ' Faltam ' + missing + ' — se não vender, você deposita a diferença de ' + money(missing * r.numberPrice) + ' ou pega emprestado da caixinha.'
                : ' Os 10 números foram vendidos ✓'}</p>
              <button className="primary" disabled={mySold >= 10} onClick={() => me && setState((s) => ({ ...s, raffles: s.raffles.map((x) => x.id === r.id ? { ...x, sales: { ...x.sales, [me.id]: Math.min(10, (x.sales[me.id] ?? 0) + 1) } } : x) }))}>{mySold >= 10 ? '10 números registrados ✓' : 'Registrar venda de 1 número'}</button>
              {session.role === 'admin' && (
                <div className="list">{state.members.map((m) => (
                  <div className="row" key={m.id}><span>{m.name}</span><span className={(r.sales[m.id] ?? 0) === 10 ? 'ok' : 'danger'}>{r.sales[m.id] ?? 0}/10 números</span></div>
                ))}</div>
              )}
            </section>
          );
        })}

        {view === 'emprestimos' && (
          <section className="card">
            <div className="section-head"><h2>Empréstimo de urgência</h2><p className="muted">Até o seu saldo contribuído, com 10% de juros e devolução até o fim do ciclo. O administrador aprova cada pedido.</p></div>
            <p>Seu limite é o <strong>seu saldo contribuído de {money(myLoanLimit)}</strong> — não é sobre o valor total da caixinha. Juros de 10% sobre o valor, pagamento até o fim do ciclo de 12 meses.</p>
            <label>Valor<input inputMode="decimal" value={loanAmount} onChange={(e) => setLoanAmount(e.target.value)} placeholder="Ex.: 300" /></label>
            <label>Motivo<input value={loanReason} onChange={(e) => setLoanReason(e.target.value)} placeholder="Ex.: urgência médica" /></label>
            <button className="primary big" onClick={requestLoan}>Solicitar empréstimo</button>
            <div className="list">
              {state.loans.filter((l) => session.role === 'admin' || l.memberId === me?.id).map((l) => (
                <div className="row" key={l.id}>
                  <div><strong>{money(l.amount)}</strong> <span className="muted">+10% = {money(l.amount * 1.1)}</span>
                    <p className="muted small">{state.members.find((m) => m.id === l.memberId)?.name} · {l.reason}</p></div>
                  <span className="badge">{l.status}</span>
                  {session.role === 'admin' && l.status === 'pendente' && <>
                    <button className="primary" onClick={() => setState((s) => ({ ...s, loans: s.loans.map((x) => x.id === l.id ? { ...x, status: 'aprovado' } : x) }))}>Aprovar</button>
                    <button className="outline" onClick={() => setState((s) => ({ ...s, loans: s.loans.map((x) => x.id === l.id ? { ...x, status: 'recusado' } : x) }))}>Recusar</button>
                  </>}
                </div>
              ))}
            </div>
          </section>
        )}

        {view === 'fechamento' && (
          <section className="card">
            <div className="section-head"><h2>Fechamento em 12 meses — simulação</h2><p className="muted">Todos recebem a evolução da caixinha repartida igualmente, com abatimento de empréstimo não pago.</p></div>
            <p className="muted">A evolução da caixinha é repartida <strong>igualmente entre todos</strong>: {money(profit)} ÷ {state.members.length} = <strong>{money(evolutionShare)}</strong> para cada um (rifas {money(raffleProfit)} + juros de empréstimos {money(loanInterest)}). Quem pegou empréstimo e não pagou tem o valor em aberto + 10% de juros abatido da sua parte.</p>
            <div className="list">
              {(session.role === 'admin' ? state.members : state.members.filter((m) => m.id === me?.id)).map((m) => {
                const debt = openLoanDebt(m.id);
                const gross = m.contributed + evolutionShare;
                const payout = Math.max(0, gross - debt);
                const remainingDebt = Math.max(0, debt - gross);
                return (
                  <div className="row" key={m.id}>
                    <div>
                      <span>{m.name}</span>
                      <p className="muted small">contribuiu {money(m.contributed)} + evolução igualitária {money(evolutionShare)}{debt > 0 ? ' − empréstimo não pago com juros ' + money(debt) : ''}{remainingDebt > 0 ? ' · ainda restaria dever ' + money(remainingDebt) : ''}</p>
                    </div>
                    <strong>{money(payout)}</strong>
                  </div>
                );
              })}
            </div>
            {session.role !== 'admin' && <p className="muted small">Você vê apenas a sua parte. O líder vê a repartição completa.</p>}
          </section>
        )}

        {view === 'admin' && session.role === 'admin' && (
          <>
            <section className="card">
              <div className="section-head"><h2>Admin — todos os amigos</h2><p className="muted">Quem está em dia, quem está inadimplente e o aviso pronto para cobrar.</p></div>
              {lateCount > 0
                ? <p className="alert">⚠️ {lateCount} inadimplente(s) — confira abaixo e avise com a mensagem pronta.</p>
                : <p className="ok">✓ Todos em dia.</p>}
              <div className="demo-row">
                {(['todos', 'em-dia', 'inadimplente'] as const).map((f) => (
                  <button key={f} className={filter === f ? 'primary' : 'outline'} onClick={() => setFilter(f)}>{f === 'todos' ? 'Todos' : f === 'em-dia' ? 'Em dia' : 'Inadimplentes'}</button>
                ))}
              </div>
              <div className="list">
                {state.members
                  .filter((m) => filter === 'todos' || (filter === 'inadimplente') === memberLate(m.id))
                  .sort((a, b) => memberDebt(b.id) - memberDebt(a.id))
                  .map((m) => {
                    const late = memberLate(m.id);
                    const next = state.charges.find((c) => c.memberId === m.id && !c.paid);
                    return (
                      <div className={'row member' + (late ? ' late' : '')} key={m.id}>
                        <div><strong>{m.name}</strong>
                          <p className="muted small">Contribuído {money(m.contributed)}{next ? ' · vence ' + new Date(next.due + 'T12:00:00').toLocaleDateString('pt-BR') : ''}</p></div>
                        <span className={late ? 'danger' : 'ok'}>{late ? 'Inadimplente · ' + money(memberDebt(m.id)) : 'Em dia ✓'}</span>
                        {late && <button className="gold" onClick={() => { navigator.clipboard?.writeText(chargeMessage(m)); setNotice('Mensagem de cobrança copiada para ' + m.name + '.'); }}>Copiar aviso</button>}
                      </div>
                    );
                  })}
              </div>
            </section>
            <section className="card">
              <div className="section-head"><h2>Configurações da caixinha</h2><p className="muted">Valor mensal e vencimento definidos por você, líder do projeto.</p></div>
              <label>Valor mensal por amigo (R$)<input inputMode="decimal" value={state.monthly} onChange={(e) => setState((s) => ({ ...s, monthly: Number(e.target.value) || 0 }))} /></label>
              <label>Dia de vencimento<input inputMode="numeric" value={state.dueDay} onChange={(e) => setState((s) => ({ ...s, dueDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) }))} /></label>
              <p className="muted small">Recebimento: MEI do líder do projeto · Gateway: Asaas modelado para recorrência (chave só no servidor, nunca no front/Git) · Atraso: multa 2% + 0,1% ao dia</p>
              <div className="demo-row">
                <button className="outline" onClick={() => { setState(seed()); setNotice('Demonstração reiniciada.'); }}>Reiniciar demonstração</button>
                <button className="outline" onClick={() => { localStorage.removeItem(KEY); setState(seed()); setNotice('Dados locais limpos e demonstração recarregada.'); }}>Limpar dados locais</button>
              </div>
            </section>
          </>
        )}
      </main>

      <nav>
        {tabs.map((t) => <button key={t.id} aria-label={t.label + (t.badge ? ' (' + t.badge + ' inadimplente' + (t.badge > 1 ? 's' : '') + ')' : '')} className={view === t.id ? 'active' : ''} onClick={() => setView(t.id)}><span className="nav-label-full">{t.label}</span><span className="nav-label-short">{t.short}</span>{t.badge ? <span className="nav-badge">{t.badge}</span> : null}</button>)}
      </nav>
    </div>
  );
}

function Rules({ monthly, dueDay, memberCount, cycleMonth }: { monthly: number; dueDay: number; memberCount: number; cycleMonth: number }) {
  const items: { title: string; text: ReactNode }[] = [
    { title: 'Grupo e ciclo', text: <>São <strong>{memberCount} amigos</strong> participando por um ciclo de <strong>12 meses</strong> (estamos no mês {cycleMonth}/12).</> },
    { title: 'Depósito mensal', text: <>Cada integrante deposita <strong>{money(monthly)} por mês</strong>, com vencimento <strong>todo dia {dueDay}</strong>. O valor é definido pelo administrador (líder do projeto).</> },
    { title: 'Atraso', text: <>Quem atrasa paga <strong>multa de 2% + 0,1% ao dia</strong> sobre o valor vencido, calculados automaticamente até a regularização.</> },
    { title: 'Rifas trimestrais', text: <>A cada 3 meses há uma rifa e são <strong>sempre só 10 números para cada integrante vender</strong>. Quem não vender os 10 <strong>deposita a diferença</strong> — e, se não tiver o valor, pode pegar emprestado da caixinha.</> },
    { title: 'Empréstimo de urgência', text: <>Cada um pode pedir até o <strong>próprio saldo contribuído</strong> (não é sobre o saldo total da caixinha), com <strong>10% de juros</strong> e devolução até o fim do ciclo. O administrador aprova cada pedido.</> },
    { title: 'Quem recebe', text: <>Os depósitos são recebidos pelo <strong>MEI do líder do projeto</strong>. Demonstração: nenhum dinheiro real é cobrado ou recebido.</> },
    { title: 'Fechamento e evolução', text: <>Ao final dos 12 meses, todos recebem a <strong>evolução da caixinha repartida igualmente</strong> entre os integrantes (lucro das rifas + juros dos empréstimos). Quem pegou empréstimo e não pagou tem o <strong>empréstimo em aberto, com os juros, abatido da parte dele</strong> no acerto final.</> },
    { title: 'O que cada um vê', text: <>O integrante vê <strong>só os próprios dados</strong> (saldo contribuído, débitos, rifas e empréstimos) e o <strong>saldo total</strong> do SaveAlong. Só o administrador vê a situação de todos os amigos.</> },
  ];
  return (
    <section className="card rules">
      <div className="rules-head">
        <img className="rules-shield" src="/icon-com-seguranca.png" alt="" aria-hidden="true" />
        <h2>Regras da caixinha</h2>
      </div>
      <p className="rules-subtitle">O combinado entre os {memberCount} amigos, com os valores atuais definidos pelo administrador.</p>
      <div className="rules-grid">
        {items.map((item, i) => (
          <article className="rule-item" key={item.title}>
            <span className="rule-number" aria-hidden="true">{i + 1}</span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const PILLARS = [
  { icon: '/icon-amigos-juntos.png', label: 'Amigos juntos' },
  { icon: '/icon-mais-rendimento.png', label: 'Mais rendimento' },
  { icon: '/icon-com-seguranca.png', label: 'Com segurança' },
  { icon: '/icon-realizando-planos.png', label: 'Realizando planos' },
];

function PillarGrid({ className = '' }: { className?: string }) {
  return (
    <div className={'pillar-grid ' + className}>
      {PILLARS.map((pillar) => (
        <span key={pillar.label}>
          <img className="pillar-icon" src={pillar.icon} alt="" aria-hidden="true" />
          {pillar.label}
        </span>
      ))}
    </div>
  );
}

function Pillars() {
  return (
    <footer className="pillars">
      <img src="/logo-savealong.png" alt="" className="logo" />
      <div><strong>Save<span>Along</span></strong><p className="muted small">Juntos no aporte, fortes no rendimento.</p><p className="by-arthificial">SaveAlong · Um projeto by Arthificial</p></div>
      <PillarGrid />
    </footer>
  );
}
