import { expect, test, type Page } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import type { ConfiguracaoDaSatisfacao, PainelDaSatisfacao, RespostaDaLista } from '../src/api/satisfacao';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';

/**
 * Satisfação com a trava "Só os próprios alunos" (lote 5E, 14/12, `docs/planos/satisfacao-respeita-a-trava-14-12.md`): a API
 * recorta painel e respostas e nega com 403 a prévia e o envio do pedido. O perfil travado vê os números e as respostas dele e o
 * "Pedir avaliação" fica desabilitado com o motivo, sem abrir o diálogo nem chamar `/satisfacao/pedir[/previa]`; sem a trava,
 * tudo segue igual. API simulada, só dados fictícios; relógio em 19/10/2026. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALTERAR = [...PERMISSOES_TREINADOR, 'SATISFACAO_LER', 'SATISFACAO_ALTERAR'];
const TRAVADO = { id: 'p-sp', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil'];
const SEM_TRAVA = { id: 'p-t', nome: 'Treinador', acessoTotal: false, soAlunosProprios: false } as EuResponse['perfil'];
const MOTIVO_DA_TRAVA = 'Seu perfil vê só os próprios alunos. Peça a quem administra a consultoria.';

const AREAS = [
  { codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', ativa: true },
  { codigo: 'DIETA', nome: 'Dieta e alimentação', ativa: true },
  { codigo: 'ATENDIMENTO', nome: 'Atendimento e suporte', ativa: true },
  { codigo: 'PRAZO_ATUALIZACOES', nome: 'Prazo das atualizações', ativa: true },
  { codigo: 'APLICATIVO', nome: 'Uso do aplicativo', ativa: true },
] as const;
const NUNCA_SALVA: ConfiguracaoDaSatisfacao = { ligada: false, areas: AREAS.map((a) => ({ ...a })), versao: null };
const LIGADA: ConfiguracaoDaSatisfacao = { ...NUNCA_SALVA, ligada: true, versao: 3 };
const VAZIO: PainelDaSatisfacao = {
  totalRespostas: 0, nps: null, promotores: 0, neutros: 0, detratores: 0, convidados: 0, respondidos: 0, taxaDeResposta: null,
  comAtencao: 0, poucasRespostas: true, areas: [],
};
/** O recorte que a API devolve ao perfil travado: só os alunos dele. */
const DOS_PROPRIOS: PainelDaSatisfacao = {
  totalRespostas: 6, nps: 33, promotores: 3, neutros: 2, detratores: 1, convidados: 10, respondidos: 6, taxaDeResposta: 0.6,
  comAtencao: 1, poucasRespostas: false,
  areas: [{ codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', media: 8.5, avaliacoes: 6, naoSeAplica: 0 }],
};
const ANA: RespostaDaLista = {
  id: 'r1', alunoId: 'a0000000-0000-4000-8000-0000000000a1', alunoNome: 'Ana Fictícia', alunoAtivo: true, alunoAnonimizado: false,
  telefoneContato: null, notaGeral: 10, motivo: 'Treinos muito bem montados.', autorizaContato: false, teveProblema: false,
  relatoProblema: null, atencao: false, criadoEm: '2026-10-10T13:00:00Z', areas: [],
};

async function abrir(page: Page, o: { largura: number; perfil: EuResponse['perfil']; config: ConfiguracaoDaSatisfacao; painel: PainelDaSatisfacao }) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ALTERAR, perfil: o.perfil })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /satisfacao/configuracao': { corpo: o.config },
    'GET /satisfacao/painel': { corpo: o.painel },
    'GET /satisfacao/respostas': { corpo: { itens: o.painel.totalRespostas > 0 ? [ANA] : [], total: o.painel.totalRespostas > 0 ? 1 : 0 } },
    'GET /satisfacao/pedir/previa': { corpo: { receberao: 7, foraPorConviteRecente: 2, foraSemApp: 1 } },
    'POST /satisfacao/pedir': { corpo: { convidados: 7, ignorados: 0 } },
  });
  await page.goto('/treinador/satisfacao');
  await expect(page.getByRole('heading', { level: 1, name: 'Satisfação' })).toBeVisible();
  return api;
}

const doPedido = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.caminho.startsWith('/satisfacao/pedir'));
const dialogo = (page: Page) => page.getByRole('alertdialog', { name: 'Pedir avaliação aos alunos?' });

for (const largura of [390, 1280]) {
  test.describe(`Satisfação com a trava "Só os próprios alunos", em ${largura} px`, () => {
    test('travado: vê os números e as respostas dele; "Pedir avaliação" desabilitado com o motivo e nada sai para o pedido', async ({ page }) => {
      const api = await abrir(page, { largura, perfil: TRAVADO, config: LIGADA, painel: DOS_PROPRIOS });
      await expect(page.getByLabel('NPS: +33. 6 respostas')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ana Fictícia' })).toBeVisible();
      const pedir = page.getByRole('button', { name: 'Pedir avaliação' });
      await expect(pedir).toBeDisabled();
      await expect(page.getByText(MOTIVO_DA_TRAVA)).toBeVisible();
      if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/satisfacao-trava-${largura}.png`, fullPage: true });
      await pedir.click({ force: true });
      await expect(dialogo(page)).toHaveCount(0);
      // "Configurar pesquisa" continua (decisão aberta do Gustavo: liga e desliga a pesquisa da consultoria, sem dado de aluno).
      await expect(page.getByRole('button', { name: 'Configurar pesquisa' })).toBeEnabled();
      expect(doPedido(api.pedidos)).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('travado, pesquisa não configurada: o passo 3 fica travado com o motivo da trava', async ({ page }) => {
      const api = await abrir(page, { largura, perfil: TRAVADO, config: NUNCA_SALVA, painel: VAZIO });
      const pedir = page.getByTestId('passo-3').getByRole('button', { name: 'Pedir avaliação' });
      await expect(pedir).toBeDisabled();
      await expect(page.getByTestId('passo-3').getByText(MOTIVO_DA_TRAVA)).toBeVisible();
      expect(doPedido(api.pedidos)).toEqual([]);
    });

    test('sem a trava: "Pedir avaliação" abre o diálogo e conta quem recebe, como antes', async ({ page }) => {
      const api = await abrir(page, { largura, perfil: SEM_TRAVA, config: LIGADA, painel: DOS_PROPRIOS });
      await expect(page.getByText(MOTIVO_DA_TRAVA)).toHaveCount(0);
      await page.getByRole('button', { name: 'Pedir avaliação' }).click();
      await expect(dialogo(page).getByTestId('previa-do-pedido')).toContainText('7 alunos vão receber');
      expect(doPedido(api.pedidos).map((p) => `${p.metodo} ${p.caminho}`)).toEqual(['GET /satisfacao/pedir/previa']);
    });
  });
}
