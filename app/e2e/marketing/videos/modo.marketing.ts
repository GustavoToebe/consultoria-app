import { expect, test, type Page } from '@playwright/test';

import { PLANO_TREINO_ID, rotasTreino } from '../fatia-01-treino-dieta';
import { prepararTreinadoraAurora } from '../seed-base-aurora';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';

/**
 * D02 · Modo simples e modo avançado (roteiro, lote 0). Só o editor de treino tem a troca (`SegmentoDoModo`, montado só
 * no `EditorDeTreino`); dieta e mobilidade não têm modo, e o aluno vê igual (o modo não vai ao treino). O conteúdo é o
 * `CONTEUDO_TREINO` do Lucas, na sessão "Membros Superiores — Volume e Controle" (1 exercício avançado e 4 simples).
 */
const SESSAO = 'Membros Superiores — Volume e Controle';
const EXERCICIO = 'Rosca martelo com halteres';
const OBSERVACAO = 'Subir em 1 s e descer em 3 s, sem balançar o tronco.';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

const segmento = (page: Page) => page.getByRole('radiogroup', { name: 'Modo do editor' });
const opcao = (page: Page, nome: 'Simples' | 'Avançado') => segmento(page).getByRole('radio', { name: nome, exact: true });

test('D02 — Modo simples e modo avançado', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { menuRecolhido: true, larguraConteudo: 'AUTOMATICA', rotasExtras: rotasTreino() });

  // `?modo=simples` é o que o editor grava ao trocar (e o que o "Novo treino" manda); a regra da URL vem antes da conta.
  await page.goto(`/treinador/treinos/${PLANO_TREINO_ID}/editar?modo=simples`);
  await expect(segmento(page)).toBeVisible();
  await page.getByRole('tab', { name: new RegExp(SESSAO) }).click();
  const linhaDaRosca = page.getByRole('group', { name: new RegExp(`^Exercício \\d+: ${EXERCICIO}$`) });
  await expect(linhaDaRosca).toBeVisible();
  // Escolhe a Rosca martelo no Simples: o Avançado abre nela.
  await linhaDaRosca.getByRole('button', { name: new RegExp(`^${EXERCICIO}`) }).first().click();

  const g = new GravadorFluxo(page, {
    id: 'D02',
    nomeCurto: 'modo-simples-avancado',
    titulo: 'Modo simples e modo avançado',
    superficie: 'painel',
    api,
  });

  const lista = page.getByTestId('linha-do-simples');
  await g.quadro({
    passo: 'simples-preenchido',
    descricao: `Editor de treino do Lucas no modo Simples, sessão "${SESSAO}": uma linha por exercício (séries, repetições, descanso e RIR); o Supino inclinado aparece com o selo "Avançado"`,
    foco: [lista.first(), lista.last()],
  });

  await g.quadro({
    passo: 'controle-do-modo',
    descricao: 'O controle Simples · Avançado na linha "Sessões" do editor, antes do toque em "Avançado"',
    foco: segmento(page),
    toque: opcao(page, 'Avançado'),
  });
  await opcao(page, 'Avançado').click();
  await expect(page.getByTestId('linha-do-simples')).toHaveCount(0);
  const aberto = page.getByTestId('bloco-aberto');
  await expect(aberto).toBeVisible();

  await g.quadro({
    passo: 'avancado-mesmo-conteudo',
    descricao: 'A mesma sessão no modo Avançado: lista de exercícios à esquerda e a tabela de séries da Rosca martelo (escolhida no Simples) aberta',
    foco: [page.getByText('Exercícios · 5').first(), aberto],
  });

  // A "Observação desta série" fica abaixo da dobra: o passo é rolar (as abas das sessões saem por inteiro sob a barra).
  const campo = page.getByRole('textbox', { name: /^Observação desta série/ }).first();
  await rolarAte(page, campo);
  await g.quadro({
    passo: 'rolar-ate-a-observacao',
    descricao: 'Rolando a série aberta da Rosca martelo: Tipo e técnica, Volume, Repetições, Carga e esforço (RIR · RPE) e a "Observação" da série, campos só do Avançado',
    foco: campo,
    toque: campo,
  });
  await campo.click();
  await campo.pressSequentially(OBSERVACAO, { delay: 10 });
  await expect(campo).toHaveValue(OBSERVACAO);
  await g.quadro({
    passo: 'observacao-da-serie-preenchida',
    descricao: 'A "Observação desta série" preenchida na Rosca martelo; o Simples não tem esse campo',
    foco: campo,
    digitado: OBSERVACAO,
  });

  await rolarAoTopo(page);
  await g.quadro({
    passo: 'voltar-ao-simples',
    descricao: 'De volta ao topo do editor, antes do toque em "Simples"',
    foco: segmento(page),
    toque: opcao(page, 'Simples'),
  });
  await opcao(page, 'Simples').click();
  const aviso = page.getByRole('dialog', { name: 'Mudar para o modo Simples?' });
  await expect(aviso).toBeVisible();
  const itemDaRosca = aviso.getByRole('listitem').filter({ hasText: EXERCICIO });
  await itemDaRosca.scrollIntoViewIfNeeded();
  await g.quadro({
    passo: 'aviso-de-voltar-ao-simples',
    descricao: 'Aviso "Mudar para o modo Simples?": lista os exercícios com recursos do Avançado, por sessão; a Rosca martelo aparece com "Observação da série". Nada se perde',
    foco: itemDaRosca,
    toque: aviso.getByRole('button', { name: 'Mudar para o Simples', exact: true }),
  });
  await aviso.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
  await expect(aviso).toHaveCount(0);
  await expect(linhaDaRosca).toBeVisible();
  const editarNoAvancado = page.getByRole('button', { name: `Editar no Avançado: ${EXERCICIO}` });
  await expect(editarNoAvancado).toBeVisible();
  await g.quadro({
    passo: 'simples-com-selo-avancado',
    descricao: 'De volta ao Simples: a Rosca martelo continua no treino, agora com o selo "Avançado", o resumo das séries e "Editar no Avançado" no lugar dos campos',
    foco: linhaDaRosca,
    toque: editarNoAvancado,
  });
  await editarNoAvancado.click();
  await expect(page.getByTestId('linha-do-simples')).toHaveCount(0);
  await expect(aberto).toBeVisible();
  await g.quadro({
    passo: 'editar-no-avancado',
    descricao: '"Editar no Avançado" troca o modo e abre a Rosca martelo com a tabela de séries',
    foco: [page.getByText('Exercícios · 5').first(), aberto],
  });

  const campoDeNovo = page.getByRole('textbox', { name: /^Observação desta série/ }).first();
  await expect(campoDeNovo).toHaveValue(OBSERVACAO);
  await rolarAte(page, campoDeNovo);
  await g.quadro({
    passo: 'observacao-preservada',
    descricao: 'Rolando até a série: a "Observação desta série" digitada no Avançado continua lá depois da ida e volta pelo Simples',
    foco: campoDeNovo,
  });
  await g.paginaInteira();

  await g.finalizar();
});

/** Rola ao topo todo contêiner que rola (o editor volta à posição do quadro 3). */
async function rolarAoTopo(page: Page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const el of Array.from(document.querySelectorAll('*'))) if (el instanceof HTMLElement && el.scrollTop > 0) el.scrollTop = 0;
  });
  await page.waitForTimeout(300);
}

/** Rola o contêiner do editor só o bastante para o fim do alvo ficar 135 px acima da borda de baixo. */
async function rolarAte(page: Page, alvo: ReturnType<Page['getByRole']>) {
  await alvo.evaluate((el) => {
    let pai = el.parentElement;
    while (pai && pai !== document.body) {
      const estilo = getComputedStyle(pai);
      if (/(auto|scroll)/.test(estilo.overflowY) && pai.scrollHeight > pai.clientHeight) break;
      pai = pai.parentElement;
    }
    const excesso = el.getBoundingClientRect().bottom - (window.innerHeight - 135);
    if (excesso <= 0) return;
    if (pai && pai !== document.body) pai.scrollTop += excesso;
    else window.scrollBy(0, excesso);
  });
  await page.waitForTimeout(300);
}
