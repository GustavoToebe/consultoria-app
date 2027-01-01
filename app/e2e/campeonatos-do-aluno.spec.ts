import { expect, test, type Page, type Route } from '@playwright/test';

import type { Desafio, TentativaDoCampeonato } from '../src/api/comunidadeTipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, simularApi, type RespostasApi, voltaAInternet } from './api-falsa';

/** Campeonatos vistos pelo aluno (regras, inscrição, envio da marca com vídeo, decisão, placar e medalha), com a API e o bucket simulados. Só dados fictícios. */
const BUCKET = 'https://bucket.exemplo.invalid';
const REGRAS = 'Barra encosta no peito, pausa de um segundo e braços estendidos no fim.';
const SUPINO: Desafio = {
  id: 'c1', titulo: 'Supino de dezembro', descricao: REGRAS, premio: 'Uma camiseta do time.', empate: '', inicio: '2026-12-01', fim: '2026-12-31',
  sincronizaAte: '2027-01-01T03:00:00Z', podId: null, podNome: null, situacao: 'EM_ANDAMENTO', participantes: 3, participando: false, placar: [],
  premioEntregueEm: null, revisao: null, paraConferir: [], tipo: 'MARCA', podeParticipar: true, mostrarVideo: false, minhasTentativas: [],
  marca: { exercicioId: 'e1', exercicioNome: 'Supino reto com barra', criterio: 'CARGA', cargaDefinidaKg: null, tentativasMaximas: 3, placarEscondido: false, separaPorSexo: true },
};
const tentativa = (id: string, extra: Partial<TentativaDoCampeonato> = {}): TentativaDoCampeonato => ({
  id, situacao: 'AGUARDANDO', cargaKg: 60, repeticoes: 1, cargaValidadaKg: null, repeticoesValidadas: null, motivo: null, observacao: null,
  enviadaEm: '2026-12-10T18:00:00Z', decididaEm: null, temVideo: true, ...extra,
});
const DECIDIDAS = [
  tentativa('t1', { situacao: 'RECUSADA', cargaKg: 65, motivo: 'AMPLITUDE_INCOMPLETA', observacao: 'A barra não encostou no peito.' }),
  tentativa('t2', { situacao: 'VALIDADA', cargaValidadaKg: 62.5, repeticoesValidadas: 1 }),
];
const PLACAR: Desafio['placar'] = [
  { posicao: 1, nome: 'Beto Exemplo', treinos: 0, voce: false, cargaKg: 100, repeticoes: 1, categoria: 'MASCULINO', posicaoCategoria: 1, videoTentativaId: 't9' },
  { posicao: 2, nome: 'Aluna com um nome bem comprido de Exemplo', treinos: 0, voce: true, cargaKg: 62.5, repeticoes: 1, categoria: 'FEMININO', posicaoCategoria: 1 },
  { posicao: 2, nome: 'Bia Exemplo', treinos: 0, voce: false, cargaKg: 62.5, repeticoes: 1, categoria: 'FEMININO', posicaoCategoria: 1 },
];
const LARGURAS = [360, 390, 430, 1280, 1366, 1920, 2560, 3440];
const ALTURA = (largura: number) => (largura < 800 ? 844 : 900);

/** 22 s de silêncio (WAV) no lugar do vídeo: o navegador lê a duração pelo conteúdo, e o bucket é simulado. */
function arquivoDe(segundos: number): Buffer {
  const dados = Buffer.alloc(8000 * segundos, 128);
  const c = Buffer.alloc(44);
  c.write('RIFF', 0); c.writeUInt32LE(36 + dados.length, 4); c.write('WAVEfmt ', 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22);
  c.writeUInt32LE(8000, 24); c.writeUInt32LE(8000, 28); c.writeUInt16LE(1, 32); c.writeUInt16LE(8, 34); c.write('data', 36); c.writeUInt32LE(dados.length, 40);
  return Buffer.concat([c, dados]);
}
async function escolherVideo(page: Page, botao: string, segundos: number, tipo = 'video/mp4') {
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: botao }).click();
  await (await seletor).setFiles({ name: tipo === 'video/mp4' ? 'marca-ficticia.mp4' : 'marca-ficticia.webm', mimeType: tipo, buffer: arquivoDe(segundos) });
}

/** A API com estado: entrar, enviar e confirmar mudam a lista; `bucket` guarda os cabeçalhos do que subiu. */
async function montar(page: Page, inicial: Desafio[], extra: RespostasApi = {}, statusDoBucket: number[] = []) {
  const e = { lista: inicial, bucket: [] as Record<string, string>[] };
  const mudar = (parcial: Partial<Desafio>) => { e.lista = [{ ...e.lista[0], ...parcial }, ...e.lista.slice(1)]; };
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/comunidade/desafios': (_p, route) => json(route, e.lista),
    'PUT /aluno/comunidade/desafios/{id}/participacao': (_p, route) => { mudar({ participando: true }); return json(route, '', 204); },
    'DELETE /aluno/comunidade/desafios/{id}/participacao': (_p, route) => { mudar({ participando: false, minhasTentativas: [], placar: [] }); return json(route, '', 204); },
    'PUT /aluno/comunidade/desafios/{id}/video-publico': (p, route) => { mudar({ mostrarVideo: (p.corpo as { mostrar: boolean }).mostrar }); return json(route, '', 204); },
    'PUT /aluno/comunidade/desafios/{id}/tentativas/{t}': { corpo: { urlPut: `${BUCKET}/envio`, cabecalhos: {}, expiraEm: '2026-12-10T19:00:00Z' } },
    'POST /aluno/comunidade/desafios/{id}/tentativas/{t}/confirmar': (p, route) => {
      const envio = api.pedidos.filter((x) => x.metodo === 'PUT' && x.caminho.includes('/tentativas/')).at(-1)?.corpo as { cargaKg: number; repeticoes: number };
      const nova = tentativa(p.caminho.split('/')[6], { cargaKg: envio.cargaKg, repeticoes: envio.repeticoes });
      mudar({ minhasTentativas: [...(e.lista[0].minhasTentativas ?? []), nova] });
      return json(route, nova);
    },
    'DELETE /aluno/comunidade/desafios/{id}/tentativas/{t}': (p, route) => {
      mudar({ minhasTentativas: e.lista[0].minhasTentativas?.filter((t) => t.id !== p.caminho.split('/')[6]) });
      return json(route, '', 204);
    },
    'GET /aluno/comunidade/desafios/{id}/tentativas/{t}/link': { corpo: { url: `${BUCKET}/video.mp4`, expiraEm: '2026-12-10T19:00:00Z' } },
    ...extra,
  });
  // Depois do `simularApi`, que aborta todo pedido para fora da origem.
  await page.route(`${BUCKET}/**`, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    e.bucket.push(route.request().headers());
    return route.fulfill({ status: statusDoBucket.shift() ?? 200, headers: { 'access-control-allow-origin': '*' } });
  });
  const envios = () => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.includes('/tentativas/'));
  return { api, e, envios };
}
const abrir = (page: Page) => page.goto('/aluno/comunidade?aba=desafios');
const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

for (const largura of [390, 1280]) {
  test(`lê as regras, aceita, envia a marca com vídeo e acompanha a decisão (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: ALTURA(largura) });
    // Sem codificador de vídeo, o longo é recusado; o corte na web é do `cortar-video.spec`.
    await page.addInitScript(() => { Reflect.deleteProperty(window, 'VideoEncoder'); });
    const { api, e, envios } = await montar(page, [SUPINO]);
    await abrir(page);
    await expect(page.getByRole('tab', { name: 'Campeonatos' })).toBeVisible();
    await expect(page.getByLabel(`Regras: ${REGRAS}`)).toBeVisible();
    await expect(page.getByLabel(/^Envio do vídeo: Até 31\/12\/2026, 23:59 .* chega ao servidor/)).toBeVisible();
    await page.getByRole('button', { name: 'Participar' }).click();

    const inscricao = page.getByRole('dialog', { name: /Participar do campeonato/ });
    await expect(inscricao.getByText(REGRAS)).toBeVisible();
    await expect(inscricao.getByText(/O seu vídeo só a equipe vê/)).toBeVisible();
    await expect(inscricao.getByRole('button', { name: 'Participar' })).toBeDisabled();
    await inscricao.getByRole('checkbox', { name: 'Li e aceito as regras' }).click();
    await page.screenshot({ path: test.info().outputPath('inscricao.png') });
    await inscricao.getByRole('button', { name: 'Participar' }).click();
    await expect(inscricao).toHaveCount(0);
    expect(api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith('/participacao'))?.corpo).toEqual({ aceitouRegras: true });

    // Sem preencher, cada campo diz o que falta e o foco vai ao primeiro.
    await page.getByRole('button', { name: 'Enviar marca' }).click();
    const envio = page.getByRole('dialog', { name: /Enviar marca/ });
    await envio.getByRole('button', { name: 'Enviar marca' }).click();
    for (const falta of ['Informe a carga.', 'Informe as repetições.', 'Escolha o vídeo da tentativa.']) await expect(envio.getByText(falta)).toBeVisible();
    await expect(envio.getByLabel(/^Carga/)).toBeFocused();
    await page.screenshot({ path: test.info().outputPath('envio-erros.png') });
    expect(envios()).toHaveLength(0);

    await envio.getByLabel(/^Carga/).fill('70,5');
    await envio.getByLabel('Repetições').fill('1');
    // Longo e de outro formato são recusados com o motivo; o que vale entra, e dá para apagar e trocar antes de enviar.
    await escolherVideo(page, 'Escolher vídeo', 40);
    await expect(envio.getByText(/até 30 segundos/i).first()).toBeVisible();
    await expect(envio.getByRole('button', { name: 'Trocar vídeo' })).toHaveCount(0);
    await escolherVideo(page, 'Escolher vídeo', 5, 'video/webm');
    await expect(envio.getByText('Escolha um vídeo em MP4 ou MOV.')).toBeVisible();
    await escolherVideo(page, 'Escolher vídeo', 22);
    await expect(envio.getByText('Vídeo de 0:22')).toBeVisible();
    await envio.getByRole('button', { name: 'Apagar vídeo' }).click();
    await escolherVideo(page, 'Escolher vídeo', 10);
    await escolherVideo(page, 'Trocar vídeo', 21);
    await expect(envio.getByText('Vídeo de 0:21')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('envio-pronto.png') });
    await envio.getByRole('button', { name: 'Enviar marca' }).click();

    await expect(page.getByText('Aguardando validação')).toBeVisible();
    await expect(envio).toHaveCount(0);
    await expect(page.getByText('70,5 kg · 1 repetição')).toBeVisible();
    expect(envios()[0].corpo).toMatchObject({ cargaKg: 70.5, repeticoes: 1, video: { contentType: 'video/mp4', duracaoSegundos: 21 } });
    // O vídeo vai direto ao bucket, sem o token nem o cookie da API.
    expect(e.bucket).toHaveLength(1);
    expect(e.bucket[0].authorization ?? e.bucket[0].cookie).toBeUndefined();

    await page.getByRole('button', { name: /^Apagar tentativa/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar tentativa' }).click();
    await expect(page.getByText('Aguardando validação')).toHaveCount(0);

    // A equipe decidiu: motivo da recusa, a correção com os dois valores e o placar por categoria.
    e.lista = [{ ...e.lista[0], minhasTentativas: DECIDIDAS, placar: PLACAR }];
    await abrir(page);
    await expect(page.getByText('Motivo: Amplitude incompleta. A barra não encostou no peito.')).toBeVisible();
    await expect(page.getByText('A equipe corrigiu. Você tinha enviado 60 kg · 1 repetição.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Apagar tentativa/ })).toHaveCount(0);
    await expect(page.getByLabel(/^2º lugar, Aluna .* \(você\), 62,5 kg, 1 repetição$/)).toBeVisible();
    await page.setViewportSize({ width: largura, height: 2000 });
    await page.screenshot({ path: test.info().outputPath('decidida.png') });
    await page.setViewportSize({ width: largura, height: ALTURA(largura) });
    await page.getByRole('radio', { name: 'Feminino' }).click();
    await expect(page.getByLabel(/^1º lugar, Bia Exemplo/)).toBeVisible();
    await expect(page.getByLabel(/Beto Exemplo/)).toHaveCount(0);

    // Mostrar o vídeo nasce desligado e a escolha vai na hora.
    const mostrar = page.getByRole('switch', { name: 'Mostrar meu vídeo aos participantes' });
    await expect(mostrar).not.toBeChecked();
    await mostrar.click();
    await expect(mostrar).toBeChecked();
    await expect(page.getByText('Os participantes podem ver o seu vídeo.')).toBeVisible();

    await page.getByRole('button', { name: /^Sair do campeonato/ }).click();
    const sair = page.getByRole('alertdialog', { name: 'Sair do campeonato?' });
    await expect(sair).toContainText('ainda não decidiu são apagadas');
    await sair.getByRole('button', { name: 'Sair do campeonato' }).click();
    await expect(page.getByRole('button', { name: 'Participar' })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

// Sem o endereço do armazenamento no `connect-src` o envio não sai; sem ele no `media-src` o vídeo não toca (deploy-local/Caddyfile).
test('com a CSP ligada, o vídeo sobe direto ao bucket e toca de lá', async ({ page }) => {
  const violacoes: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violacoes.push(m.text()); });
  await page.setViewportSize({ width: 390, height: 844 });
  const { e } = await montar(page, [{ ...SUPINO, participando: true }]);
  const tocados: string[] = [];
  await page.route(`${BUCKET}/video.mp4`, (route) => {
    tocados.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'audio/wav', body: arquivoDe(2) });
  });
  await abrir(page);
  await page.getByRole('button', { name: 'Enviar marca' }).click();
  const envio = page.getByRole('dialog', { name: /Enviar marca/ });
  await envio.getByLabel(/^Carga/).fill('70');
  await envio.getByLabel('Repetições').fill('1');
  await escolherVideo(page, 'Escolher vídeo', 2);
  await expect(envio.getByText('Vídeo de 0:02')).toBeVisible();
  await envio.getByRole('button', { name: 'Enviar marca' }).click();
  await expect.poll(() => e.bucket.length + violacoes.length).toBeGreaterThan(0);
  expect(violacoes).toEqual([]);
  await expect(page.getByText('Aguardando validação')).toBeVisible();

  await page.getByRole('button', { name: /^Ver vídeo de/ }).click();
  const video = page.getByRole('dialog', { name: /Vídeo da marca/ }).locator('video');
  await expect.poll(() => tocados.length + violacoes.length).toBeGreaterThan(0);
  expect(violacoes).toEqual([]);
  await video.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  expect(violacoes).toEqual([]);
});

test('o bucket recusa: nada se perde e a mesma tentativa é reenviada; sem internet dá para preencher, não para enviar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { envios } = await montar(page, [{ ...SUPINO, participando: true }], {}, [503]);
  await abrir(page);
  await page.getByRole('button', { name: 'Enviar marca' }).click();
  const envio = page.getByRole('dialog', { name: /Enviar marca/ });
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(envio.getByText(/a marca só vai quando a internet voltar/)).toBeVisible();
  await expect(envio.getByRole('button', { name: 'Enviar marca' })).toBeDisabled();
  await envio.getByLabel(/^Carga/).fill('70');
  await envio.getByLabel('Repetições').fill('2');
  await escolherVideo(page, 'Escolher vídeo', 12);
  await expect(envio.getByText('Vídeo de 0:12')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sem-internet.png') });
  await envio.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(page.getByRole('button', { name: /^Sair do campeonato/ })).toBeDisabled();
  await page.context().setOffline(false);
  await voltaAInternet(page); // o NetInfo ouve `connection`, que o `setOffline` nem sempre avisa na volta

  await page.getByRole('button', { name: 'Enviar marca' }).click();
  await expect(envio.getByLabel(/^Carga/)).toHaveValue('70');
  await expect(envio.getByText('Vídeo de 0:12')).toBeVisible();
  await envio.getByRole('button', { name: 'Enviar marca' }).click();
  await expect(envio.getByText(/O vídeo não chegou ao servidor. O que você preencheu continua aqui/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('falha-do-envio.png') });
  await envio.getByRole('button', { name: 'Enviar marca' }).click();
  await expect(page.getByText('Aguardando validação')).toBeVisible();
  expect(envios()).toHaveLength(2);
  expect(envios()[0].caminho).toBe(envios()[1].caminho);
});

/** Rascunhos do envio no aparelho (`offline/depositoDeRascunhos.web`). */
const guardadosNoAparelho = (page: Page) => page.evaluate(() => new Promise<number>((resolver, rejeitar) => {
  const pedido = indexedDB.open('treinos-campeonato');
  pedido.onupgradeneeded = () => pedido.result.createObjectStore('rascunhos');
  pedido.onerror = () => rejeitar(pedido.error);
  pedido.onsuccess = () => {
    const contagem = pedido.result.transaction('rascunhos').objectStore('rascunhos').count();
    contagem.onsuccess = () => { pedido.result.close(); resolver(contagem.result); };
  };
}));

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1366, 'CLARO'], [1366, 'ESCURO']] as const) {
  test(`fechar o app sem internet e voltar mantém o rascunho; "Descartar" e "Sair" apagam (${largura}, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: ALTURA(largura) });
    await page.addInitScript(({ id, t }) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), { id: ALUNO.id, t: tema });
    await montar(page, [{ ...SUPINO, participando: true, placar: PLACAR }]);
    // Sem rede de verdade: nenhuma chamada da API responde e o navegador já abre dizendo que está sem internet.
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-sem-rede')) Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    });
    const daApi = (url: URL) => /^\/(api|actuator)\//.test(url.pathname);
    const cair = (route: Route) => route.abort('internetdisconnected');
    const envio = page.getByRole('dialog', { name: /Enviar marca/ });
    const preencher = async () => {
      await page.getByRole('button', { name: 'Enviar marca' }).click();
      await envio.getByLabel(/^Carga/).fill('70');
      await envio.getByLabel('Repetições').fill('2');
      await escolherVideo(page, 'Escolher vídeo', 12);
      await expect(envio.getByText('Vídeo de 0:12')).toBeVisible();
      await expect.poll(() => guardadosNoAparelho(page)).toBe(1);
    };
    await abrir(page);
    await preencher();

    await page.evaluate(() => sessionStorage.setItem('e2e-sem-rede', '1'));
    await page.route(daApi, cair);
    await page.goto('/aluno');
    await page.getByRole('link', { name: 'Comunidade' }).first().click();
    await page.getByRole('tab', { name: 'Campeonatos' }).click();
    await expect(page.getByText('Supino de dezembro')).toBeVisible();
    await page.getByRole('button', { name: 'Enviar marca' }).click();
    await expect(envio.getByLabel(/^Carga/)).toHaveValue('70');
    await expect(envio.getByLabel('Repetições')).toHaveValue('2');
    await expect(envio.getByText('Vídeo de 0:12')).toBeVisible();
    await expect(envio.getByRole('button', { name: 'Enviar marca' })).toBeDisabled();
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/item20-rascunho-sem-internet-${largura}-${tema.toLowerCase()}.png` });

    await envio.getByRole('button', { name: 'Descartar o que foi preenchido' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Descartar o que foi preenchido?' });
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/item20-descartar-${largura}-${tema.toLowerCase()}.png` });
    await pergunta.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect(envio).toHaveCount(0);
    await expect.poll(() => guardadosNoAparelho(page)).toBe(0);

    await page.evaluate(() => sessionStorage.removeItem('e2e-sem-rede'));
    await page.unroute(daApi, cair);
    await abrir(page);
    await preencher();
    await envio.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await page.getByRole('link', { name: 'Início', exact: true }).click();
    await page.getByRole('link', { name: 'Minha conta', exact: true }).click();
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sair', exact: true }).click();
    await expect.poll(() => guardadosNoAparelho(page)).toBe(0);
  });
}

test('o guardado só aparece com o servidor fora; "Descartar" que falha avisa; campeonato fora da lista leva o rascunho', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const lista = { status: 200, itens: [{ ...SUPINO, participando: true }] as Desafio[] };
  await montar(page, [], {
    'GET /aluno/comunidade/desafios': (_p, route) => {
      if (lista.status === 200) return json(route, lista.itens);
      const erro = erroApi(lista.status, 'Falha fictícia.', 'FALHA_FICTICIA');
      return json(route, erro.corpo, erro.status);
    },
  });
  const envio = page.getByRole('dialog', { name: /Enviar marca/ });
  await abrir(page);
  await page.getByRole('button', { name: 'Enviar marca' }).click();
  await envio.getByLabel(/^Carga/).fill('70');
  await envio.getByLabel('Repetições').fill('2');
  await expect.poll(() => guardadosNoAparelho(page)).toBe(1);

  // Recusa (acesso, contrato): o guardado não aparece no lugar da lista, e continua no aparelho.
  lista.status = 403;
  await abrir(page);
  await expect(page.getByText('Falha fictícia.')).toBeVisible();
  await expect(page.getByText('Supino de dezembro')).toHaveCount(0);
  expect(await guardadosNoAparelho(page)).toBe(1);

  lista.status = 500;
  await abrir(page);
  await expect(page.getByText('Supino de dezembro')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar marca' }).click();
  await expect(envio.getByLabel(/^Carga/)).toHaveValue('70');
  await page.evaluate(() => { IDBObjectStore.prototype.delete = () => { throw new DOMException('preso'); }; });
  await envio.getByRole('button', { name: 'Descartar o que foi preenchido' }).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Descartar o que foi preenchido?' });
  await pergunta.getByRole('button', { name: 'Descartar', exact: true }).click();
  await expect(pergunta.getByText('Não foi possível apagar deste aparelho. Tente de novo.')).toBeVisible();
  await expect(envio).toHaveCount(1);
  expect(await guardadosNoAparelho(page)).toBe(1);

  // Recarregar desfaz a troca do IndexedDB; a lista chega sem o campeonato.
  lista.status = 200;
  lista.itens = [];
  await abrir(page);
  await expect(page.getByText(/^Nenhum campeonato por enquanto/)).toBeVisible();
  await expect.poll(() => guardadosNoAparelho(page)).toBe(0);
});

test('o prazo acabou no meio do envio: a API diz por quê e a lista se atualiza', async ({ page }) => {
  const { e } = await montar(page, [{ ...SUPINO, participando: true }], {
    'PUT /aluno/comunidade/desafios/{id}/tentativas/{t}': (_p, route) => {
      e.lista = [{ ...e.lista[0], situacao: 'EM_VALIDACAO' }];
      const erro = erroApi(409, 'Os envios deste campeonato estão fechados.', 'CAMPEONATO_ENVIOS_FECHADOS');
      return json(route, erro.corpo, erro.status);
    },
  });
  await abrir(page);
  await page.getByRole('button', { name: 'Enviar marca' }).click();
  const envio = page.getByRole('dialog', { name: /Enviar marca/ });
  await envio.getByLabel(/^Carga/).fill('70');
  await envio.getByLabel('Repetições').fill('1');
  await escolherVideo(page, 'Escolher vídeo', 12);
  await expect(envio.getByText('Vídeo de 0:12')).toBeVisible();
  await envio.getByRole('button', { name: 'Enviar marca' }).click();
  await expect(envio.getByText('Os envios deste campeonato estão fechados.')).toBeVisible();
  await expect(envio.getByRole('button', { name: 'Enviar marca' })).toBeDisabled();
  await envio.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(page.getByText(/^Os envios fecharam\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar marca' })).toHaveCount(0);
});

test('vazio, erro da lista, quem não pode participar e placar escondido', async ({ page }) => {
  let vez = 0;
  const lista: Desafio[] = [];
  await montar(page, [], {
    'GET /aluno/comunidade/desafios': (_p, route) => {
      const erro = erroApi(500, 'Não foi possível concluir. Tente de novo.');
      return vez++ === 0 ? json(route, erro.corpo, erro.status) : json(route, lista);
    },
  });
  await abrir(page);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText(/^Nenhum campeonato por enquanto/)).toBeVisible();

  lista.push({ ...SUPINO, podeParticipar: false },
    { ...SUPINO, id: 'c2', titulo: 'Barra fixa', participando: true, marca: { ...SUPINO.marca!, criterio: 'REPETICOES', cargaDefinidaKg: 0, placarEscondido: true, separaPorSexo: false } });
  await abrir(page);
  // A regra é dita sem falar da idade de quem lê.
  await expect(page.getByText('Para participar, é preciso ter 18 anos ou mais e a data de nascimento no cadastro. Fale com seu treinador.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Participar' })).toHaveCount(0);
  await expect(page.getByText('As marcas aparecem para todos junto com o resultado.')).toBeVisible();
  // Peso do corpo: a carga não é pedida.
  await page.getByRole('button', { name: 'Enviar marca: Barra fixa' }).click();
  await expect(page.getByRole('dialog').getByLabel('Repetições')).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel(/^Carga/)).toHaveCount(0);
});

test('Constância segue como era: confirma e mostra os treinos no placar', async ({ page }) => {
  const constancia: Desafio = { ...SUPINO, tipo: 'CONSTANCIA', titulo: 'Constância de dezembro', empate: 'Sorteio.', marca: undefined, podeParticipar: undefined, mostrarVideo: undefined, minhasTentativas: undefined };
  const { api, e } = await montar(page, [constancia]);
  await abrir(page);
  await page.getByRole('button', { name: 'Participar' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Participar do campeonato?' });
  await expect(painel).toContainText('Nada de carga');
  e.lista = [{ ...constancia, placar: [{ posicao: 1, nome: 'Aluno', treinos: 4, voce: true }] }];
  await painel.getByRole('button', { name: 'Participar' }).click();
  await expect(page.getByLabel('1º lugar, Aluno (você), 4 treinos')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar marca' })).toHaveCount(0);
  expect(api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith('/participacao'))?.corpo).toEqual({});
});

test('o vídeo do colega é pedido só no toque e a medalha aparece no perfil', async ({ page }) => {
  const encerrado: Desafio = { ...SUPINO, situacao: 'ENCERRADO', participando: true, minhasTentativas: DECIDIDAS, placar: PLACAR };
  const { api } = await montar(page, [encerrado], {
    'GET /aluno/comunidade/perfis': { corpo: { itens: [{ autorId: ALUNO.id, nome: 'Aluno Teste', ehVoce: true, reservado: false, temFoto: false }], total: 1, pagina: 0, tamanho: 30, temMais: false } },
    'GET /aluno/comunidade/perfis/{id}': { corpo: { autorId: ALUNO.id, nome: 'Aluno Teste', ehVoce: true, reservado: false, treinosConcluidos: 8, conquistas: [], destaques: [], cor: 'AZUL', moldura: 'SIMPLES', temFoto: false,
      atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] }, recordes: [], medalhas: [{ titulo: 'Supino de dezembro', data: '2027-01-02', posicao: 1, categoria: 'FEMININO' }] } },
  });
  await abrir(page);
  await expect(page.getByText('Você ficou em 1º lugar no feminino e em 2º no geral. A medalha está no seu perfil da Comunidade.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Sair do campeonato/ })).toHaveCount(0);
  const links = () => api.pedidos.filter((p) => p.caminho.endsWith('/link')).map((p) => p.caminho);
  expect(links()).toEqual([]);
  await page.getByRole('button', { name: 'Ver vídeo de Beto Exemplo' }).click();
  await expect(page.getByRole('dialog', { name: /Vídeo da marca/ })).toBeVisible();
  await expect.poll(links).toEqual(['/aluno/comunidade/desafios/c1/tentativas/t9/link']);
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Colegas' }).click();
  await page.getByRole('button', { name: /Aluno Teste/ }).first().click();
  const perfil = page.getByRole('dialog', { name: 'Perfil na Comunidade' });
  await expect(perfil.getByText('1º lugar · Supino de dezembro')).toBeVisible();
  await perfil.getByText('Medalhas de campeonato').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('medalha.png') });
});

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`cabe em todas as larguras, tema ${tema}`, async ({ page }) => {
    await page.addInitScript(({ id, t }) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), { id: ALUNO.id, t: tema });
    await montar(page, [
      { ...SUPINO, participando: true, minhasTentativas: [...DECIDIDAS, tentativa('t3')], placar: PLACAR },
      { ...SUPINO, id: 'c2', titulo: 'Agachamento de dezembro', podeParticipar: false },
      { ...SUPINO, id: 'c3', titulo: 'Levantamento terra', situacao: 'ENCERRADO', participando: true, minhasTentativas: DECIDIDAS, placar: PLACAR },
    ]);
    await abrir(page);
    for (const largura of LARGURAS) {
      await page.setViewportSize({ width: largura, height: ALTURA(largura) });
      await expect(page.getByText('Levantamento terra')).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: test.info().outputPath(`lista-${tema.toLowerCase()}-${largura}.png`), fullPage: true });
    }
  });
}
