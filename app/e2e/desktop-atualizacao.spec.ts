import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { VARIACOES_DE_CARREGAMENTO } from '../src/abertura/medidas';
import type { EstadoAtualizacao } from '../src/desktop/estadoDaAtualizacao';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Atualização do aplicativo desktop com o Tauri simulado: a janela de início, a seta da barra de cima, a faixa, a tela Sobre e
 * o bloqueio da edição, com os eventos do Rust emitidos pelo teste. `CAPTURAS=<pasta>` grava as telas. Só dados fictícios.
 */
const NOTAS = '- O editor de dieta guarda o rascunho mais rápido\n- A lista de alunos abre com menos espera\n- Correção no PDF do treino com nome longo';
const BASE: EstadoAtualizacao = { fase: 'ociosa', versaoAtual: '0.1.0', canal: 'estavel', instalarAoSair: false };
const PRONTA: EstadoAtualizacao = { ...BASE, fase: 'pronta', novaVersao: '0.2.0', notas: NOTAS };

interface Chamada { comando: string; args?: Record<string, unknown> }
interface JanelaFalsa {
  tauriFalso: { estado: EstadoAtualizacao; chamadas: Chamada[]; saidas: string[][]; emitir: (evento: string, payload: unknown) => void };
}

interface Opcoes { largura?: number; escuro?: boolean; bancoMaisNovo?: boolean; caminho?: string; estado?: EstadoAtualizacao }

async function abrir(page: Page, { largura = 1280, escuro = false, bancoMaisNovo = false, caminho = '/treinador/alunos/novo', estado = BASE }: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: 800 });
  const api = await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR });
  const login = (api['POST /auth/refresh'] as { corpo: unknown }).corpo;
  await page.addInitScript(({ login: sessaoFalsa, estado: inicial, preferencias, maisNovo }) => {
    const retornos = new Map<number, (r: unknown) => void>();
    const ouvintes = new Map<string, number[]>();
    const kv = new Map<string, string>(preferencias);
    const chamadas: Chamada[] = [];
    let proximo = 1;
    const falso = {
      estado: inicial,
      chamadas,
      saidas: [] as string[][],
      emitir: (evento: string, payload: unknown) => {
        for (const id of ouvintes.get(evento) ?? []) retornos.get(id)?.({ event: evento, id, payload });
      },
    };
    const mudar = (parte: Partial<EstadoAtualizacao>) => {
      falso.estado = { ...falso.estado, ...parte };
      falso.emitir('overtraining:atualizacao-estado', falso.estado);
      return falso.estado;
    };
    const fila = { pendentes: 0, sincronizando: 0, conflitos: 0, erros: 0, estadoGeral: 'sincronizado' };
    const invocar = async (comando: string, args?: Record<string, unknown>): Promise<unknown> => {
      chamadas.push({ comando, args });
      switch (comando) {
        case 'plugin:event|listen': {
          const evento = args?.event as string;
          ouvintes.set(evento, [...(ouvintes.get(evento) ?? []), args?.handler as number]);
          return proximo++;
        }
        case 'sessao_renovar': return { situacao: 'renovada', sessao: sessaoFalsa };
        case 'sessao_requisicao_api': {
          const e = args?.entrada as { caminho: string; metodo: string; corpoJson?: unknown };
          const r = await fetch(`/api${e.caminho}`, {
            method: e.metodo,
            headers: { 'Content-Type': 'application/json' },
            body: e.corpoJson === undefined ? undefined : JSON.stringify(e.corpoJson),
          });
          const texto = await r.text();
          return { status: r.status, ok: r.ok, corpoJson: texto ? JSON.parse(texto) : undefined, sessaoEncerrada: false, trocaDeUsuario: false };
        }
        case 'obter_info_ambiente':
          return { versaoApp: '0.1.0', sistemaOperacional: 'windows', arquitetura: 'x86_64', ambiente: 'producao', urlApi: '', emDesenvolvimento: false };
        case 'banco_abrir_conta':
          if (maisNovo) throw { codigo: 'BANCO_MAIS_NOVO', mensagem: 'Banco de uma versão mais nova.' };
          return { ambiente: 'producao', computadorCompartilhado: false, versaoEsquema: 1, resumoFila: fila };
        case 'banco_kv_ler': return kv.get(args?.chave as string) ?? null;
        case 'banco_kv_gravar': kv.set(args?.chave as string, args?.valor as string); return null;
        case 'banco_kv_listar_chaves': return [...kv.keys()];
        case 'banco_fila_listar': case 'banco_rascunho_listar': return [];
        case 'banco_fila_resumo': case 'banco_fila_atualizar_estado': return fila;
        case 'adquirir_lock_edicao': return { adquirido: true, janelaDona: 'main' };
        case 'atualizacao_adiar': return mudar({ fase: falso.estado.novaVersao ? 'pronta' : 'ociosa', erro: undefined, adiadaPor: undefined });
        case 'atualizacao_instalar_ao_sair': return mudar({ instalarAoSair: args?.ligado as boolean });
        case 'atualizacao_definir_canal': return mudar({ canal: args?.canal as 'piloto' });
        case 'atualizacao_estado': case 'atualizacao_verificar': case 'atualizacao_instalar_agora': return falso.estado;
        case 'sistema_encerrar_app': return falso.saidas.shift() ?? [];
        default: return null;
      }
    };
    Object.assign(window, {
      tauriFalso: falso,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        invoke: invocar,
        transformCallback: (f: (r: unknown) => void) => { retornos.set(proximo, f); return proximo++; },
        unregisterCallback: (id: number) => retornos.delete(id),
      },
    });
  }, {
    login,
    estado,
    maisNovo: bancoMaisNovo,
    preferencias: [[`treinos:${TREINADOR.id}:preferencias`, JSON.stringify({ tema: escuro ? 'ESCURO' : 'CLARO' })]] as [string, string][],
  });
  if (escuro) await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  const simulada = await simularApi(page, { ...api, 'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } } });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect.poll(async () => (await comandos(page)).includes('atualizacao_estado')).toBe(true);
  return simulada;
}

const comandos = (page: Page) => page.evaluate(() => (window as unknown as JanelaFalsa).tauriFalso.chamadas.map((c) => c.comando));
const respostas = (page: Page) => page.evaluate(() => (window as unknown as JanelaFalsa).tauriFalso.chamadas
  .filter((c) => c.comando === 'atualizacao_janela_pronta').map((c) => c.args?.pendencias));

const emitir = (page: Page, estado: EstadoAtualizacao) => page.evaluate((e) => {
  const falso = (window as unknown as JanelaFalsa).tauriFalso;
  falso.estado = e;
  falso.emitir('overtraining:atualizacao-estado', e);
}, estado);
const pedirPreparo = (page: Page) => page.evaluate(() => (window as unknown as JanelaFalsa).tauriFalso.emitir('overtraining:atualizacao-preparar', null));

const foto = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` });
};

const faixa = (page: Page) => page.getByTestId('faixa-atualizacao-desktop');
const seta = (page: Page) => page.getByTestId('seta-atualizacao');
const painel = (page: Page) => page.getByRole('dialog', { name: 'Versão 0.2.0 pronta' });
const bloqueio = (page: Page) => page.getByTestId('bloqueio-atualizacao-desktop');
const abrirSobre = async (page: Page) => {
  await page.getByTestId('barra-menu-opcoes').click();
  await page.getByTestId('menu-principal-desktop').getByText('Sobre e diagnóstico').click();
  await expect(page.getByRole('dialog', { name: 'Sobre o Overtraining Desktop' })).toBeVisible();
};

for (const largura of [1280, 390]) {
  for (const escuro of [false, true]) {
    const sufixo = `${largura}-${escuro ? 'escuro' : 'claro'}`;
    test(`faixa: calada com a versão pronta; falhas e versão mínima (${sufixo})`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { largura, escuro });
      await expect(faixa(page)).toHaveCount(0);

      await emitir(page, PRONTA);
      await expect(seta(page)).toBeVisible();
      await expect(faixa(page)).toHaveCount(0);

      await emitir(page, { ...PRONTA, adiadaPor: ['Overtraining — Dieta', 'Overtraining — Treino'] });
      await expect(faixa(page)).toContainText('Salve ou feche o que está aberto em: Dieta e Treino.');
      await foto(page, `faixa-adiada-${sufixo}`);
      // A janela tem mínimo de 1024 px; em 390 confere só que as ações da faixa quebram a linha em vez de sair da tela.
      const instalar = (await page.getByTestId('faixa-instalar').boundingBox())!;
      expect(instalar.x + instalar.width).toBeLessThanOrEqual(largura);

      await emitir(page, { ...BASE, erro: { codigo: 'ATUALIZACAO_NAO_CONCLUIDA' } });
      await expect(faixa(page)).toContainText('A última atualização não terminou.');
      await foto(page, `faixa-nao-concluida-${sufixo}`);

      await emitir(page, { ...BASE, versaoMinima: '0.2.0' });
      await expect(faixa(page)).toContainText('ficou antiga demais');
      await expect(faixa(page).getByRole('button', { name: /Depois|Dispensar/ })).toHaveCount(0);
      await foto(page, `faixa-versao-minima-${sufixo}`);
      expect(errosDaPagina).toEqual([]);
    });

    test(`Sobre: download, pronta com novidades, falha e piloto (${sufixo})`, async ({ page }) => {
      await abrir(page, { largura, escuro });
      await abrirSobre(page);
      await emitir(page, { ...BASE, fase: 'baixando', novaVersao: '0.2.0', progresso: { baixado: 3_500_000, total: 8_700_000 } });
      await expect(page.getByTestId('sobre-mensagem-atualizacao')).toHaveText('Baixando a versão 0.2.0: 3,3 de 8,3 MB');
      await expect(page.getByRole('progressbar', { name: 'Download da atualização' })).toBeVisible();
      await foto(page, `sobre-baixando-${sufixo}`);

      await emitir(page, PRONTA);
      await expect(page.getByTestId('sobre-novidades')).toBeVisible();
      await page.getByTestId('sobre-instalar-atualizacao').scrollIntoViewIfNeeded();
      await foto(page, `sobre-pronta-${sufixo}`);

      await emitir(page, { ...PRONTA, erro: { codigo: 'BACKUP_FALHOU' } });
      await expect(page.getByTestId('sobre-falha-atualizacao')).toContainText('Libere espaço em disco');
      await expect(page.getByText('BACKUP_FALHOU')).toHaveCount(0);
      await foto(page, `sobre-falha-${sufixo}`);

      await page.getByTestId('toggle-canal-piloto').scrollIntoViewIfNeeded();
      await page.getByTestId('toggle-canal-piloto').click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await foto(page, `sobre-piloto-${sufixo}`);
      // O Esc é da confirmação: a tela Sobre continua aberta e o canal não muda.
      await page.keyboard.press('Escape');
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: 'Sobre o Overtraining Desktop' })).toBeVisible();
      expect(await comandos(page)).not.toContain('atualizacao_definir_canal');
    });

    test(`bloqueio: prende a edição e solta ao adiar (${sufixo})`, async ({ page }) => {
      await abrir(page, { largura, escuro });
      await emitir(page, PRONTA);
      const nome = page.getByRole('textbox').first();
      await nome.focus();
      await emitir(page, { ...PRONTA, fase: 'preparando' });
      await pedirPreparo(page);
      await expect(bloqueio(page)).toBeVisible();
      await expect.poll(() => respostas(page)).toEqual([0]);
      await foto(page, `preparando-${sufixo}`);

      // Digitar e os atalhos do app não chegam à tela de trás.
      await page.keyboard.type('abc');
      await page.keyboard.press('Control+t');
      await expect(nome).toHaveValue('');
      await page.getByTestId('bloqueio-adiar').focus();
      await page.keyboard.press('Enter');
      await expect(bloqueio(page)).toHaveCount(0);
      await expect(nome).toBeFocused();

      await emitir(page, { ...PRONTA, fase: 'instalando' });
      await expect(bloqueio(page)).toContainText('Instalando a versão nova');
      await expect(page.getByTestId('bloqueio-adiar')).toHaveCount(0);
      // Depois de começar a instalar, nem dois Esc soltam a tela.
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(bloqueio(page)).toBeVisible();
      await foto(page, `instalando-${sufixo}`);
    });
  }
}

test('alteração não salva na tela conta como pendência e continua no campo', async ({ page }) => {
  await abrir(page);
  const nome = page.getByRole('textbox').first();
  await nome.fill('Aluno Fictício');
  await emitir(page, { ...PRONTA, fase: 'preparando' });
  await pedirPreparo(page);
  await expect.poll(async () => (await respostas(page)).length).toBe(1);
  expect(Number((await respostas(page))[0])).toBeGreaterThan(0);
  await emitir(page, { ...PRONTA, adiadaPor: ['Overtraining'] });
  await expect(faixa(page)).toContainText('há alterações não salvas nesta janela');
  await expect(nome).toHaveValue('Aluno Fictício');
});

test('instalar pela tela Sobre: adiar com Esc fecha só o bloqueio', async ({ page }) => {
  await abrir(page);
  await emitir(page, PRONTA);
  await abrirSobre(page);
  await page.getByTestId('sobre-instalar-atualizacao').click();
  await expect.poll(async () => (await comandos(page)).includes('atualizacao_instalar_agora')).toBe(true);
  await emitir(page, { ...PRONTA, fase: 'preparando' });
  await pedirPreparo(page);
  await expect(bloqueio(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bloqueio(page)).toHaveCount(0);
  const sobre = page.getByRole('dialog', { name: 'Sobre o Overtraining Desktop' });
  await expect(sobre).toBeVisible();
  await expect(page.getByTestId('sobre-instalar-atualizacao')).toBeFocused();
});

test('"Sair": com outra janela pendente diz quais sem perguntar; só com esta, pergunta', async ({ page }) => {
  await abrir(page);
  const nome = page.getByRole('textbox').first();
  await nome.fill('Aluno Fictício');
  const sair = async (...saidas: string[][]) => {
    await page.evaluate((s) => { (window as unknown as JanelaFalsa).tauriFalso.saidas = s; }, saidas);
    await page.getByTestId('barra-menu-opcoes').click();
    await page.getByTestId('menu-principal-desktop').getByText('Sair do Overtraining').click();
  };
  const pergunta = page.getByRole('alertdialog');

  await sair(['Overtraining', 'Overtraining — Dieta']);
  await expect(faixa(page)).toContainText('Nada foi fechado. Há alterações não salvas em: janela principal e Dieta.');
  await expect(faixa(page).getByRole('button', { name: 'Procurar atualização' })).toHaveCount(0);
  await expect(pergunta).toHaveCount(0);
  await foto(page, 'faixa-saida-impedida-1280-claro');
  await faixa(page).getByRole('button', { name: 'Dispensar' }).click();
  await expect(faixa(page)).toHaveCount(0);
  // A saída segurada não gasta a guarda do "voltar".
  await page.goBack();
  await expect(pergunta).toBeVisible();
  await pergunta.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(nome).toHaveValue('Aluno Fictício');

  await sair(['Overtraining'], []);
  await expect(pergunta).toBeVisible();
  await pergunta.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect.poll(async () => (await comandos(page)).filter((c) => c === 'sistema_encerrar_app').length).toBe(3);
});

test('painel dividido: o que foi digitado lá dentro segura a atualização', async ({ page }) => {
  // O painel é um iframe do próprio app, que a CSP da web barra. No Desktop vale a dele, que o deixa: os documentos saem com ela.
  const csp = (JSON.parse(readFileSync(join(__dirname, '../../desktop/src-tauri/tauri.conf.json'), 'utf8')) as { app: { security: { csp: string } } }).app.security.csp;
  await page.route((url) => url.hostname === 'localhost', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const resposta = await route.fetch();
    await route.fulfill({ response: resposta, headers: { ...resposta.headers(), 'content-security-policy': csp } });
  });
  await abrir(page);
  await page.getByTestId('barra-split-view').click();
  const painel = page.frameLocator('iframe[title^="Painel secundário"]');
  await expect.poll(() => page.locator('iframe').count()).toBe(1);
  await page.locator('iframe').evaluate((f) => { (f as HTMLIFrameElement).src = '/treinador/alunos/novo?ovt_painel=1'; });
  await painel.getByRole('textbox').first().fill('Aluno Fictício');
  await pedirPreparo(page);
  await expect.poll(async () => Number((await respostas(page))[0] ?? 0)).toBeGreaterThan(0);
});

test('"Sair" demorando mostra "Fechando…"; a tela quebrada continua respondendo ao Rust', async ({ page }) => {
  await abrir(page);
  const sair = (evento: string, payload: unknown) => page.evaluate(([e, p]) => (window as unknown as JanelaFalsa).tauriFalso.emitir(e as string, p), [evento, payload]);
  await sair('overtraining:saida-fechando', true);
  await expect(faixa(page)).toContainText('Fechando…');
  await expect(faixa(page).getByRole('button')).toHaveCount(0);
  await foto(page, 'faixa-fechando-1280-claro');
  await sair('overtraining:saida-fechando', false);
  await expect(faixa(page)).toHaveCount(0);

  // Resposta fora do formato derruba a tela no limite de erro.
  await page.route('**/api/alunos**', (rota) => rota.fulfill({ json: {} }));
  await page.getByRole('link', { name: 'Alunos' }).first().click();
  await expect(page.getByTestId('error-boundary-desktop')).toBeVisible();
  await sair('overtraining:saida-preparar', null);
  await expect.poll(async () => (await respostas(page)).length).toBe(1);
});

test('banco de uma versão mais nova: avisa e não abre os dados guardados', async ({ page }) => {
  await abrir(page, { bancoMaisNovo: true });
  await expect(faixa(page)).toContainText('Nada foi apagado');
  await expect(faixa(page).getByRole('button', { name: 'Procurar atualização' })).toBeVisible();
  await foto(page, 'faixa-banco-mais-novo-1280-claro');
});

test('piloto confirmado troca o canal; "Instalar ao sair" pela seta guarda e o painel passa a dizer', async ({ page }) => {
  await abrir(page);
  await emitir(page, PRONTA);
  await seta(page).click();
  await painel(page).getByRole('button', { name: 'Instalar ao sair' }).click();
  await expect(painel(page)).toHaveCount(0);
  await expect(seta(page)).toBeFocused();
  await seta(page).click();
  await expect(painel(page)).toContainText('Entra quando você sair do Overtraining.');
  await expect(painel(page).getByRole('button', { name: 'Instalar ao sair' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await abrirSobre(page);
  await expect(page.getByTestId('sobre-mensagem-atualizacao')).toContainText('Entra quando você sair');
  await page.getByTestId('toggle-canal-piloto').click();
  await page.getByRole('alertdialog').getByRole('button').last().click();
  await expect.poll(async () => (await comandos(page)).includes('atualizacao_definir_canal')).toBe(true);
});

for (const escuro of [false, true]) {
  const sufixo = escuro ? 'escuro' : 'claro';
  test(`seta: baixando, pronta, painel e novidades pelo teclado (${sufixo})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { escuro });
    const baixando = page.getByTestId('seta-baixando');
    await expect(baixando).toHaveCount(0);
    await expect(seta(page)).toHaveCount(0);

    await emitir(page, { ...BASE, fase: 'baixando', novaVersao: '0.2.0', progresso: { baixado: 3_500_000, total: 8_700_000 } });
    await expect(page.getByRole('progressbar', { name: 'Baixando a versão 0.2.0' })).toHaveAttribute('aria-valuenow', '40');
    await expect(faixa(page)).toHaveCount(0);
    await baixando.hover();
    await expect(page.getByText('Baixando a versão 0.2.0: 3,3 de 8,3 MB')).toBeVisible();
    await foto(page, `seta-baixando-${sufixo}`);

    await emitir(page, PRONTA);
    await expect(baixando).toHaveCount(0);
    // Foi o que o leitor de tela anunciou.
    await expect(page.getByRole('status').filter({ hasText: 'Versão 0.2.0 pronta para instalar.' })).toHaveCount(1);
    await seta(page).focus();
    await expect(page.getByTestId('dica-da-seta')).toHaveText('Versão 0.2.0 pronta para instalar');
    await foto(page, `seta-pronta-${sufixo}`);

    await page.keyboard.press('Enter');
    await expect(painel(page)).toBeFocused();
    await expect(seta(page)).toHaveAttribute('aria-expanded', 'true');
    await foto(page, `seta-painel-${sufixo}`);
    await page.keyboard.press('Escape');
    await expect(painel(page)).toHaveCount(0);
    await expect(seta(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(painel(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('seta-instalar')).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const novidades = page.getByRole('dialog', { name: 'Novidades da versão 0.2.0' });
    await expect(novidades).toContainText('Correção no PDF do treino');
    await foto(page, `novidades-${sufixo}`);
    await page.keyboard.press('Escape');
    await expect(novidades).toHaveCount(0);

    await seta(page).click();
    await page.getByRole('heading', { level: 1 }).first().click();
    await expect(painel(page)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('seta: "Reiniciar e atualizar" segue o preparo de sempre e devolve o foco à seta ao adiar', async ({ page }) => {
  await abrir(page);
  await emitir(page, PRONTA);
  await seta(page).click();
  await page.getByTestId('seta-instalar').click();
  await expect(painel(page)).toHaveCount(0);
  await expect.poll(async () => (await comandos(page)).includes('atualizacao_instalar_agora')).toBe(true);
  await emitir(page, { ...PRONTA, fase: 'preparando' });
  await pedirPreparo(page);
  await expect(bloqueio(page)).toBeVisible();
  await page.getByTestId('bloqueio-adiar').click();
  await expect(bloqueio(page)).toHaveCount(0);
  await expect(seta(page)).toBeFocused();
});

// 585 px é a janela mínima (1024) com o zoom do app no máximo (175%).
for (const largura of [1024, 585]) {
  test(`seta: em ${largura} px cabe inteira e não empurra os botões da janela`, async ({ page }) => {
    await abrir(page, { largura });
    const fechar = page.getByTestId('janela-btn-fechar');
    const antes = await fechar.boundingBox();
    expect(antes!.x + antes!.width).toBeLessThanOrEqual(largura);
    await emitir(page, PRONTA);
    await expect(seta(page)).toBeInViewport({ ratio: 1 });
    expect(await fechar.boundingBox()).toEqual(antes);
    const s = (await seta(page).boundingBox())!;
    const pilula = (await page.getByTestId('barra-sync-pill').boundingBox())!;
    expect(s.width).toBeGreaterThanOrEqual(24);
    expect(s.x + s.width).toBeLessThanOrEqual(pilula.x);
    await seta(page).click();
    await expect(painel(page)).toBeInViewport({ ratio: 1 });
    await foto(page, `seta-painel-${largura}`);
  });
}

test.describe('janela de início', () => {
  type EstadoDoInicio = EstadoAtualizacao & { abrindo?: boolean };

  /** `variacao`: o carregamento sorteado na primeira abertura (0 = base ... 4 = contador). */
  async function abrirInicio(page: Page, estado: EstadoDoInicio, variacao = 1) {
    await page.setViewportSize({ width: 300, height: 340 });
    await page.addInitScript((sorteio) => { Math.random = () => sorteio; }, (variacao + 0.5) / VARIACOES_DE_CARREGAMENTO.length);
    await page.clock.install();
    await page.addInitScript((inicial) => {
      const chamadas: Chamada[] = [];
      let receber: ((e: unknown) => void) | undefined;
      Object.assign(window, {
        tauriFalso: { estado: inicial, chamadas, saidas: [], emitir: (_: string, payload: unknown) => receber?.({ payload }) },
        __TAURI_INTERNALS__: {
          invoke: async (comando: string, args?: Record<string, unknown>) => {
            chamadas.push({ comando, args });
            return comando === 'atualizacao_estado' ? inicial : 1;
          },
          transformCallback: (f: (e: unknown) => void) => { receber = f; return 1; },
        },
      });
    }, estado);
    await page.goto('/inicio-desktop.html');
    await expect.poll(async () => (await comandos(page)).includes('atualizacao_estado')).toBe(true);
  }
  const situacao = (page: Page) => page.getByRole('status');
  const abrirAgora = (page: Page) => page.getByRole('button', { name: 'Abrir agora' });

  test('procura, baixa, instala e abre, com o "Abrir agora" só no download lento', async ({ page }) => {
    await abrirInicio(page, { ...BASE, fase: 'verificando' });
    await expect(situacao(page)).toHaveText('Procurando atualizações…');
    await foto(page, 'inicio-procurando');

    const baixando: EstadoAtualizacao = { ...BASE, fase: 'baixando', novaVersao: '0.2.0' };
    await emitir(page, { ...baixando, progresso: { baixado: 0 } });
    await expect(situacao(page)).toHaveText('Baixando a versão 0.2.0…');
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await emitir(page, { ...baixando, progresso: { baixado: 6_400_000, total: 10_000_000 } });
    await expect(page.getByRole('progressbar', { name: 'Download da atualização' })).toHaveAttribute('aria-valuenow', '64');
    await expect(page.getByText('64%')).toBeVisible();
    await expect(abrirAgora(page)).toHaveCount(0);
    await foto(page, 'inicio-baixando');

    await page.clock.fastForward(5_000);
    await expect(abrirAgora(page)).toBeInViewport({ ratio: 1 });
    await foto(page, 'inicio-abrir-agora');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    expect(await comandos(page)).toContain('inicio_abrir_agora');

    await emitir(page, { ...PRONTA, fase: 'instalando' });
    await expect(situacao(page)).toHaveText('Instalando…');
    await expect(page.getByText('O app abre sozinho em seguida')).toBeVisible();
    await expect(abrirAgora(page)).toHaveCount(0);
    await foto(page, 'inicio-instalando');

    // Pediu para abrir no meio do download: o andamento que ainda chega não volta a tela para trás.
    await emitir(page, { ...baixando, progresso: { baixado: 7_000_000, total: 10_000_000 }, abrindo: true } as EstadoDoInicio);
    await expect(situacao(page)).toHaveText('Abrindo…');
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await foto(page, 'inicio-abrindo');
  });

  const carregamentosVisiveis = (page: Page) => page.locator('#carga > [data-v]:visible').evaluateAll((es) => [...new Set(es.map((e) => e.getAttribute('data-v')))]);

  for (const [variacao, nome] of VARIACOES_DE_CARREGAMENTO.entries()) {
    test(`carregamento ${nome}: só ele aparece, cabe na janela, e a barra do download o substitui`, async ({ page }) => {
      await abrirInicio(page, { ...BASE, fase: 'verificando' }, variacao);
      expect(await carregamentosVisiveis(page)).toEqual([String(variacao)]);
      for (const parte of await page.locator(`#carga > [data-v="${variacao}"]`).all()) await expect(parte).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
      await foto(page, `inicio-carregamento-${nome}`);
      // A capa nativa (desktop/src-tauri/src/capa.rs) só sai quando a página avisa que desenhou.
      await expect.poll(async () => (await comandos(page)).filter((c) => c === 'inicio_primeiro_desenho')).toHaveLength(1);

      await emitir(page, { ...BASE, fase: 'baixando', novaVersao: '0.2.0', progresso: { baixado: 1, total: 2 } });
      await expect(page.getByRole('progressbar')).toBeVisible();
      expect(await carregamentosVisiveis(page)).toEqual([]);
    });

    test(`movimento reduzido: ${nome} fica parado e visível`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrirInicio(page, BASE, variacao);
      expect(await carregamentosVisiveis(page)).toEqual([String(variacao)]);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });
  }

  test('cada abertura sorteia um carregamento diferente do anterior, com memória própria', async ({ page }) => {
    await abrirInicio(page, BASE, 0);
    const vistos = [(await carregamentosVisiveis(page))[0]];
    for (let i = 0; i < 6; i += 1) {
      await page.reload();
      await expect.poll(async () => (await comandos(page)).includes('atualizacao_estado')).toBe(true);
      vistos.push((await carregamentosVisiveis(page))[0]);
    }
    // Com o sorteio preso no mesmo número, só a regra de pular o anterior faz a escolha mudar.
    vistos.slice(1).forEach((v, i) => expect(v).not.toBe(vistos[i]));
    // A principal grava o sorteio dela noutra chave: não pode apagar o que a janelinha mostrou.
    expect(await page.evaluate(() => [localStorage.getItem('treinos:carregamento:janelinha'), localStorage.getItem('treinos:carregamento:ultimo')])).toEqual([vistos.at(-1), null]);
  });
});

test('Ctrl+F acha na tela, anda pelos resultados e fecha devolvendo o foco', async ({ page }) => {
  await abrir(page);
  const campoDaTela = page.getByRole('textbox').first();
  await campoDaTela.focus();
  await page.keyboard.press('Control+f');
  const busca = page.getByRole('textbox', { name: 'Buscar nesta tela' });
  await expect(busca).toBeFocused();
  await busca.fill('a');
  const barra = page.getByTestId('busca-na-tela');
  await expect(barra.getByText(/^1 de \d+$/)).toBeVisible();
  await busca.press('Enter');
  await expect(barra.getByText(/^2 de \d+$/)).toBeVisible();
  expect(await page.evaluate(() => (CSS as unknown as { highlights: Map<string, { size: number }> }).highlights.get('ovt-busca')?.size)).toBeGreaterThan(1);
  await busca.press('Escape');
  await expect(barra).toHaveCount(0);
  await expect(campoDaTela).toBeFocused();
});

test('o Início guarda a resposta e diz de quando é', async ({ page }) => {
  await abrir(page, { caminho: '/treinador' });
  await expect(page.getByText(/^Atualizado às \d{1,2}h\d{2}$/)).toBeVisible();
  await expect.poll(async () => page.evaluate(() => (window as unknown as JanelaFalsa).tauriFalso.chamadas
    .some((c) => c.comando === 'banco_kv_gravar' && String(c.args?.chave).startsWith('copia-inicio:')))).toBe(true);
});
