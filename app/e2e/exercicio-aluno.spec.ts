import { expect, test } from '@playwright/test';
import { abrirSerie, fixarHoje, linhaFechada, sessaoComTecnicas, sessaoDeAlunoComTreino } from './aluno';
import { json, simularApi } from './api-falsa';
import type { RegistroEnvio } from '../src/api/tipos';

for (const largura of [390, 1280]) test(`aluno: carga de trabalho editável, explicação e registro por etapa no Rest-pause e no Cluster (${largura}px)`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const enviados: RegistroEnvio[] = [];
  const { errosDaPagina, naoTratadas } = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessaoComTecnicas())),
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  const ultimo = (uid: string) => enviados.filter((r) => r.serieUid === uid).at(-1);
  await page.goto('/aluno/sessao/tecnicas/exemplo?data=2026-10-19');

  // Série inteira (WS): a carga da base do dia fica apagada dentro do campo, que continua vazio (D1, 25/11).
  const peso1 = page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
  await expect(peso1).toHaveValue('');
  await expect(peso1).toHaveAttribute('placeholder', '—');
  await page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true }).fill('40');
  await expect(peso1).toHaveValue('');
  await expect(peso1).toHaveAttribute('placeholder', '40'); // a sugestão fica apagada dentro do campo
  await expect(page.getByText(/até a falha/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Explicação de WS, série 1', exact: true }).click();
  await expect(page.getByRole('dialog').getByText(/Working set:/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Rest-pause: etapa inicial feita (liga a pausa antes do rest-pause), rest-pause não feito, concluir. Com a série 1
  // pendente, a 2 é uma linha fechada da sanfona (15/12): abre antes.
  await abrirSerie(page, 2);
  const concluir2 = page.getByRole('button', { name: 'Concluir a série 2', exact: true });
  await expect(concluir2).toBeDisabled();
  // O peso da etapa nasce vazio, com a sugestão ao lado (D17); digitado, o ✓ marca direto, sem o painel.
  await expect(page.getByRole('textbox', { name: 'Peso, etapa inicial da série 2, em quilos', exact: true })).toHaveValue('');
  await expect(page.getByLabel(/^Dica da etapa inicial da série 2: Sugestão: 40 kg/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Peso, etapa inicial da série 2, em quilos', exact: true }).fill('42');
  await page.getByRole('textbox', { name: 'Repetições feitas, etapa inicial da série 2', exact: true }).fill('8');
  const etapaInicial = page.getByRole('checkbox', { name: 'Etapa inicial feita, série 2', exact: true });
  const restPause = page.getByRole('checkbox', { name: 'Rest-pause feito, série 2', exact: true });
  const pular = page.getByRole('button', { name: 'Pular descanso', exact: true });
  const faltam = (segundos: number) => page.getByLabel(`${segundos} segundos restantes`, { exact: true });
  const passaram = (segundos: number) => page.clock.setFixedTime(new Date(`2026-10-19T12:00:${String(segundos).padStart(2, '0')}-03:00`));
  await etapaInicial.click();
  await expect(page.getByText('Pausa antes do rest-pause', { exact: false }).first()).toBeVisible();
  await expect(faltam(20)).toBeVisible();
  await expect(page.getByText('Feito até agora: 8 reps', { exact: true })).toBeVisible();
  await expect(page.getByText('Falta o rest-pause para concluir.', { exact: true })).toBeVisible();
  // Revisão de 15/12: a série com etapa parcial, recolhida, diz o andamento; abrir de novo devolve o cartão como estava.
  await abrirSerie(page, 1);
  // O foco do teclado vai para o cabeçalho da série que abriu (o botão que tinha o foco sumiu ao recolher).
  await expect(page.getByLabel('Série 1 aberta', { exact: true })).toBeFocused();
  await expect(linhaFechada(page, 2)).toHaveAccessibleName(/1 de 2 etapas feitas/);
  await abrirSerie(page, 2);
  await expect(page.getByLabel('Série 2 aberta', { exact: true })).toBeFocused();
  await expect(page.getByText('Falta o rest-pause para concluir.', { exact: true })).toBeVisible();
  // O peso dado na etapa inicial preenche o rest-pause, que ainda estava vazio.
  await expect(page.getByRole('textbox', { name: 'Peso, rest-pause da série 2, em quilos', exact: true })).toHaveValue('42');

  // Passam 5 s: editar as repetições, gravar e sincronizar não reiniciam a pausa (continua em 15 s).
  await passaram(5);
  await expect(faltam(15)).toBeVisible();
  await page.getByRole('textbox', { name: 'Repetições feitas, etapa inicial da série 2', exact: true }).fill('9');
  await expect.poll(() => ultimo('rest')?.etapas?.[0]?.repeticoes).toBe(9);
  await expect(faltam(15)).toBeVisible();
  await page.getByRole('textbox', { name: 'Repetições feitas, etapa inicial da série 2', exact: true }).fill('8');
  await expect.poll(() => ultimo('rest')?.etapas?.[0]?.repeticoes).toBe(8);
  await expect(faltam(15)).toBeVisible();

  // Marcar e desfazer o rest-pause (a última etapa, sem pausa própria) não inicia nem cancela a pausa da etapa inicial.
  await restPause.click();
  await expect(restPause).toBeChecked();
  await expect(faltam(15)).toBeVisible();
  await restPause.click();
  await expect(restPause).not.toBeChecked();
  await expect(faltam(15)).toBeVisible();

  // Desfazer a etapa que originou a pausa a cancela; marcar de novo inicia uma pausa nova (20 s a partir de agora).
  await etapaInicial.click();
  await expect(etapaInicial).not.toBeChecked();
  await expect(pular).toHaveCount(0);
  // Depois de recolher e reabrir a série (o cartão é remontado), o que estava digitado não sobrevive ao desfazer: digita de novo.
  await page.getByRole('textbox', { name: 'Peso, etapa inicial da série 2, em quilos', exact: true }).fill('42');
  await page.getByRole('textbox', { name: 'Repetições feitas, etapa inicial da série 2', exact: true }).fill('8');
  await etapaInicial.click();
  await expect(etapaInicial).toBeChecked();
  await expect(faltam(20)).toBeVisible();

  // "Pular" encerra só o cronômetro: a etapa continua marcada.
  await pular.click();
  await expect(pular).toHaveCount(0);
  await expect(etapaInicial).toBeChecked();
  await expect(page.getByText('Feito até agora: 8 reps', { exact: true })).toBeVisible();
  await expect.poll(() => ultimo('rest')?.etapas?.length).toBe(1);
  expect(ultimo('rest')).toMatchObject({ concluida: false, repeticoes: null, carga: 42, referenciaCarga: 40, referenciaOrigem: 'BASE_DO_DIA' });
  await page.getByRole('button', { name: 'Não fiz: rest-pause da série 2', exact: true }).click();
  await expect(concluir2).toBeEnabled();
  await concluir2.click();
  await expect(page.getByText('Série concluída.')).toBeVisible();
  await expect.poll(() => ultimo('rest')?.concluida).toBe(true);
  expect(ultimo('rest')).toMatchObject({
    repeticoes: 8, carga: 42,
    etapas: [{ posicao: 1, repeticoes: 8, carga: 42, situacao: 'FEITA' }, { posicao: 2, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' }],
  });

  // Cluster: o bloco 2 pede 90% da WS sobre a mesma referência (40 kg → 36 kg, só como sugestão); pausa só em respirações
  // não tem cronômetro. Os campos nascem vazios (D17). Concluída a 2, a sanfona volta à 1: abre a 3.
  await abrirSerie(page, 3);
  await expect(page.getByText(/^Meta 2 reps · 90% da WS/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Peso, bloco 1 da série 3, em quilos', exact: true })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Peso, bloco 2 da série 3, em quilos', exact: true })).toHaveValue('');
  await expect(page.getByLabel(/^Dica do bloco 2 da série 3: Sugestão: 36 kg/)).toBeVisible();
  await expect(page.getByRole('button', { name: /pausa.*série 3/i })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Repetições feitas, bloco 1 da série 3', exact: true }).fill('4');
  await page.getByRole('checkbox', { name: 'Bloco 1 feito, série 3', exact: true }).click();
  await page.getByRole('button', { name: 'Sim, 40 kg, série 3', exact: true }).click();
  await expect(page.getByText('Feito até agora: 4 de 6 reps', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Concluir a série 3', exact: true })).toBeDisabled();
  await page.getByText(/^Meta 2 reps · 90% da WS/).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('cluster-parcial.png') });
  await expect.poll(() => ultimo('cluster')?.etapas?.length).toBe(1);
  expect(ultimo('cluster')).toMatchObject({ concluida: false, repeticoes: null, referenciaCarga: 40 });
  expect(ultimo('cluster')?.etapas?.[0]).toMatchObject({ carga: 40, repeticoes: 4 });
  // O bloco 2 tem carga própria (90% da WS): é outra carga, com o seu primeiro ✓ (e o peso de 40 kg não o preenche).
  await page.getByRole('textbox', { name: 'Repetições feitas, bloco 2 da série 3', exact: true }).fill('2');
  await page.getByRole('checkbox', { name: 'Bloco 2 feito, série 3', exact: true }).click();
  await page.getByRole('button', { name: 'Sim, 36 kg, série 3', exact: true }).click();
  await page.getByRole('button', { name: 'Concluir a série 3', exact: true }).click();
  await expect(page.getByText('Feito: 6 de 6 reps', { exact: true })).toBeVisible();
  await expect.poll(() => ultimo('cluster')?.concluida).toBe(true);
  expect(ultimo('cluster')).toMatchObject({ repeticoes: 6, carga: null });
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});
