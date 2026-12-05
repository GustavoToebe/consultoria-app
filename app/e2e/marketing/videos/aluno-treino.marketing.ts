import { expect, test, type Locator, type Page } from '@playwright/test';

import { HOJE_DATA, prepararAlunoAurora } from '../seed-base-aurora';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';
import { rotasLucas, VERSAO_TREINO_ID } from './aluno-treino-dados';
import { as, fazerOResto, marcarSerie } from './aluno-treino-execucao';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: 'dark', contextOptions: { reducedMotion: 'reduce' } });

const DIA = `/aluno/sessao/sessao-a?data=${HOJE_DATA}`;
const SUPINO = `/aluno/sessao/sessao-a/ex-a1?data=${HOJE_DATA}`;
// Com a configuração ligada, o "Salvar treino" mostra a seção de foto e vídeo (vazia: nenhuma foto de pessoa).
const FOTOS_LIGADAS = { 'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } } };

/** Rola o contêiner até o alvo (sem animação), mais `deslocamento` px, e espera o layout assentar. */
async function rolarAte(alvo: Locator, bloco: ScrollLogicalPosition = 'start', deslocamento = 0): Promise<void> {
  await alvo.first().evaluate((el, [b, d]) => {
    el.scrollIntoView({ block: b as ScrollLogicalPosition, behavior: 'instant' });
    let pai = el.parentElement;
    while (pai && !(/(auto|scroll)/.test(getComputedStyle(pai).overflowY) && pai.scrollHeight > pai.clientHeight)) pai = pai.parentElement;
    if (pai) pai.scrollTop += d as number;
  }, [bloco, deslocamento] as const);
  await alvo.page().waitForTimeout(250);
}

/** Volta todo contêiner rolado ao topo. */
async function rolarAoTopo(page: Page): Promise<void> {
  await page.evaluate(() => { for (const e of Array.from(document.querySelectorAll('*'))) if (e.scrollTop > 0) e.scrollTop = 0; });
  await page.waitForTimeout(250);
}

/** O selo "N aguardando envio" entra no topo por ~2 s depois de cada ✓ e empurra a tela: espera o envio simulado. */
async function semPendencias(page: Page): Promise<void> {
  await expect(page.getByText(/aguardando envio/)).toHaveCount(0, { timeout: 20_000 });
}

const campoCarga = (page: Page, n: number) => page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
const campoReps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const caixaFeita = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const barraDescanso = (page: Page) => page.getByRole('timer', { name: 'Descanso' });
const resumoAoVivo = (page: Page) => [page.getByText('Duração', { exact: true }), page.getByRole('button', { name: 'Como o volume é contado' })];

test('A02 execução do treino', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const { rotas } = rotasLucas();
  const api = await prepararAlunoAurora(page, { aluno: 'lucas', rotasExtras: { ...rotas, ...FOTOS_LIGADAS } });
  const g = new GravadorFluxo(page, { id: 'A02', nomeCurto: 'execucao-do-treino', titulo: 'Execução do treino no celular', superficie: 'aluno', api });

  await page.goto(DIA);
  const comecar = page.getByRole('button', { name: 'Começar treino', exact: true });
  await comecar.waitFor();
  await g.quadro({ passo: 'treino-do-dia', descricao: 'Treino de segunda aberto no dia: cartão de hoje, exercícios e o botão Começar treino.', foco: comecar, toque: comecar });

  await comecar.click();
  const titulo = page.getByRole('heading', { name: 'Supino reto com barra', level: 1 });
  await titulo.waitFor();
  await page.clock.setFixedTime(as('18:24:19'));
  await g.quadro({ passo: 'exercicio-aberto', descricao: 'Primeiro exercício aberto; a duração do treino já começou a contar no topo.', foco: [titulo, page.getByRole('button', { name: /^Adicionar nota de / })] });

  // O cartão da carga de trabalho fica atrás do topo fixo; as séries 1 a 3 aparecem inteiras.
  await rolarAte(page.getByText(/^Carga de trabalho de hoje/), 'start', 70);
  await page.clock.setFixedTime(as('18:24:31'));
  await g.quadro({ passo: 'rolar-ate-as-series', descricao: 'Rolagem até as séries: a primeira é o aquecimento, com carga e repetições a digitar.', foco: [campoCarga(page, 1), caixaFeita(page, 1)], toque: campoCarga(page, 1) });

  await campoCarga(page, 1).click();
  await campoCarga(page, 1).fill('40');
  await page.clock.setFixedTime(as('18:24:35'));
  await g.quadro({ passo: 'carga-digitada', descricao: 'Carga do aquecimento digitada: 40 kg.', foco: campoCarga(page, 1), toque: campoReps(page, 1), digitado: '40' });

  await campoReps(page, 1).click();
  await campoReps(page, 1).fill('15');
  await page.clock.setFixedTime(as('18:24:38'));
  await g.quadro({ passo: 'repeticoes-digitadas', descricao: 'Repetições digitadas: 15. Falta só marcar a série.', foco: campoReps(page, 1), toque: caixaFeita(page, 1), digitado: '15' });

  // O descanso termina em "agora + duração": o relógio parado no ✓ define o fim, e cada quadro avança o relógio.
  await page.clock.setFixedTime(as('18:24:40'));
  await caixaFeita(page, 1).click();
  await expect(barraDescanso(page)).toBeVisible();
  await semPendencias(page);
  await g.quadro({ passo: 'descanso-comecando', descricao: 'Série marcada como feita: o descanso de 1:00 começa na barra de baixo e o resumo soma a série.', foco: barraDescanso(page) });

  await page.clock.setFixedTime(as('18:25:10'));
  await g.quadro({ passo: 'descanso-no-meio', descricao: 'Descanso no meio: faltam 30 segundos.', foco: barraDescanso(page) });

  await page.clock.setFixedTime(as('18:25:35'));
  await g.quadro({ passo: 'descanso-acabando', descricao: 'Descanso acabando: faltam 5 segundos.', foco: barraDescanso(page) });

  await page.clock.setFixedTime(as('18:25:41'));
  await expect(barraDescanso(page)).toHaveCount(0);
  await g.quadro({ passo: 'proxima-serie', descricao: 'Descanso acabou: a próxima série já traz a carga sugerida; falta digitar as repetições.', foco: [campoCarga(page, 2), caixaFeita(page, 2)], toque: campoReps(page, 2) });

  await campoReps(page, 2).click();
  await campoReps(page, 2).fill('5');
  if (!(await caixaFeita(page, 2).isEnabled())) await campoCarga(page, 2).fill('64');
  await page.clock.setFixedTime(as('18:25:47'));
  await g.quadro({ passo: 'repeticoes-da-proxima', descricao: 'Repetições da série de preparação digitadas: 5.', foco: campoReps(page, 2), toque: caixaFeita(page, 2), digitado: '5' });

  await page.clock.setFixedTime(as('18:25:50'));
  await caixaFeita(page, 2).click();
  await expect(caixaFeita(page, 2)).toBeChecked();
  await semPendencias(page);
  await rolarAoTopo(page);
  await page.clock.setFixedTime(as('18:25:56'));
  const nota = page.getByRole('button', { name: /^Adicionar nota de / });
  await g.quadro({ passo: 'resumo-ao-vivo', descricao: 'Resumo ao vivo no topo: duração, volume e séries feitas até aqui, com o descanso da segunda série correndo.', foco: resumoAoVivo(page), toque: nota });

  await nota.click();
  const campoNota = page.getByRole('textbox', { name: 'Adicione uma nota sobre este exercício' });
  await campoNota.waitFor();
  const textoNota = 'Pegada um dedo mais aberta, ombros firmes no banco.';
  await campoNota.fill(textoNota);
  // Sair do campo salva a nota; o envio simulado tira o selo "aguardando envio" antes da foto.
  await campoNota.blur();
  const notaSalva = page.getByText(textoNota, { exact: true });
  await notaSalva.waitFor();
  await semPendencias(page);
  await page.clock.setFixedTime(as('18:26:20'));
  await g.quadro({ passo: 'nota-do-exercicio', descricao: 'Nota do exercício escrita e salva ao sair do campo.', foco: notaSalva, digitado: textoNota });

  // Fora dos quadros: o resto do treino, exercício por exercício, com o relógio andando até 48 minutos.
  await fazerOResto(page, 'sessao-a', ['18:27:00', '18:38:00', '18:47:00', '18:55:00', '19:02:00', '19:07:00']);
  await page.clock.setFixedTime(as('19:12:40'));
  await page.goto(DIA);
  const revisar = page.getByRole('button', { name: 'Revisar e concluir treino', exact: true }).first();
  await revisar.waitFor();
  await semPendencias(page);
  await g.quadro({ passo: 'concluir-treino', descricao: 'Todos os exercícios feitos (o vídeo pula do Supino para o fim do treino): resumo de 48 minutos e o botão para revisar e concluir.', foco: [...resumoAoVivo(page), revisar], toque: revisar });

  await revisar.click();
  await page.getByRole('heading', { name: 'Salvar treino' }).waitFor();
  const comentario = page.getByRole('textbox', { name: /^Comentário/ });
  await rolarAte(page.getByText('Como foi o seu treino?', { exact: true }), 'center');
  await g.quadro({ passo: 'salvar-treino', descricao: 'Salvar treino: resumo com nome, duração, volume e séries, e o espaço para contar como foi.', foco: [page.getByText('Resumo', { exact: true }), page.getByText('19 de trabalho', { exact: true })], toque: comentario });

  await comentario.click();
  const textoComentario = 'Supino rendeu bem hoje, subi 2 kg em tudo.';
  await comentario.fill(textoComentario);
  await g.quadro({ passo: 'comentario-digitado', descricao: 'Comentário do treino digitado.', foco: comentario, digitado: textoComentario });

  const esforco = page.getByRole('slider', { name: /^Esforço da sessão/ });
  await rolarAte(esforco, 'center');
  // O toque do vídeo cai no ponto do 8 da faixa de 0 a 10; o valor entra pelo teclado, exato.
  const faixa = (await esforco.boundingBox())!;
  // Posição do 8 como o EscalaDeNota calcula: margem de 14 px (metade do botão de 28) em cada ponta.
  const x8 = faixa.x + 14 + 0.8 * (faixa.width - 28);
  const ponto8 = { x: x8 - 8, y: faixa.y + faixa.height / 2 - 8, largura: 16, altura: 16 };
  await g.quadro({ passo: 'rolar-ate-o-esforco', descricao: 'Rolagem até a nota de esforço e a seção de foto ou vídeo do treino.', foco: esforco, toque: ponto8 });

  await esforco.focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect(esforco).toHaveAttribute('aria-valuenow', '8');
  await g.quadro({ passo: 'esforco-marcado', descricao: 'Esforço da sessão marcado: 8.', foco: esforco });

  const salvar = page.getByRole('button', { name: 'Salvar treino', exact: true });
  await rolarAoTopo(page);
  await g.quadro({ passo: 'voltar-ao-topo', descricao: 'De volta ao topo para salvar o treino.', foco: salvar, toque: salvar });

  await salvar.click();
  const mandouBem = page.getByRole('heading', { name: 'Mandou bem!' });
  await mandouBem.waitFor();
  await semPendencias(page);
  await g.quadro({ passo: 'resumo-final', descricao: 'Treino concluído: número do treino, duração, volume e séries.', foco: [mandouBem, page.getByText(/^Esse é o seu/), page.getByText('48 min', { exact: true }).first()] });

  const cartao = page.locator('#cartao-do-treino');
  await rolarAte(cartao, 'center');
  await g.quadro({ passo: 'cartao-de-compartilhar', descricao: 'Cartão para compartilhar o treino, com a marca da consultoria.', foco: cartao });
  await g.paginaInteira();
  await g.finalizar();
});

test('A03 info do volume', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const { rotas } = rotasLucas();
  const api = await prepararAlunoAurora(page, {
    aluno: 'lucas',
    iniciosDeTreino: { [`${VERSAO_TREINO_ID}|sessao-a|${HOJE_DATA}`]: `${HOJE_DATA}T18:00:00-03:00` },
    rotasExtras: rotas,
  });
  const g = new GravadorFluxo(page, { id: 'A03', nomeCurto: 'info-do-volume', titulo: 'Como o volume é contado', superficie: 'aluno', api });

  await page.goto(SUPINO);
  await page.getByRole('heading', { name: 'Supino reto com barra', level: 1 }).waitFor();
  await marcarSerie(page, 1, 40, 15);
  await marcarSerie(page, 2, 64, 5);
  await rolarAoTopo(page);
  await semPendencias(page);
  const info = page.getByRole('button', { name: 'Como o volume é contado' });
  await g.quadro({ passo: 'info-fechado', descricao: 'Exercício com duas séries feitas; o ⓘ ao lado do resumo ao vivo, fechado.', foco: resumoAoVivo(page), toque: info });

  await info.click();
  // No celular o balão fica aberto até tocar fora; aqui o gravador tira o foco antes da foto, o que fecharia o balão.
  // Segura só esse primeiro "focusout" (não chega ao React) para a foto mostrar o que o aluno vê.
  await page.evaluate(() => window.addEventListener('focusout', (e) => e.stopImmediatePropagation(), { capture: true, once: true }));
  const balao = page.getByText(/^Volume = carga × repetições/).last();
  await balao.waitFor();
  await g.quadro({ passo: 'balao-aberto', descricao: 'Balão "Como o volume é contado" aberto.', foco: balao });
  await g.finalizar();
});

test('A04 outras datas', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const { rotas } = rotasLucas();
  const api = await prepararAlunoAurora(page, { aluno: 'lucas', rotasExtras: rotas });
  const g = new GravadorFluxo(page, { id: 'A04', nomeCurto: 'outras-datas', titulo: 'Outras datas no treino, na mobilidade e na água', superficie: 'aluno', api });

  await page.goto(DIA);
  const dia23 = page.getByRole('button', { name: /, 23\/11, com registro$/ });
  await dia23.waitFor();
  await rolarAte(page.getByText('Registrar em outro dia', { exact: true }), 'center');
  await g.quadro({ passo: 'fileira-no-treino', descricao: 'Treino de hoje rolado até "Outras datas": uma fileira de dias da mesma divisão, com ✓ nos que têm registro.', foco: [page.getByText('Registrar em outro dia', { exact: true }), dia23], toque: dia23 });

  await dia23.click();
  await expect(page).toHaveURL(/data=2026-11-23/);
  const aviso = page.getByText('Você está registrando o treino de 23/11/2026.', { exact: true });
  await aviso.waitFor();
  await g.quadro({ passo: 'outro-dia-selecionado', descricao: 'Dia 23/11 aberto: o cartão diz que o registro é desse dia e mostra o treino concluído; o chip 23/11 fica marcado.', foco: [aviso, page.getByRole('button', { name: /, 23\/11, com registro/ })] });

  await page.goto('/aluno/mobilidade');
  const mob = page.getByRole('radiogroup', { name: 'Dia da mobilidade' });
  await mob.waitFor();
  const abaDieta = page.getByText('Dieta', { exact: true }).last();
  await g.quadro({ passo: 'fileira-na-mobilidade', descricao: 'A mesma fileira na mobilidade: os dias do plano, com ✓ onde algo foi feito, e hoje marcado.', foco: mob, toque: abaDieta });

  await abaDieta.click();
  const agua = page.getByRole('radiogroup', { name: 'Dia da água' });
  await agua.waitFor();
  await g.quadro({ passo: 'fileira-na-agua', descricao: 'E na água do dia, na aba Dieta: a mesma fileira de dias, com ✓ nos dias com registro.', foco: [page.getByText('Água de hoje', { exact: true }), agua] });
  await g.finalizar();
});

test('A10 registros e cargas', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const { rotas } = rotasLucas();
  const api = await prepararAlunoAurora(page, { aluno: 'lucas', rotasExtras: rotas });
  const g = new GravadorFluxo(page, { id: 'A10', nomeCurto: 'registros-e-cargas', titulo: 'Registros e cargas por dia', superficie: 'aluno', api });

  await page.goto('/aluno/historico');
  const titulo = page.getByText('Registros e cargas', { exact: true }).first();
  await titulo.waitFor();
  const porDia = page.getByRole('tab', { name: 'Por dia' });
  await rolarAte(titulo, 'start', -16);
  await g.quadro({ passo: 'por-divisao', descricao: 'Histórico › Registros e cargas, na aba Por divisão: cada exercício com as últimas sessões.', foco: [titulo, page.getByRole('tab', { name: 'Por divisão' })], toque: porDia });

  await porDia.click();
  const semana = page.getByText(/^Semana de 23\/11 a 29\/11/).first();
  await semana.waitFor();
  const seg23 = page.getByRole('button', { name: /^segunda, 23\/11\/2026, Treino A/ });
  await g.quadro({ passo: 'semana-numa-linha', descricao: 'Aba Por dia: a semana com um treino por linha (dia, divisão e quantos exercícios).', foco: [semana, seg23], toque: seg23 });

  await seg23.click();
  await expect(seg23).toHaveAttribute('aria-expanded', 'true');
  await rolarAte(seg23, 'start', -16);
  await g.quadro({ passo: 'treino-aberto', descricao: 'Treino de 23/11 aberto ao tocar: os exercícios com as séries e cargas daquele dia.', foco: [seg23, page.getByText('Rosca direta com barra', { exact: true }).last()] });
  await g.finalizar();
});
