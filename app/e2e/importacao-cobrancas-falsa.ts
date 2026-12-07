import { expect, type Page } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * API falsa e planilha FICTÍCIA da importação de cobranças (R1128-C54, 01/12), usadas pelo `importacao-cobrancas.spec.ts` e
 * pelas capturas. A API simulada não lê o arquivo: o CSV só dá à tela um arquivo plausível. Nomes, e-mails e CPFs inventados
 * (os do modelo `app/public/modelos/importacao/cobrancas.csv`); nunca troque por dado de pessoa real.
 */
export const CSV_DE_COBRANCAS = [
  'E-mail do aluno;CPF do aluno;Valor;Vencimento;Descrição;Situação;Data do pagamento;Forma de pagamento',
  'ana.ficticia@exemplo.com;;R$ 150,00;10/01/2026;Mensalidade de janeiro;Aberta;;',
  ';529.982.247-25;1.200,50;05/12/2025;Pacote trimestral;Paga;05/12/2025;Pix',
  'carla.ficticia@exemplo.com;;89,90;20/01/2026;;;;',
  'ninguem.ficticio@exemplo.com;;50,00;20/01/2026;;;;',
].join('\n') + '\n';

const COLUNAS = {
  abas: ['Dados', 'Instruções'], aba: 0,
  colunas: ['E-mail do aluno', 'CPF do aluno', 'Valor', 'Vencimento', 'Descrição', 'Situação', 'Data do pagamento', 'Forma de pagamento'],
  linhas: 4,
  amostra: CSV_DE_COBRANCAS.trim().split('\n').slice(1).map((l) => l.split(';')),
  numerosDasLinhas: [2, 3, 4, 5], amostraCortada: false, celulasCortadas: [], linhaDoCabecalho: 1,
  sugestoes: ['email', 'cpf', 'valor', 'vencimento', 'descricao', 'situacao', 'pagamento', 'forma']
    .map((campo, coluna) => ({ campo, coluna, confianca: 'EXATA' })),
};
const UMA_ABA = {
  trilha: 'UMA_ABA', aba: 0, destino: 'cobrancas',
  abas: [
    { indice: 0, nome: 'Dados', destino: 'cobrancas', tipoNaPlanilhaCompleta: null, linhaDoCabecalho: 1, linhas: 4 },
    { indice: 1, nome: 'Instruções', destino: null, tipoNaPlanilhaCompleta: null, linhaDoCabecalho: 1, linhas: 12 },
  ],
};
/** 15 linhas: 12 casaram (10 a criar e 2 já importadas), 2 não casaram e 1 com valor ambíguo. */
export const PREVIA_DE_COBRANCAS = {
  hash: 'hash-cobrancas', linhas: 15, novos: 10, atualizados: 0, ignorados: 2, comErro: 3, naoCasaram: 2, errosAlem: 0, amostra: [],
  abertas: 8, pagas: 2, abertasVencidas: 3, abertasNaJanelaDeLembrete: 5, pausaAutomaticaLigada: true,
  erros: [
    { linha: 5, campo: 'email', motivo: 'Aluno não encontrado entre os ativos.' },
    { linha: 9, campo: 'email', motivo: 'O aluno está inativo ou anonimizado: reative-o antes de importar a cobrança.' },
    { linha: 12, campo: 'valor', motivo: 'Valor ambíguo: escreva os centavos com vírgula (1.500,00).' },
  ],
};
const ID = 'i0000000-0000-4000-8000-0000000000c1';
const DETALHE = {
  id: ID, destino: 'cobrancas', nomeArquivo: '.csv', nomeUsuario: 'Treinadora Teste', criadoEm: '2026-12-01T13:00:00Z', linhas: 15,
  novos: 12, atualizados: 0, ignorados: 0, comErro: 3, situacao: 'CONCLUIDA_COM_ERROS', configuracao: {}, erros: PREVIA_DE_COBRANCAS.erros, avisos: [],
};

export type Configuracao = { chave?: string; existentes?: string; mapeamento?: Record<string, number> };

/**
 * Sessão de quem tem o financeiro (ou não, por `permissoes`) e as rotas da importação de cobranças. `tema` grava a preferência
 * no aparelho antes de abrir.
 */
export async function prepararCobrancas(page: Page, largura: number, opcoes: {
  tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; pagamentosHabilitados?: boolean;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, tema]) => {
    try {
      localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema }));
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, opcoes.tema ?? 'CLARO'] as const);
  const pedidos = { configuracao: null as Configuracao | null, confirmacoes: 0 };
  const lerConfiguracao = (corpo: string) => {
    const inicio = corpo.indexOf('{"aba"');
    return inicio >= 0 ? JSON.parse(corpo.slice(inicio, corpo.indexOf('\r\n--', inicio))) as Configuracao : null;
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: opcoes.permissoes ?? [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'],
      pagamentosHabilitados: opcoes.pagamentosHabilitados ?? true,
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0 } },
    'POST /importacoes/reconhecer': (_pedido, route) => json(route, UMA_ABA),
    'POST /importacoes/cobrancas/colunas': (_pedido, route) => json(route, COLUNAS),
    'POST /importacoes/cobrancas/previa': (_pedido, route) => {
      pedidos.configuracao = lerConfiguracao(route.request().postDataBuffer()?.toString('utf8') ?? '');
      return json(route, PREVIA_DE_COBRANCAS);
    },
    'POST /importacoes/cobrancas': (_pedido, route) => {
      pedidos.confirmacoes += 1;
      return json(route, DETALHE);
    },
  });
  return { ...api, pedidos };
}

/** Modal da importação: "Importação manual" + Continuar leva ao assistente (como no `importacao.spec.ts`). */
export async function abrirAssistente(page: Page) {
  await page.getByRole('button', { name: 'Nova importação' }).click();
  const modal = page.getByRole('dialog', { name: 'Nova importação' });
  await modal.getByRole('radio', { name: /^Importação manual/ }).click();
  await modal.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/\/treinador\/importacao\/nova$/);
}

export async function enviarPlanilha(page: Page) {
  await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'cobrancas.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV_DE_COBRANCAS) });
}
