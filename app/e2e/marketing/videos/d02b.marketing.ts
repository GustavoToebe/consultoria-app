import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse, PastaModelo, Receita } from '../../../src/api/tipos';
import { MARCA_AURORA, prepararTreinadoraAurora } from '../seed-base-aurora';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';

/**
 * D02b · Escolha do modo ao criar. Folha "Nova semana de treino" do Planejamento (`FolhaNovoModelo` com `CamposDoModo`):
 * é a que tem "Nome do modelo", como pede o roteiro. A consultoria tem o Simples como padrão (`GET /consultoria`
 * `modoDoEditor: 'SIMPLES'`): a folha abre com o Simples marcado e o selo "Recomendado". A conta não tem modo próprio,
 * então o interruptor "Usar este modo nos próximos treinos" nasce desligado.
 */
const NOME_DO_MODELO = 'Hipertrofia 4x — Superiores e Inferiores';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

const COLECOES: PastaModelo[] = [
  { id: 'c1000000-0000-4000-8000-0000000000b1', nome: 'Hipertrofia', versao: 1 },
  { id: 'c1000000-0000-4000-8000-0000000000b2', nome: 'Iniciantes', versao: 1 },
];

const semana = (n: number, nome: string, descricao: string, pastaId: string | null, sessoes: string[]): Receita => ({
  id: `d02b0000-0000-4000-8000-00000000000${n}`,
  tipo: 'PLANO_TREINO',
  origem: 'CONSULTORIA',
  nome,
  descricao,
  conteudo: { sessoes: sessoes.map((s, i) => ({ uid: `d02b-s${n}-${i}`, nome: s, exercicios: [] })) },
  ordem: n,
  pastaId,
  versao: 1,
});

const RECEITAS: Receita[] = [
  semana(1, 'ABC — Empurrar, Puxar e Pernas', 'Três dias por semana, volume moderado.', COLECOES[0].id, ['Empurrar', 'Puxar', 'Pernas']),
  semana(2, 'Superiores e Inferiores 4x', 'Quatro dias, alternando superiores e inferiores.', COLECOES[0].id, ['Superiores A', 'Inferiores A', 'Superiores B', 'Inferiores B']),
  semana(3, 'Adaptação — Corpo inteiro 3x', 'Primeiras semanas de quem começa agora.', COLECOES[1].id, ['Corpo inteiro A', 'Corpo inteiro B', 'Corpo inteiro C']),
];

const CONSULTORIA: ConsultoriaResponse = {
  marca: MARCA_AURORA,
  versao: 4,
  diasAtualizacaoPadrao: 14,
  metaDoPeso: 'REDUZIR',
  textosFasesCiclo: null,
  modoDoEditor: 'SIMPLES',
};

const cartao = (page: Page, nome: 'Simples' | 'Avançado') =>
  page.getByRole('radiogroup', { name: 'Como você quer montar' }).getByRole('radio', { name: new RegExp(`^${nome}[.,]`) });

test('D02b — Escolha do modo ao criar', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, {
    menuRecolhido: true,
    larguraConteudo: 'AUTOMATICA',
    rotasExtras: {
      'GET /consultoria': { corpo: CONSULTORIA },
      'GET /receitas': { corpo: RECEITAS },
      'GET /pastas-modelos': { corpo: COLECOES },
    },
  });

  await page.goto('/treinador/planejamento?aba=treino&tipo=plano_treino');
  const novo = page.getByRole('button', { name: 'Nova semana de treino', exact: true });
  await expect(novo).toBeVisible();
  await novo.click();
  const folha = page.getByRole('dialog', { name: 'Nova semana de treino' });
  await expect(folha).toBeVisible();
  const nome = folha.getByRole('textbox', { name: 'Nome do modelo' });
  await nome.fill(NOME_DO_MODELO);
  await expect(cartao(page, 'Simples')).toHaveAttribute('aria-checked', 'true');
  const interruptor = folha.getByRole('switch', { name: 'Usar este modo nos próximos treinos' });
  await expect(interruptor).not.toBeChecked();

  const g = new GravadorFluxo(page, {
    id: 'D02b',
    nomeCurto: 'escolha-do-modo',
    titulo: 'Escolha do modo ao criar',
    superficie: 'painel',
    api,
  });

  const grupo = page.getByRole('radiogroup', { name: 'Como você quer montar' });
  await g.quadro({
    passo: 'simples-marcado',
    descricao: `Folha "Nova semana de treino" do Planejamento com o nome "${NOME_DO_MODELO}": em "Como você quer montar", o cartão "Simples" vem marcado, com o selo "Recomendado" (padrão da consultoria)`,
    foco: grupo,
    toque: cartao(page, 'Avançado'),
  });

  await cartao(page, 'Avançado').click();
  await expect(cartao(page, 'Avançado')).toHaveAttribute('aria-checked', 'true');
  await g.quadro({
    passo: 'avancado-marcado',
    descricao: 'O cartão "Avançado" marcado (tabela completa, cada série configurada à parte); o "Simples" fica desmarcado',
    foco: grupo,
    toque: interruptor,
  });

  await interruptor.click();
  await expect(interruptor).toBeChecked();
  await g.quadro({
    passo: 'usar-nos-proximos-ligado',
    descricao: 'O interruptor "Usar este modo nos próximos treinos" ligado: o Avançado passa a ser o modo da conta ao criar ("Dá para mudar em Aparência e preferências.")',
    foco: [folha.getByText('Usar este modo nos próximos treinos', { exact: true }), folha.getByText('Dá para mudar em Aparência e preferências.'), interruptor],
  });

  await g.finalizar();
});
