import { expect, test, type Page } from '@playwright/test';

import type { Tarefa } from '../src/api/tipos';
import type { AcaoDaMusica, MusicaDoPainel, PedidoDoPainel, PreferenciasDoPainel, ResumoDoPainel } from '../src/dominio/painelFlutuante';
import { hojeEmBrasilia } from '../src/dominio/agendaPresencial';
import { somarDias } from '../src/dominio/formatos';
import type { VisaoDoRelogio } from '../src/dominio/relogio';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { simularTauri } from './tauri-falso';

/**
 * Painel flutuante do app de computador (Tauri simulado). A janela de verdade (por cima, fora da barra de tarefas, posição,
 * bandeja) é do Rust e só se confere no Windows instalado. `CAPTURAS=<pasta>` grava as telas.
 */
const HOJE = hojeEmBrasilia();
const LONGO = 'Conferir com calma cada exercício trocado na última atualização antes de publicar o plano novo';
const PREFERENCIAS: PreferenciasDoPainel = { aberto: true, barra: false, fixado: true, oculto: false, musica: true };
const MUSICA: MusicaDoPainel = { titulo: 'Canção fictícia', artista: 'Banda Fictícia', programa: 'Spotify', tocando: true, podeAlternar: true, podeVoltar: false, podeAvancar: true };
const RELOGIO: VisaoDoRelogio = {
  hoje: HOJE, metaMinutos: 60, dias: {}, foco: null, temporizadores: [], alarmes: [],
  cronometro: { decorridoMs: 0, rodando: false, voltas: [] }, tocando: [], perdidos: [], avisos: [], naoGuardado: false, ordem: 1,
};
const RESUMO: ResumoDoPainel = {
  aparencia: null, hoje: HOJE, atualizadoEm: Date.now(), semConexao: false, paraRevisar: 3, naoLidas: 2, interessados: 1,
  compromissos: [{ id: 'c1', data: HOJE, hora: '23:59', titulo: 'Avaliação de Lucas Fictício', alunos: 1 }],
  tarefas: [
    { id: 't1', titulo: 'Revisar o treino antes da viagem', data: somarDias(HOJE, -1), hora: null, pessoa: { tipo: 'ALUNO', nome: 'Lucas Fictício' } },
    { id: 't2', titulo: 'Retornar o contato', data: HOJE, hora: '18:00', pessoa: null },
  ],
};

interface Falso {
  label: string; preferencias: PreferenciasDoPainel; resumo: ResumoDoPainel | null; relogio: VisaoDoRelogio | null;
  /** O que o Windows diria que está tocando; `recusar` = o programa não aceita o comando. */
  musica: MusicaDoPainel | null; recusar: boolean; acoes: AcaoDaMusica[];
  chamadas: string[]; pedidos: PedidoDoPainel[]; destinos: string[]; publicados: ResumoDoPainel[]; respostas: (string | null)[];
  falhar: number; demora: number; emitir: (evento: string, payload: unknown) => void;
}
type Janela = Window & {
  painelFalso: Falso;
  __TAURI_INTERNALS__: {
    metadata: { currentWindow: { label: string } };
    invoke: (c: string, a?: Record<string, unknown>) => Promise<unknown>;
    transformCallback: (f: (r: unknown) => void) => number;
  };
};
type Semente = Partial<Pick<Falso, 'label' | 'preferencias' | 'resumo' | 'relogio' | 'musica' | 'recusar' | 'falhar' | 'demora'>>;

async function simularPainel(page: Page, semente: Semente) {
  await page.addInitScript((s) => {
    const janela = window as unknown as Janela;
    const tauri = janela.__TAURI_INTERNALS__;
    if (!tauri) return;
    const ouvintes = new Map<string, ((e: unknown) => void)[]>();
    const callbacks = new Map<number, (e: unknown) => void>();
    const p: Falso = {
      label: 'painel', falhar: 0, demora: 0, musica: null, recusar: false, ...(s as Pick<Falso, 'preferencias' | 'resumo' | 'relogio'> & typeof s),
      chamadas: [], acoes: [], pedidos: [], destinos: [], publicados: [], respostas: [],
      emitir: (evento, payload) => { for (const f of ouvintes.get(evento) ?? []) f({ event: evento, id: 1, payload: structuredClone(payload) }); },
    };
    janela.painelFalso = p;
    tauri.metadata.currentWindow.label = p.label;
    const retrato = () => p.emitir('overtraining:painel', { preferencias: p.preferencias, resumo: p.resumo });
    const relogio = () => { p.relogio!.ordem += 1; p.emitir('overtraining:relogio', p.relogio); };
    const { invoke, transformCallback } = tauri;
    tauri.transformCallback = (f) => { const id = transformCallback(f); callbacks.set(id, f); return id; };
    tauri.invoke = async (comando, args) => {
      // A cópia do resumo sobrevive ao recarregar, como o banco cifrado ao fechar o programa.
      const chave = String(args?.chave ?? '');
      if (chave === 'copia-inicio:painel:resumo') {
        if (comando === 'banco_kv_gravar') localStorage.setItem(chave, String(args!.valor));
        if (comando === 'banco_kv_ler') return localStorage.getItem(chave);
      }
      if (comando === 'plugin:event|listen') {
        const evento = String(args!.event);
        ouvintes.set(evento, [...(ouvintes.get(evento) ?? []), callbacks.get(args!.handler as number)!]);
      }
      if (comando === 'janela_iniciar_arraste') return null;
      if (comando === 'relogio_abrir') return structuredClone(p.relogio);
      if (!/^(painel|musica)_/.test(comando) && !(comando === 'relogio_agir' && p.label === 'painel')) return invoke(comando, args);
      p.chamadas.push(comando);
      switch (comando) {
        case 'painel_ler': return structuredClone({ preferencias: p.preferencias, resumo: p.resumo, relogio: p.relogio });
        case 'musica_ler': return structuredClone(p.musica);
        case 'musica_agir': {
          const acao = args!.acao as AcaoDaMusica;
          p.acoes.push(acao);
          if (p.recusar) throw { codigo: 'PEDIDO_DO_PAINEL', mensagem: 'O programa não aceitou.' };
          if (acao === 'AVANCAR') p.musica = { ...p.musica!, titulo: 'Outra canção fictícia', podeVoltar: true };
          else p.musica!.tocando = acao === 'TOCAR';
          return null;
        }
        case 'painel_ajustar': p.preferencias = { ...p.preferencias, ...args }; retrato(); return null;
        case 'painel_publicar': p.publicados.push(structuredClone(args!.resumo) as ResumoDoPainel); return null;
        case 'painel_responder': p.respostas.push(args!.erro as string | null); return null;
        case 'painel_abrir_principal': p.destinos.push(String(args!.destino)); return null;
        case 'painel_pedir': {
          const pedido = args!.pedido as PedidoDoPainel;
          p.pedidos.push(structuredClone(pedido));
          await new Promise((r) => setTimeout(r, p.demora));
          if (p.falhar > 0) { p.falhar -= 1; throw { codigo: 'PEDIDO_DO_PAINEL', mensagem: 'Sem conexão. A tarefa não foi salva.' }; }
          const tarefas = p.resumo!.tarefas!;
          p.resumo = {
            ...p.resumo!,
            tarefas: pedido.tipo === 'CRIAR_TAREFA' ? [...tarefas, { id: `n${p.pedidos.length}`, titulo: pedido.titulo, data: null, hora: null, pessoa: null }]
              : pedido.tipo === 'CONCLUIR_TAREFA' ? tarefas.filter((t) => t.id !== pedido.id)
                : [...tarefas, { id: pedido.id, titulo: 'Reaberta', data: null, hora: null, pessoa: null }],
          };
          retrato();
          return null;
        }
        case 'relogio_agir': {
          const acao = args!.acao as { tipo: string; minutos?: number };
          const v = p.relogio!;
          if (acao.tipo === 'FOCO_INICIAR') v.foco = { fase: 'FOCO', contagem: { totalMs: acao.minutos! * 60_000, restanteMs: acao.minutos! * 60_000, rodando: true }, minutos: acao.minutos!, pausaMinutos: 5, tarefa: null };
          if (acao.tipo === 'FOCO_PAUSAR') v.foco!.contagem.rodando = false;
          if (acao.tipo === 'FOCO_RETOMAR') v.foco!.contagem.rodando = true;
          if (acao.tipo === 'FOCO_ENCERRAR') v.foco = null;
          relogio();
          return structuredClone(v);
        }
        default: return null;
      }
    };
  }, { preferencias: PREFERENCIAS, resumo: RESUMO, relogio: RELOGIO, ...semente });
}

/** A janela do painel, no tamanho dela. */
async function abrirPainel(page: Page, { tema = 'CLARO' as 'CLARO' | 'ESCURO', largura = 360, altura = 540, ...semente }: Semente & { tema?: 'CLARO' | 'ESCURO'; largura?: number; altura?: number } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  // Sem movimento: a captura não pega o sublinhado das abas no meio do caminho.
  await page.emulateMedia({ colorScheme: tema === 'CLARO' ? 'light' : 'dark', reducedMotion: 'reduce' });
  const api = await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR });
  await simularTauri(page, api, tema);
  await simularPainel(page, semente);
  const { errosDaPagina } = await simularApi(page, api);
  const chamadasDaApi: string[] = [];
  page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/')) chamadasDaApi.push(r.url()); });
  await page.goto('/');
  return { errosDaPagina, chamadasDaApi };
}

const foto = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/item32-painel-${nome}.png`, animations: 'disabled' });
};
const falso = <T,>(page: Page, ler: (p: Falso) => T) => page.evaluate(`(${ler.toString()})(window.painelFalso)`) as Promise<T>;
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const aba = (page: Page, nome: string) => page.getByRole('tab', { name: nome, exact: true });
const cabe = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
  && [...document.querySelectorAll('[role="button"], input')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1))).toBe(true);

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`Hoje, Tarefas e Foco no tamanho do painel (${tema})`, async ({ page }) => {
    const { errosDaPagina, chamadasDaApi } = await abrirPainel(page, { tema });
    await expect(page.getByRole('heading', { name: 'Próximos compromissos' })).toBeVisible();
    await expect(page.getByText('Avaliação de Lucas Fictício')).toBeVisible();
    await expect(page.getByText(/^Atualizado às \d\dh\d\d$/)).toBeVisible();
    await cabe(page);
    await foto(page, `hoje-${tema.toLowerCase()}`);
    await botao(page, 'Mensagens não lidas: 2').click();
    await expect.poll(() => falso(page, (p) => p.destinos)).toEqual(['MENSAGENS']);
    await aba(page, 'Tarefas').click();
    await expect(page.getByText('Lucas Fictício · ontem')).toBeVisible();
    await cabe(page);
    await foto(page, `tarefas-${tema.toLowerCase()}`);
    await aba(page, 'Foco').click();
    await foto(page, `foco-${tema.toLowerCase()}`);
    await botao(page, 'Começar 25 minutos de foco').click();
    await expect(page.getByLabel(/^Tempo restante: 2[45]:\d\d$/)).toBeVisible();
    await foto(page, `foco-contando-${tema.toLowerCase()}`);
    await botao(page, 'Pausar').click();
    await botao(page, 'Continuar').click();
    await botao(page, 'Encerrar').click();
    await expect(botao(page, 'Começar 25 minutos de foco')).toBeVisible();
    // A janela do painel não chama a API.
    expect(chamadasDaApi).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('o olho esconde nomes e títulos, também do leitor de tela', async ({ page }) => {
  await abrirPainel(page);
  await botao(page, 'Esconder nomes').click();
  await expect(botao(page, 'Mostrar nomes')).toBeVisible();
  const sem = async () => {
    const tudo = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' '));
    expect(tudo).not.toMatch(/Lucas|Revisar o treino|Retornar o contato/);
  };
  await sem();
  await foto(page, 'oculto-hoje');
  await aba(page, 'Tarefas').click();
  await expect(page.getByText('Aluno · ontem')).toBeVisible();
  await sem();
  await foto(page, 'oculto-tarefas');
});

test('sem sessão só pede para entrar', async ({ page }) => {
  const { errosDaPagina } = await abrirPainel(page, { resumo: null, relogio: null });
  await expect(page.getByText('Entre no Overtraining')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await foto(page, 'sem-sessao');
  expect(errosDaPagina).toEqual([]);
});

test('sem internet mostra o último resumo com a hora; listas vazias e textos longos cabem', async ({ page }) => {
  const ontem = Date.now() - 86_400_000;
  await abrirPainel(page, { resumo: { ...RESUMO, semConexao: true, atualizadoEm: ontem, compromissos: [], tarefas: [], paraRevisar: null, naoLidas: null, interessados: null } });
  await expect(page.getByText(/^Sem conexão · Atualizado em \d\d\/\d\d às \d\dh\d\d$/)).toBeVisible();
  await expect(page.getByText('Nada nos próximos 7 dias.')).toBeVisible();
  await expect(page.getByText('Para revisar')).toHaveCount(0);
  await foto(page, 'sem-conexao-vazio');
  await aba(page, 'Tarefas').click();
  await expect(page.getByText('Nenhuma tarefa aberta.')).toBeVisible();
  await falso(page, (p) => {
    const longo = 'Conferir com calma cada exercício trocado na última atualização antes de publicar o plano novo';
    p.resumo!.tarefas = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, titulo: longo, data: p.resumo!.hoje, hora: '18:00', pessoa: { tipo: 'ALUNO', nome: `${longo} ${longo}` } }));
    p.emitir('overtraining:painel', { preferencias: p.preferencias, resumo: p.resumo });
  });
  await expect(page.getByText(LONGO).first()).toBeVisible();
  await cabe(page);
  await foto(page, 'longos');
});

test('criar que falha guarda o texto e repete o mesmo pedido; Enter duas vezes cria uma; concluir e desfazer', async ({ page }) => {
  await abrirPainel(page, { falhar: 1, demora: 300 });
  await aba(page, 'Tarefas').click();
  const campo = page.getByRole('textbox', { name: 'Nova tarefa' });
  await campo.fill('Ligar para o contato novo');
  await campo.press('Enter');
  await campo.press('Enter');
  await expect(page.getByText('Sem conexão. A tarefa não foi salva.')).toBeVisible();
  await expect(campo).toHaveValue('Ligar para o contato novo');
  await foto(page, 'erro-ao-criar');
  await campo.press('Enter');
  await expect(campo).toHaveValue('');
  const pedidos = await falso(page, (p) => p.pedidos);
  expect(pedidos).toHaveLength(2);
  expect(pedidos[0]).toEqual(pedidos[1]);

  await page.getByRole('checkbox', { name: 'Concluir Retornar o contato' }).click();
  await expect(page.getByText('Tarefa concluída.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Concluir Retornar o contato' })).toHaveCount(0);
  await foto(page, 'concluida');
  // Desfazer que falha continua à mão.
  await page.evaluate(() => { (window as unknown as Janela).painelFalso.falhar = 1; });
  await botao(page, 'Desfazer').click();
  await expect(page.getByText('Sem conexão. A tarefa não foi salva.')).toBeVisible();
  await botao(page, 'Desfazer').click();
  await expect.poll(() => falso(page, (p) => p.pedidos.at(-1))).toEqual({ tipo: 'REABRIR_TAREFA', id: 't2' });
  await expect(page.getByRole('checkbox', { name: 'Concluir Reaberta' })).not.toBeChecked();
});

test('a barra fina mostra o tempo do que está contando', async ({ page }) => {
  await abrirPainel(page, {
    largura: 340, altura: 60, preferencias: { ...PREFERENCIAS, barra: true, musica: false },
    relogio: { ...RELOGIO, temporizadores: [{ id: 'a', nome: 'Descanso da Ana Fictícia', segundos: 300, contagem: { totalMs: 300_000, restanteMs: 300_000, rodando: true } }] },
  });
  await expect(page.getByText('Descanso da Ana Fictícia')).toBeVisible();
  await expect(page.getByText(/^0?[45]:\d\d$/)).toBeVisible();
  await cabe(page);
  await foto(page, 'barra');
  await falso(page, (p) => { p.preferencias.oculto = true; p.emitir('overtraining:painel', { preferencias: p.preferencias, resumo: p.resumo }); });
  await expect(page.getByText('Temporizador', { exact: true })).toBeVisible();
  await expect(page.getByText('Descanso da Ana Fictícia')).toHaveCount(0);
  await botao(page, 'Abrir o painel inteiro').click();
  await expect.poll(() => falso(page, (p) => p.preferencias.barra)).toBe(false);
});

const musicaNaTela = (page: Page) => page.getByRole('group', { name: 'Música' });

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`a música fica embaixo das abas: pausar, tocar e avançar (${tema})`, async ({ page }) => {
    const { errosDaPagina, chamadasDaApi } = await abrirPainel(page, { tema, musica: MUSICA });
    await expect(musicaNaTela(page)).toContainText('Canção fictícia');
    await expect(musicaNaTela(page)).toContainText('Spotify · Banda Fictícia');
    await expect(botao(page, 'Música anterior')).toBeDisabled();
    await cabe(page);
    await foto(page, `musica-${tema.toLowerCase()}`);
    await botao(page, 'Pausar a música').click();
    await botao(page, 'Tocar a música').click();
    await expect(botao(page, 'Pausar a música')).toBeVisible();
    await aba(page, 'Foco').click();
    await botao(page, 'Próxima música').click();
    await expect(musicaNaTela(page)).toContainText('Outra canção fictícia');
    await expect(botao(page, 'Música anterior')).toBeEnabled();
    expect(await falso(page, (p) => p.acoes)).toEqual(['PAUSAR', 'TOCAR', 'AVANCAR']);
    expect(chamadasDaApi).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('a música some sem nada tocando, volta sozinha, e desligada nem é lida', async ({ page }) => {
  await abrirPainel(page);
  await expect.poll(() => falso(page, (p) => p.chamadas)).toContain('musica_ler');
  await expect(musicaNaTela(page)).toHaveCount(0);
  await page.evaluate((m) => { (window as unknown as Janela).painelFalso.musica = m; }, MUSICA);
  await expect(musicaNaTela(page)).toBeVisible();
  // O olho é para dados de aluno: a música continua à mostra.
  await botao(page, 'Esconder nomes').click();
  await expect(musicaNaTela(page)).toContainText('Canção fictícia');
  await botao(page, 'Esconder a música').click();
  await expect(musicaNaTela(page)).toHaveCount(0);
  expect(await falso(page, (p) => p.preferencias.musica)).toBe(false);
  await falso(page, (p) => { p.chamadas = []; });
  await page.waitForTimeout(2_500);
  expect(await falso(page, (p) => p.chamadas)).not.toContain('musica_ler');
  await botao(page, 'Mostrar a música').click();
  await expect(musicaNaTela(page)).toBeVisible();
});

test('o programa que recusa o comando avisa no bloco; textos longos cabem na menor largura', async ({ page }) => {
  await abrirPainel(page, { largura: 320, altura: 400, recusar: true, musica: { ...MUSICA, titulo: `${LONGO} ${LONGO}`, artista: LONGO } });
  await expect(musicaNaTela(page)).toBeVisible();
  await cabe(page);
  await botao(page, 'Próxima música').click();
  await expect(musicaNaTela(page).getByText('O programa não aceitou.')).toBeVisible();
  await cabe(page);
  await foto(page, 'musica-recusa');
});

test('a música não é lida nem aparece com a sessão encerrada', async ({ page }) => {
  await abrirPainel(page, { resumo: null, relogio: null, musica: MUSICA });
  await expect(page.getByText('Entre no Overtraining')).toBeVisible();
  await expect(musicaNaTela(page)).toHaveCount(0);
  expect(await falso(page, (p) => p.chamadas)).not.toContain('musica_ler');
});

test('a barra fina leva o foco e a música, cada um com o seu pausar', async ({ page }) => {
  await abrirPainel(page, {
    largura: 600, altura: 60, preferencias: { ...PREFERENCIAS, barra: true }, musica: { ...MUSICA, titulo: LONGO },
    relogio: { ...RELOGIO, foco: { fase: 'FOCO', contagem: { totalMs: 1_500_000, restanteMs: 1_500_000, rodando: true }, minutos: 25, pausaMinutos: 5, tarefa: null } },
  });
  await expect(musicaNaTela(page)).toContainText(LONGO);
  await cabe(page);
  await foto(page, 'barra-musica');
  await botao(page, 'Pausar a música').click();
  await expect(botao(page, 'Tocar a música')).toBeVisible();
  await expect(botao(page, 'Pausar')).toBeVisible();
  await botao(page, 'Pausar').click();
  await expect(page.getByText('Foco em pausa')).toBeVisible();
  await foto(page, 'barra-musica-pausada');
});

// ---- A janela principal ----

const TAREFA: Tarefa = {
  id: 't1', titulo: 'Revisar o treino antes da viagem', observacao: 'Observação que não sai daqui', data: HOJE, hora: '18:00', repeticao: 'NUNCA', diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0,
};

const COMPROMISSO = {
  id: 'c1', responsavelId: TREINADOR.id, responsavelNome: 'Equipe', inicio: `${HOJE}T23:58:00-03:00`, fim: `${HOJE}T23:59:00-03:00`, data: HOJE, hora: '23:58', horaFim: '23:59',
  duracaoMinutos: 60, local: null, observacao: 'Observação que não sai daqui', cancelado: false, participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }],
  versao: 0, serieId: null, ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [], tipo: 'CONSULTA',
};

async function abrirPrincipal(page: Page, { largura = 1366, caminho = '/treinador/tarefas', desktop = true } = {}) {
  await page.setViewportSize({ width: largura, height: 800 });
  const api = await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER'] });
  if (desktop) {
    await simularTauri(page, api);
    await simularPainel(page, { label: 'main', resumo: null });
  }
  const { errosDaPagina } = await simularApi(page, {
    ...api, 'GET /tarefas': { corpo: [TAREFA] }, 'POST /tarefas': { corpo: { ...TAREFA, id: 't9' } }, 'GET /agenda/compromissos': { corpo: [COMPROMISSO] },
  });
  await page.goto(caminho);
  return { errosDaPagina };
}
const publicado = (page: Page) => falso(page, (p) => p.publicados.at(-1));

for (const largura of [390, 1366]) {
  test(`a principal publica o resumo sem observação e o botão abre o painel (${largura} px)`, async ({ page }) => {
    const { errosDaPagina } = await abrirPrincipal(page, { largura });
    await botao(page, 'Painel flutuante').click();
    await expect.poll(() => falso(page, (p) => p.chamadas)).toContain('painel_abrir');
    await expect.poll(async () => (await publicado(page))?.tarefas?.[0]?.titulo).toBe(TAREFA.titulo);
    await expect.poll(async () => (await publicado(page))?.compromissos?.[0]?.titulo).toBe('Ana Fictícia');
    expect(JSON.stringify(await publicado(page))).not.toContain('Observação');
    await foto(page, `botao-nas-tarefas-${largura}`);
    await page.goto('/treinador/foco');
    await expect(botao(page, 'Painel flutuante')).toBeVisible();
    await foto(page, `botao-no-foco-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('a principal atende o pedido e leva ao lugar, perguntando antes de perder o que foi escrito', async ({ page }) => {
  await abrirPrincipal(page);
  await expect.poll(async () => (await publicado(page))?.tarefas?.length).toBe(1);
  const criacao = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/tarefas'));
  await falso(page, (p) => p.emitir('overtraining:painel-pedido', { id: 7, pedido: { tipo: 'CRIAR_TAREFA', pedidoId: '6f1c2b4e-0000-4000-8000-000000000001', titulo: 'Do painel' } }));
  expect((await criacao).postDataJSON()).toMatchObject({ titulo: 'Do painel', pedidoId: '6f1c2b4e-0000-4000-8000-000000000001' });
  await expect.poll(() => falso(page, (p) => p.respostas)).toEqual([null]);

  // Com a folha aberta, a janela só vem à frente: nada do que foi escrito se perde.
  await botao(page, 'Mais opções da nova tarefa').click();
  await page.getByRole('textbox', { name: 'Título' }).fill('Escrito e não salvo');
  await falso(page, (p) => p.emitir('overtraining:painel-abrir', 'AGENDA'));
  await expect(page.getByRole('textbox', { name: 'Título' })).toHaveValue('Escrito e não salvo');
  await expect(page).toHaveURL(/\/treinador\/tarefas/);
});

test('o clique no painel leva ao lugar, perguntando antes de perder o que foi escrito', async ({ page }) => {
  await abrirPrincipal(page, { caminho: '/treinador/meus-dados' });
  const nome = page.getByRole('textbox', { name: 'Seu nome' });
  await nome.fill('Nome escrito e não salvo');
  await expect.poll(() => falso(page, (p) => p.chamadas)).toContain('painel_ler');
  await falso(page, (p) => p.emitir('overtraining:painel-abrir', 'AGENDA'));
  const pergunta = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
  await expect(pergunta).toBeVisible();
  await pergunta.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/agenda/);
});

test('a internet cai e volta com o painel aberto: "Sem conexão" aparece e some', async ({ page }) => {
  await page.clock.install();
  await abrirPrincipal(page);
  const situacao = async () => (await publicado(page))?.semConexao;
  await expect.poll(async () => (await publicado(page))?.tarefas?.length).toBe(1);
  await page.route(/\/api\/(tarefas|agenda)/, (rota) => rota.abort());
  await page.clock.fastForward('01:01');
  await expect.poll(situacao).toBe(true);
  await page.unroute(/\/api\/(tarefas|agenda)/);
  await page.clock.fastForward('01:01');
  await expect.poll(situacao).toBe(false);
});

test('fechado e aberto sem internet, o painel recebe o último resumo com a hora', async ({ page }) => {
  await abrirPrincipal(page);
  await expect.poll(() => page.evaluate(() => { const c = localStorage.getItem('copia-inicio:painel:resumo') ?? ''; return c.includes('Revisar o treino') && c.includes('Ana Fictícia'); })).toBe(true);
  await page.route(/\/api\/(tarefas|agenda)/, (rota) => rota.abort());
  await page.reload();
  await expect.poll(async () => { const r = await publicado(page); return r && [r.semConexao, !!r.atualizadoEm, r.tarefas?.[0]?.titulo]; })
    .toEqual([true, true, TAREFA.titulo]);
  expect((await publicado(page))?.compromissos?.[0]?.titulo).toBe('Ana Fictícia');
});

test('na web não há tela nem botão do painel', async ({ page }) => {
  await abrirPrincipal(page, { desktop: false });
  // Tarefas e Foco só existem no programa: a rota volta ao Início.
  await expect(page).toHaveURL(/\/treinador$/);
  await expect(botao(page, 'Painel flutuante')).toHaveCount(0);
});
