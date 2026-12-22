import { expect, test, type Page } from '@playwright/test';

import type { RegistroEnvio, RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * "Concluir treino" (frente Engajamento, passo 0.1). Treino fictício de um exercício com três séries (o único
 * exercício é também o último) e o relógio fixado em segunda, 19/10/2026, 12:00.
 */
const VERSAO = 't0000000-0000-4000-8000-000000000002';
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const ROTA = '/aluno/sessoes-concluidas';
const EXERCICIO_URL = /\/aluno\/sessao\/sx\/sxe1\?data=2026-10-19$/;

interface Opcoes {
  ligada?: boolean;
  /** Como o POST das conclusões responde: aceita, sem internet (aborta), recusa ou 503 de recurso desligado. */
  post?: ModoDoPost;
}

type ModoDoPost = 'aceita' | 'semInternet' | 'recusa' | 'indisponivel';

async function abrir(page: Page, { ligada = true, post = 'aceita' }: Opcoes = {}) {
  await fixarHoje(page);
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const series: RegistroEnvio[] = [];
  const mensagens: string[] = [];
  // Mutável: o teste do 503 troca a resposta do POST entre uma abertura e a outra.
  const estado: { post: ModoDoPost } = { post };
  page.on('console', (m) => mensagens.push(m.text()));
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      series.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...(ligada
      ? {
          [`GET ${ROTA}`]: { corpo: { totalConcluidos: 4, sessoes: [] } satisfies SessoesConcluidasResponse },
          [`POST ${ROTA}`]: (p, route) => {
            if (estado.post === 'semInternet') return route.abort('internetdisconnected');
            const lote = (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros;
            conclusoes.push(...lote);
            if (estado.post === 'indisponivel') {
              const { status, corpo } = erroApi(503, 'Recurso indisponível.', 'RETORNO_INDISPONIVEL');
              return json(route, corpo, status);
            }
            return json(route, {
              resultados: lote.map((r) =>
                estado.post === 'recusa'
                  ? { id: r.id, situacao: 'RECUSADO', motivo: 'Treino fora do plano.' }
                  : { id: r.id, situacao: 'ACEITO', motivo: null },
              ),
            });
          },
        }
      : {}),
    // A Conta do aluno (usada no teste do 503) consulta a foto de perfil e o uso de imagem.
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    // "Última vez" das notas dos exercícios (D5): nenhuma nos testes que não conferem isso.
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
  });
  return { ...api, conclusoes, series, mensagens, estado };
}

const serie = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const botoesConcluir = (page: Page) => page.getByRole('button', { name: 'Concluir treino', exact: true });
/** B5 (30/10): com todas as séries marcadas o botão passa a dizer isto (o toque abre o "Salvar treino"). */
const botoesRevisar = (page: Page) => page.getByRole('button', { name: 'Revisar e concluir treino', exact: true });
/** F3 (30/11): o "Concluir treino" abre a tela cheia "Salvar treino" no lugar da Folha. */
const SALVAR = /\/aluno\/sessao\/sx\/salvar\?data=2026-10-19$/;
const CONCLUIDO = /\/concluido\?data=2026-10-19$/;
const naTelaDeSalvar = (page: Page) => expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
const minutos = (page: Page) => page.getByRole('textbox', { name: 'Duração', exact: true });
const comentario = (page: Page) => page.getByRole('textbox', { name: 'Comentário (opcional)', exact: true });
const confirmar = (page: Page) => page.getByRole('button', { name: 'Salvar treino', exact: true });
const opcao = (page: Page, rotulo: string) => page.getByLabel(rotulo, { exact: true });
const perguntaCurta = (page: Page) => page.getByRole('alertdialog', { name: 'Duração curta' });
/** D1 (21/12): concluir pede pelo menos uma série marcada; os testes que concluíam pela lista sem marcar marcam a 1ª antes. */
async function marcarUmaSerie(page: Page) {
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1);
  await expect(serie(page, 1)).toBeChecked();
  // A 1ª série marca o início (12:00): uma hora depois, as durações de 30 a 45 min dos testes cabem antes de "agora".
  await page.clock.setFixedTime(new Date('2026-10-19T13:00:00-03:00'));
}

for (const largura of [390, 1280]) {
  test(`chave desligada: nada novo aparece e o fim do exercício é "Voltar à lista do dia", secundário (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, { ligada: false });
    await page.goto(LISTA);
    await expect(page.getByRole('button', { name: 'Começar treino' })).toBeVisible();
    await expect(botoesConcluir(page)).toHaveCount(0);

    await page.goto(EXERCICIO);
    // Nada é concluído com a chave desligada: o botão não diz "Concluir treino" nem tem o fundo do primário.
    const voltarALista = page.getByRole('button', { name: 'Voltar à lista do dia', exact: true });
    await expect(voltarALista).toHaveCount(1);
    await expect(botoesConcluir(page)).toHaveCount(0);
    // visual-ponytail (17/11): o secundário ganhou o fundo de poço; o que não pode é ter o fundo do primário (`texto`, #15181D no Claro).
    expect(await voltarALista.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgb(21, 24, 29)');
    await expect(page.getByRole('button', { name: 'Lista do dia', exact: true })).toHaveCount(0);
    // B5 com a chave desligada: marcar tudo não muda o botão.
    for (const n of [1, 2, 3]) await fazerSerie(page, n);
    await expect(serie(page, 3)).toBeChecked();
    await expect(voltarALista).toHaveCount(1);
    await expect(botoesRevisar(page)).toHaveCount(0);
    await voltarALista.click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    await expect(page.getByText('Treino concluído')).toHaveCount(0);

    expect(api.pedidos.filter((p) => p.caminho === ROTA)).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`concluir e reabrir pela lista do dia, com a sugestão e a duração desde a primeira série (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page);
    await page.goto(EXERCICIO);

    // Último exercício: o "Concluir treino" fica só no fim da tela (primário; o topo fixo não o repete), e a "Lista do dia" continua.
    await expect(botoesConcluir(page)).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Lista do dia' })).toBeVisible();

    // Só uma série marcada: a sugestão é "Fiz em parte".
    await fazerSerie(page, 1);
    await expect(serie(page, 1)).toBeChecked();
    await botoesConcluir(page).first().click();
    await expect(page).toHaveURL(SALVAR);
    await naTelaDeSalvar(page);
    await expect(opcao(page, 'Fiz em parte')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Você marcou 1 de 3 séries.')).toBeVisible();
    // Voltar não conclui: o treino continua de onde estava.
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(EXERCICIO_URL);

    // Todas marcadas, a última 52 minutos depois da primeira: "Fiz tudo" e a duração já preenchida.
    await fazerSerie(page, 2);
    // Sem cronômetro, a duração vem dos horários da primeira (12:00) e da última série marcada (12:52).
    await page.clock.setFixedTime(new Date('2026-10-19T12:52:00-03:00'));
    await fazerSerie(page, 3);
    await expect(serie(page, 3)).toBeChecked();
    // B5: tudo marcado, o botão vira "Revisar e concluir treino" (o do rodapé continua o primário) e nada conclui sozinho.
    await expect(botoesRevisar(page)).toHaveCount(1);
    await expect(botoesConcluir(page)).toHaveCount(0);
    await expect(page.getByText('Treino concluído')).toHaveCount(0);
    await page.getByRole('button', { name: 'Lista do dia' }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    await expect(botoesRevisar(page)).toHaveCount(2);
    await botoesRevisar(page).first().click();
    await expect(opcao(page, 'Fiz tudo')).toHaveAttribute('aria-checked', 'true');
    await expect(minutos(page)).toHaveValue('52');
    await comentario(page).fill('Treino puxado, mas deu.');
    await expect(page.getByText('23/1.000')).toBeVisible();
    await confirmar(page).click();

    // N9: nenhum aviso "Treino concluído." sobre a tela nova.
    await expect(page.getByText('Treino concluído.', { exact: true })).toHaveCount(0);
    // Abre a comemoração ("Mandou bem!", F4): 4 no servidor + este = o 5º. A lista do dia volta pela seta "Voltar".
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/concluido\?data=2026-10-19$/);
    await expect(page.getByText('Esse é o seu 5º treino', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    // Topo e rodapé mostram o mesmo estado.
    await expect(page.getByText('Treino concluído', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Fiz tudo · 52 min')).toHaveCount(2);
    await expect(botoesConcluir(page)).toHaveCount(0);
    await expect(botoesRevisar(page)).toHaveCount(0);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.conclusoes[0]).toMatchObject({
      planoVersaoId: VERSAO, sessaoUid: 'sx', data: '2026-10-19', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3120,
      comentario: 'Treino puxado, mas deu.',
    });
    // Nada estoura a largura da tela (390 px inclusive).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Reabrir é o mesmo registro, sem resultado nem duração.
    await page.getByRole('button', { name: 'Reabrir o treino' }).first().click();
    await expect(page.getByText('Treino reaberto.')).toBeVisible();
    // Reaberto com tudo ainda marcado: volta o "Revisar e concluir treino".
    await expect(botoesRevisar(page)).toHaveCount(2);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(2);
    expect(api.conclusoes[1]).toMatchObject({ id: api.conclusoes[0].id, concluida: false, resultado: null, duracaoSegundos: null });

    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('duração abaixo de 10 min: menos de 1 min não salva, pergunta, "Ajustar duração" leva ao campo e "Manter" salva', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1);
  await expect(serie(page, 1)).toBeChecked();
  // Uma série só: não há como estimar, o campo vem vazio e o aluno digita (0 min).
  await botoesConcluir(page).last().click();
  await expect(page).toHaveURL(SALVAR);
  await expect(minutos(page)).toHaveValue('');
  await minutos(page).fill('0');

  // Abaixo de 1 minuto nem pergunta: o servidor recusaria, então o erro fica no campo e nada é enviado.
  await confirmar(page).click();
  await expect(page.getByText('Ajuste a duração: o mínimo é 1 minuto.')).toBeVisible();
  await expect(minutos(page)).toBeFocused();
  await expect(perguntaCurta(page)).toHaveCount(0);

  // 5 minutos: pergunta; "Ajustar duração" fecha e leva ao campo.
  await minutos(page).fill('5');
  await expect(page.getByText('Ajuste a duração: o mínimo é 1 minuto.')).toHaveCount(0);
  await confirmar(page).click();
  await expect(perguntaCurta(page).getByText('Esse treino durou menos de 10 minutos. Quer ajustar a duração?')).toBeVisible();
  await perguntaCurta(page).getByRole('button', { name: 'Ajustar duração' }).click();
  await expect(perguntaCurta(page)).toHaveCount(0);
  await expect(minutos(page)).toBeFocused();

  // "Manter": salva.
  await confirmar(page).click();
  await perguntaCurta(page).getByRole('button', { name: 'Manter' }).click();
  await expect(page).toHaveURL(CONCLUIDO);
  // Selo único (21/12): a contagem das séries no lugar do "Fiz em parte" solto.
  await expect(page.getByText('Fiz em parte · 1 de 3 séries', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Duração: 5 min', { exact: true })).toBeVisible();
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.conclusoes[0]).toMatchObject({ concluida: true, resultado: 'PARCIAL', duracaoSegundos: 300, comentario: null });

  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('comentário passa de 1.000 caracteres só até o limite e nunca aparece no console', async ({ page }) => {
  const api = await abrir(page);
  await marcarUmaSerie(page);
  await page.goto(LISTA);
  const texto = `Comentario-ficticio-${'x'.repeat(981)}`;
  expect(texto).toHaveLength(1001);
  await botoesConcluir(page).first().click();
  // Uma série só não dá para estimar: o campo vem vazio (sem duração) e não pergunta nada.
  await expect(minutos(page)).toHaveValue('');
  await expect(opcao(page, 'Fiz em parte')).toHaveAttribute('aria-checked', 'true');
  await comentario(page).fill(texto);
  await expect(comentario(page)).toHaveValue(texto.slice(0, 1000));
  await expect(page.getByText('1.000/1.000')).toBeVisible();
  await confirmar(page).click();
  await expect(page).toHaveURL(CONCLUIDO);
  // Selo único (21/12): a contagem das séries no lugar do "Fiz em parte" solto.
  await expect(page.getByText('Fiz em parte · 1 de 3 séries', { exact: true }).first()).toBeVisible();
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.conclusoes[0].comentario).toHaveLength(1000);
  expect(api.conclusoes[0].duracaoSegundos).toBeNull();
  expect(api.mensagens.filter((m) => m.includes('Comentario-ficticio'))).toEqual([]);

  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('link antigo com data futura abre hoje e permite começar o treino', async ({ page }) => {
  const api = await abrir(page);
  await page.goto('/aluno/sessao/sx?data=2026-10-21');
  await expect(page.getByRole('button', { name: /19\/10, hoje, aberta agora/ })).toBeVisible();
  await expect(page.getByText(/Você poderá concluir este treino/)).toHaveCount(0);
  // Abriu em hoje: o treino pode ser concluído (a data futura nunca é oferecida).
  await expect(botoesConcluir(page).first()).toBeVisible();
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-21');
  await expect(page.getByText('Você poderá concluir este treino a partir de 21/10/2026.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lista do dia' })).toBeVisible();
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet a conclusão fica no aparelho e o selo mostra o que falta enviar', async ({ page }) => {
  const api = await abrir(page, { post: 'semInternet' });
  await marcarUmaSerie(page);
  await page.goto(LISTA);
  await botoesConcluir(page).first().click();
  await minutos(page).fill('45');
  await confirmar(page).click();
  await expect(page).toHaveURL(CONCLUIDO);
  // Selo único (21/12): a contagem das séries no lugar do "Fiz em parte" solto.
  await expect(page.getByText('Fiz em parte · 1 de 3 séries', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Duração: 45 min', { exact: true })).toBeVisible();
  // O selo da sincronização não aparece na execução (Salvar e comemoração): fica na lista do dia.
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByText(/1 salvo\(s\) no aparelho|1 aguardando envio/)).toBeVisible({ timeout: 15_000 });
  expect(api.conclusoes).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('conclusão recusada pelo servidor acende a falha no selo', async ({ page }) => {
  const api = await abrir(page, { post: 'recusa' });
  await marcarUmaSerie(page);
  await page.goto(LISTA);
  await botoesConcluir(page).first().click();
  await minutos(page).fill('30');
  await confirmar(page).click();
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  // A recusada não vale como concluída: a comemoração diz isso e, na lista, o botão volta com o selo da falha.
  await expect(page.getByText('Este treino não está concluído. Volte à lista do dia para concluir.')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Voltar à lista do dia' }).click();
  await expect(page.getByText('Falha ao enviar — tentar de novo')).toBeVisible({ timeout: 15_000 });
  await expect(botoesConcluir(page)).toHaveCount(2);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('503 RETORNO_INDISPONIVEL no envio: volta ao estado de chave desligada, sem falha, e a conclusão segue quando a chave volta', async ({ page }) => {
  const api = await abrir(page, { post: 'indisponivel' });
  const posts = () => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === ROTA);
  const leituras = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === ROTA).length;
  await marcarUmaSerie(page);
  await page.goto(LISTA);
  await botoesConcluir(page).first().click();
  await minutos(page).fill('45');
  await comentario(page).fill('Comentario-ficticio-do-503');
  await confirmar(page).click();

  // O POST é feito uma vez e a tela volta ao que era com a chave desligada: botão antigo, nada de concluído.
  await expect.poll(() => posts().length, { timeout: 15_000 }).toBe(1);
  await expect(page.getByText('Este treino não está concluído. Volte à lista do dia para concluir.')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Voltar à lista do dia' }).click();
  // Com a 1ª série marcada (D1), o principal da lista é "Continuar" em vez de "Começar treino".
  await expect(page.getByRole('button', { name: /^Continuar: / })).toBeVisible();
  await expect(botoesConcluir(page)).toHaveCount(0);
  await expect(page.getByText('Treino concluído')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Reabrir o treino' })).toHaveCount(0);
  await expect(page.getByText(/Fiz em parte|Fiz tudo/)).toHaveCount(0);
  // Nada de falha: nem no selo, nem na Conta (o aviso de "Sair" também não conta a conclusão).
  await expect(page.getByText(/Falha ao enviar|aguardando envio/)).toHaveCount(0);
  const aposOErro = leituras();

  // Pela navegação do app (sem recarregar a página, que reabriria a sessão): na Conta, "Sincronizado" e, sem nada para
  // enviar, nem "Sincronizar agora" (04/12: o botão só aparece com pendência ou falha).
  await page.getByRole('link', { name: 'Conta', exact: true }).click();
  await expect(page.getByTestId('secao-app').getByText('Sincronizado', { exact: true })).toBeVisible();
  await expect(page.getByText(/Conclusão do treino,/)).toHaveCount(0);
  await expect(page.getByText(/Falha ao enviar|aguardando envio|com falha/)).toHaveCount(0);
  await expect(page.getByText('Tentar de novo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sincronizar agora' })).toHaveCount(0);
  // Sem segunda chamada: nem o envio nem a leitura das conclusões do servidor.
  expect(posts()).toHaveLength(1);
  expect(leituras()).toBe(aposOErro);

  // A chave volta (o /eu traz `retornoHabilitado: true` ao reabrir a sessão) e o servidor passa a aceitar.
  api.estado.post = 'aceita';
  await page.goto(LISTA);
  await expect.poll(() => posts().length, { timeout: 15_000 }).toBe(2);
  expect(posts()[1].corpo).toMatchObject({ registros: [{ id: api.conclusoes[0].id, concluida: true, resultado: 'PARCIAL', duracaoSegundos: 2700 }] });
  expect(api.conclusoes[1].id).toBe(api.conclusoes[0].id);
  await expect(page.getByText('Treino concluído', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Falha ao enviar/)).toHaveCount(0);
  expect(api.mensagens.filter((m) => m.includes('Comentario-ficticio'))).toEqual([]);

  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem série marcada não conclui: o botão da lista e o "Salvar treino" ficam desabilitados com o motivo, nada é enviado', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(LISTA);
  await expect(botoesConcluir(page).first()).toBeDisabled();
  await expect(page.getByText('Marque pelo menos uma série', { exact: true }).first()).toBeVisible();
  // Pelo endereço direto do "Salvar treino" também não sai: o botão de salvar fica desabilitado com o mesmo motivo.
  await page.goto('/aluno/sessao/sx/salvar?data=2026-10-19');
  await naTelaDeSalvar(page);
  await expect(confirmar(page)).toBeDisabled();
  await expect(page.getByText('Marque pelo menos uma série', { exact: true })).toBeVisible();
  // Marcada uma, libera.
  await marcarUmaSerie(page);
  await page.goto(LISTA);
  await expect(botoesConcluir(page).first()).toBeEnabled();
  expect(api.conclusoes).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});
