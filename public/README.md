# SaveAlong

**Juntos no aporte, fortes no rendimento.**

SaveAlong · Um projeto by Arthificial

Caixinha de 10 amigos com depósitos recorrentes por 12 meses, rifas trimestrais,
empréstimos de urgência e repartição igualitária da evolução no fechamento.

## Identidade visual

- Logo recortada fielmente da imagem de identidade (`public/logo-savealong.png`,
  `public/logo-savealong-horizontal.png`, `public/banner-savealong.png`) — não redesenhar.
  O ícone `logo-savealong.png` tem transparência limpa nos cantos arredondados
  (sem moldura/fundo branco), para uso no claro e no escuro.
- Azul Confiança `#0B2D5B` · Dourado Crescimento `#F4B400` · Branco Clareza `#FFFFFF`
- Pilares: Amigos juntos · Mais rendimento · Com segurança · Realizando planos,
  com os ícones da identidade (pessoas, gráfico com seta, escudo com check e
  aperto de mãos) recortados fielmente da imagem
  (`public/icon-amigos-juntos.png`, `public/icon-mais-rendimento.png`,
  `public/icon-com-seguranca.png`, `public/icon-realizando-planos.png`);
  uma única vez no login, sem rodapé repetido; rodapé completo somente na
  página Início após logar
- **Manual de identidade visual (PDF A4, 8 páginas):**
  `docs/manual-identidade-savealong.pdf` — capa, conceito/posicionamento, logo
  e área de proteção, usos corretos/incorretos, paleta com hex e distribuição,
  tipografia, ícones dos pilares, assinatura, aplicações (login, dashboard,
  claro/escuro, celular) e tom de voz. Recortes fiéis da identidade aprovada,
  sem redesenhar a logo.
- **Assinatura:** “SaveAlong · Um projeto by Arthificial”, discreta e
  subordinada à marca principal, no login, no cabeçalho do app e no rodapé da
  página Início.

## Regras da caixinha

As regras abaixo aparecem na seção **“Regras da caixinha”** da tela de Início,
tanto para o integrante quanto para o admin/líder, idênticas à versão do Muse:
subtítulo “O combinado entre os 10 amigos, com os valores atuais definidos pelo
administrador.” e os 8 itens numerados em grade de 2 colunas (1 coluna no
celular), com os valores dinâmicos das configurações (valor mensal, dia de
vencimento, número de amigos e mês do ciclo). O standalone inteiro segue o
mesmo visual/textos do Muse — login/banner/pilares/assinatura, cabeçalho,
cartões de saldo, Início, Débitos, Rifas, Empréstimos, Fechamento, Admin,
navegação no celular, claro/escuro, ícones, logo sem moldura e rodapé só no
Início. A diferença é só técnica: demo em `localStorage` neste aparelho e
backend de produção em `backend/`.

- **10 integrantes**, ciclo de **12 meses**, depósito mensal com valor definido pelo admin/líder.
- **Rifas a cada 3 meses** de produto discutido entre os integrantes, sempre só
  **10 números por integrante** para vender; quem não vender deposita a
  diferença ou pega emprestado do montante da caixinha.
- **Empréstimo de urgência** até o **saldo contribuído de quem solicita**
  (não sobre o total da caixinha), com **10% de juros**, pagamento até o fim do ciclo.
- **Atraso:** multa de **2% + 0,1% ao dia**.
- **Recebimento:** conta/gateway em nome do **MEI do líder** do projeto.
- **Fechamento:** ao final dos 12 meses, todos recebem a evolução da caixinha
  (rifas + juros) **repartida igualmente** entre os integrantes; quem pegou
  empréstimo e não pagou tem o valor em aberto + 10% de juros **abatido da sua
  parte** (se passar da parte, o restante continua devido).
- **Acessos:** líder/admin vê todos os amigos e quem está em dia/inadimplente, com
  aviso e mensagem pronta de cobrança; integrante vê só os próprios dados e o
  saldo total da caixinha.

## Demonstração (front-end)

Contas demo com um toque no login (ou `admin@savealong.demo`/`admin123` e
`amigo@savealong.demo`/`amigo123`): 10 amigos com saldos, rifa do trimestre,
empréstimo aprovado e um inadimplente de exemplo. Aviso de demonstração na tela,
botão de reiniciar/limpar no Admin. **Sem dinheiro real.**

> **Limitação da versão Vercel/demo:** os dados ficam no `localStorage` de cada
> navegador/aparelho — não sincronizam entre os amigos. Serve para mostrar e
> testar a interface. Produção usa o `backend/` abaixo.

## Como rodar o front

```powershell
npm.cmd install
npm.cmd run dev
```

Abre em http://localhost:5173/. Com backend no ar, crie `.env` na raiz do front
com `VITE_API_URL=https://sua-api.exemplo.com` (sem segredos — só a URL pública).

## Backend de produção (`backend/`)

API Node + TypeScript + PostgreSQL, pronta para produção:

- Schema/migrações em `backend/migrations/001_init.sql` (integrantes, cobranças,
  rifas, vendas, empréstimos, transações, configurações).
- Autenticação com senha com hash (bcrypt) e sessão JWT; primeiro usuário vira
  admin, depois só o admin cadastra integrantes.
- Regras no servidor (`backend/src/rules.ts`): integrante só vê os próprios
  dados, empréstimo até o saldo contribuído de quem pede +10%, multa 2% +
  0,1%/dia, rifa sempre com só 10 números por integrante e diferença a
  depositar, e fechamento (`GET /fechamento`) com a evolução repartida
  igualmente e abatimento de empréstimo não pago + juros.
- **Asaas modelado** (`backend/src/asaas.ts`): cliente + assinatura recorrente
  mensal e webhook de confirmação (`POST /webhooks/asaas`) que baixa a cobrança
  e credita o saldo. A chave vive **somente** na variável de ambiente
  `ASAAS_API_KEY` do servidor — nunca no front, nunca no Git. Sem chave,
  nenhuma cobrança real é criada.

### Deploy do backend

Opção A — **VPS Hostinger do Carlos**; Opção B — serviço gerenciado
(Railway/Render/Fly + PostgreSQL gerenciado). Nos dois casos:

1. Provisionar PostgreSQL e guardar a `DATABASE_URL`.
2. Na pasta `backend/`: copiar `.env.example` para `.env` **no servidor** e
   preencher `DATABASE_URL`, `JWT_SECRET` (longo e aleatório), `CORS_ORIGIN`
   (URL do front na Vercel) e, quando houver, `ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN`.
3. `npm install && npm run migrate && npm run build && npm start`
   (na VPS, manter com PM2 ou systemd e proxy reverso Nginx/Caddy com **HTTPS**).
4. Apontar um subdomínio (ex.: `api.seudominio.com.br`) para a API com HTTPS.
5. No front (Vercel), definir `VITE_API_URL=https://api.seudominio.com.br` e redeploy.
6. **Backup:** dump diário do PostgreSQL (`pg_dump`) guardado fora da VPS.
7. No Asaas (conta do MEI do líder): gerar a chave de API, cadastrar o webhook
   `https://api.seudominio.com.br/webhooks/asaas` com o token combinado e
   testar primeiro em sandbox.

### O que falta para ir ao ar

- Domínio/subdomínio da API com HTTPS.
- VPS (specs/acesso) ou serviço gerenciado + PostgreSQL.
- Conta Asaas do MEI do líder, chave de API no servidor e webhook cadastrado.
- Contrato/termo simples entre os 10 amigos com as regras acima assinado.

## Git e Vercel (front)

Criar repositório vazio `savealong` no GitHub (sem README/.gitignore), extrair
o zip em `C:\Projetos\savealong` e:

```powershell
git init -b main
git add .
git commit -m "Primeira versão SaveAlong"
git remote add origin https://github.com/cadetone/savealong.git
git push -u origin main
```

Na Vercel: importar o repositório, preset **Vite**, Deploy. Se pedir login ao
abrir o link, desativar **Deployment Protection / Vercel Authentication** nas
configurações do projeto e redeploy.

> PC de laboratório sem acesso a github.com/registry.npmjs.org: use o
> `savealong-offline.zip` (dependências incluídas) e rode só `npm.cmd run dev`;
> o push pode precisar da rede de casa ou hotspot do celular.
