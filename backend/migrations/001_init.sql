-- SaveAlong — schema inicial (PostgreSQL)
CREATE TABLE IF NOT EXISTS integrantes (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'integrante' CHECK (papel IN ('admin','integrante')),
  saldo_contribuido NUMERIC(12,2) NOT NULL DEFAULT 0,
  asaas_customer_id TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS configuracoes (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  valor_mensal NUMERIC(12,2) NOT NULL DEFAULT 200,
  dia_vencimento INT NOT NULL DEFAULT 10 CHECK (dia_vencimento BETWEEN 1 AND 28),
  mes_ciclo INT NOT NULL DEFAULT 1 CHECK (mes_ciclo BETWEEN 1 AND 12),
  mei_lider TEXT NOT NULL DEFAULT 'MEI do líder do projeto'
);
INSERT INTO configuracoes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS cobrancas (
  id SERIAL PRIMARY KEY,
  integrante_id INT NOT NULL REFERENCES integrantes(id),
  descricao TEXT NOT NULL,
  valor NUMERIC(12,2) NOT NULL,
  vencimento DATE NOT NULL,
  pago BOOLEAN NOT NULL DEFAULT FALSE,
  pago_em TIMESTAMPTZ,
  asaas_payment_id TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rifas (
  id SERIAL PRIMARY KEY,
  titulo TEXT NOT NULL,
  produto TEXT NOT NULL,
  custo_produto NUMERIC(12,2) NOT NULL DEFAULT 0,
  valor_numero NUMERIC(12,2) NOT NULL,
  data_sorteio DATE NOT NULL,
  numeros_por_integrante INT NOT NULL DEFAULT 10 CHECK (numeros_por_integrante = 10),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rifa_vendas (
  id SERIAL PRIMARY KEY,
  rifa_id INT NOT NULL REFERENCES rifas(id),
  integrante_id INT NOT NULL REFERENCES integrantes(id),
  numeros INT NOT NULL DEFAULT 0 CHECK (numeros BETWEEN 0 AND 10),
  UNIQUE (rifa_id, integrante_id)
);

CREATE TABLE IF NOT EXISTS emprestimos (
  id SERIAL PRIMARY KEY,
  integrante_id INT NOT NULL REFERENCES integrantes(id),
  valor NUMERIC(12,2) NOT NULL,
  juros_percentual NUMERIC(5,2) NOT NULL DEFAULT 10,
  motivo TEXT NOT NULL DEFAULT 'Urgência',
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovado','recusado','quitado')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transacoes (
  id SERIAL PRIMARY KEY,
  integrante_id INT REFERENCES integrantes(id),
  tipo TEXT NOT NULL,
  valor NUMERIC(12,2) NOT NULL,
  descricao TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
