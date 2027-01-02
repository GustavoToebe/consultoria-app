import { expect, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, Cuidado, LiberacaoMedica } from '../src/api/tipos';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { ALUNO_FINANCEIRO_ID, estadoFinanceiro, rotasDoFinanceiro } from './financeiro-falso';

/** Ficha do aluno com os Cuidados de saúde e as liberações médicas. Só dados fictícios. */
export const ID = ALUNO_FINANCEIRO_ID;

export const FICHA_DOS_CUIDADOS: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: null,
};

/** Uma lesão confirmada, em aberto e sem nível; `p` troca o que a cena precisa. */
export const cuidado = (id: string, p: Partial<Cuidado> = {}): Cuidado => ({
  id, tipo: 'LESAO', codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null, nomeDoAlimento: null, oQue: null, regiao: 'OUTRA', regiaoTexto: null,
  lado: null, gravidadeInformada: null, intensidade: null, inicio: null, fim: null, situacao: 'CONFIRMADO', emRecuperacao: false, nivel: null,
  orientacao: null, anotacaoInterna: null, origem: 'FICHA', informadoPor: 'Treinador Exemplo', informadoEm: '2026-10-01T12:00:00Z',
  confirmadoEm: '2026-10-01T12:00:00Z', revisao: 1, versao: 1, ...p,
});

export const ORIENTACAO = 'Evitar desenvolvimento acima da cabeça.';
export const TENDINITE = cuidado('c-ativo', {
  oQue: 'Tendinite', regiao: 'OMBRO', lado: 'DIREITO', nivel: 'COM_CUIDADO', inicio: '2026-10-01', orientacao: ORIENTACAO,
});
export const ENTORSE = cuidado('c-resolvido', {
  oQue: 'Entorse leve', regiao: 'JOELHO', lado: 'ESQUERDO', situacao: 'RESOLVIDO', inicio: '2026-03-01', fim: '2026-05-15',
});
/** Ainda não confirmado pela equipe: a linha âmbar, sem nível. */
export const DOR_INFORMADA = cuidado('c-informado', {
  tipo: 'DOR', regiao: 'LOMBAR', intensidade: 6, situacao: 'INFORMADO', confirmadoEm: null, inicio: '2026-10-10',
});
export const ALERGIA = cuidado('c-alergia', { tipo: 'ALERGIA_ALIMENTAR', regiao: null, codigo: 'AMENDOIM', nomeDoAlimento: 'Amendoim', anotacaoInterna: 'Confirmar com o médico na próxima consulta.' });

export const liberacao = (id: string, p: Partial<LiberacaoMedica> = {}): LiberacaoMedica => ({
  id, data: '2026-10-01', validade: null, arquivoTipo: null, registradoPor: 'Treinador Exemplo', criadoEm: '2026-10-01T12:00:00Z', ...p,
});

export async function abrirCuidados(page: Page, { largura, tema = 'CLARO', cuidados = [], liberacoes = [], permissoes = [...PERMISSOES_TREINADOR], preferencias = {}, ficha = {}, rotas = {} }: {
  largura: number; tema?: 'CLARO' | 'ESCURO' | 'AREIA'; cuidados?: Cuidado[]; liberacoes?: LiberacaoMedica[]; permissoes?: string[];
  preferencias?: Record<string, string>; ficha?: Partial<AlunoDetalhe>; rotas?: RespostasApi;
}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(([id, t, e]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, ...e })), [TREINADOR.id, tema, preferencias] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: false, recebimentoOnlineHabilitado: false, permissoes })),
    ...rotasDoFinanceiro(estadoFinanceiro({ contratacoes: [], cobrancas: [] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: { ...FICHA_DOS_CUIDADOS, ...ficha } },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/cuidados`]: { corpo: cuidados },
    [`GET /alunos/${ID}/liberacoes-medicas`]: { corpo: { arquivoHabilitado: true, liberacoes } },
    ...rotas,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Dados do aluno' })).toBeVisible();
  // Na janela larga a ficha desenha primeiro numa coluna e passa para duas quando a `Tela` mede a faixa; o cartão é remontado nessa
  // troca e levaria a folha aberta junto. Espera as duas colunas pelo cartão da direita ("Acesso ao app").
  if (largura >= 1280) {
    await expect.poll(async () => (await page.getByRole('heading', { name: 'Acesso ao app', exact: true }).boundingBox())?.x ?? 0, { timeout: 20_000 }).toBeGreaterThan(largura / 2);
  }
  return api;
}

/** O Tipo é um seletor com lista: abre e toca na opção. */
export async function escolherTipo(page: Page, folha: Locator, tipo: string) {
  await folha.getByRole('button', { name: /^Tipo: / }).click();
  await page.getByRole('option', { name: tipo, exact: true }).click();
}
