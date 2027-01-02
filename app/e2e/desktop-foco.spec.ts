import { expect, test, type Page } from '@playwright/test';

import type { Tarefa } from '../src/api/tipos';
import type { AcaoDoRelogio, Contagem, VisaoDoRelogio } from '../src/dominio/relogio';
import { hojeEmBrasilia } from '../src/dominio/agendaPresencial';
import { somarDias } from '../src/dominio/formatos';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { simularTauri } from './tauri-falso';

/**
 * Foco e relógio no app de computador (Tauri simulado), com um relógio que guarda estado e emite o retrato como o do Rust. O que
 * vence sozinho (alarme, fim do foco) o teste provoca com `mudar`: a regra é testada no Rust. `CAPTURAS=<pasta>` grava as telas.
 */
const HOJE = hojeEmBrasilia();
const LONGO = 'Conferir com calma cada exercício trocado na última atualização';
const TAREFA: Tarefa = {
  id: 't1', titulo: 'Revisar o treino antes da viagem', observacao: null, data: HOJE, hora: '18:00', repeticao: 'NUNCA', diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0,
};
const temporizador = (id: string, minutos: number, nome = '') => ({ id, nome, segundos: minutos * 60, contagem: null });
const INICIAL: VisaoDoRelogio = {
  hoje: HOJE, metaMinutos: 60, dias: {}, foco: null, temporizadores: [1, 3, 5, 10].map((m) => temporizador(`p${m}`, m)), alarmes: [],
  cronometro: { decorridoMs: 0, rodando: false, voltas: [] }, tocando: [], perdidos: [], avisos: [], naoGuardado: false, ordem: 1,
};

interface RelogioFalso { visao: VisaoDoRelogio; pedidos: AcaoDoRelogio[]; chamadas: string[]; falharAoAbrir: number; automatico: boolean; emitir: (v: VisaoDoRelogio | null) => void }
type Janela = Window & { relogioFalso: RelogioFalso; __TAURI_INTERNALS__: { invoke: (c: string, a?: Record<string, unknown>) => Promise<unknown>; transformCallback: (f: (r: unknown) => void) => number } };

async function simularRelogio(page: Page, inicial: VisaoDoRelogio, falharAoAbrir: number) {
  await page.addInitScript(({ inicial: semente, falhas }) => {
    const janela = window as unknown as Janela;
    const tauri = janela.__TAURI_INTERNALS__;
    if (!tauri) return;
    const CHAVE = 'e2e:relogio';
    // Como o Rust: recarregar a tela não recomeça nada.
    let guardado: string | null = null;
    try { guardado = localStorage.getItem(CHAVE); } catch { return; }
    const r: RelogioFalso = {
      visao: guardado ? JSON.parse(guardado) : semente, pedidos: [], chamadas: [], falharAoAbrir: falhas, automatico: false,
      emitir: (v) => { if (v) { r.visao = v; localStorage.setItem(CHAVE, JSON.stringify(v)); } for (const f of ouvintes) f({ event: 'overtraining:relogio', id: 1, payload: v && structuredClone(v) }); },
    };
    janela.relogioFalso = r;
    const callbacks = new Map<number, (e: unknown) => void>();
    const ouvintes: ((e: unknown) => void)[] = [];
    let desde = performance.now();
    /** Traz o retrato para agora, como o `visao(agora)` do motor. */
    const andar = () => {
      const passou = performance.now() - desde;
      desde = performance.now();
      const contar = (c: Contagem | null | undefined) => { if (c?.rodando) c.restanteMs = Math.max(0, c.restanteMs - passou); };
      contar(r.visao.foco?.contagem);
      r.visao.temporizadores.forEach((t) => contar(t.contagem));
      if (r.visao.cronometro.rodando) r.visao.cronometro.decorridoMs += passou;
    };
    let ids = 0;
    const agir = (acao: AcaoDoRelogio) => {
      const v = r.visao;
      const nova = (totalMs: number): Contagem => ({ totalMs, restanteMs: totalMs, rodando: true });
      const t = 'id' in acao ? v.temporizadores.find((x) => x.id === acao.id) : undefined;
      switch (acao.tipo) {
        case 'FOCO_INICIAR': v.avisos = []; v.foco = { fase: 'FOCO', contagem: nova(acao.minutos * 60_000), minutos: acao.minutos, pausaMinutos: acao.pausaMinutos, tarefa: acao.tarefa }; break;
        case 'FOCO_PAUSAR': v.foco!.contagem.rodando = false; break;
        case 'FOCO_RETOMAR': v.foco!.contagem.rodando = true; break;
        case 'FOCO_ENCERRAR': v.foco = null; break;
        case 'PAUSA_INICIAR': v.foco!.fase = 'PAUSA'; v.foco!.contagem = nova(v.foco!.pausaMinutos! * 60_000); break;
        case 'META_DEFINIR': v.metaMinutos = acao.minutos; break;
        case 'TEMPORIZADOR_SALVAR':
          if (t) Object.assign(t, { nome: acao.nome, segundos: acao.segundos });
          else v.temporizadores.push({ id: `n${++ids}`, nome: acao.nome, segundos: acao.segundos, contagem: null });
          break;
        case 'TEMPORIZADOR_EXCLUIR': v.temporizadores = v.temporizadores.filter((x) => x.id !== acao.id); break;
        case 'TEMPORIZADOR_INICIAR': if (t!.contagem) t!.contagem.rodando = true; else t!.contagem = nova(t!.segundos * 1000); break;
        case 'TEMPORIZADOR_PAUSAR': t!.contagem!.rodando = false; break;
        case 'TEMPORIZADOR_ZERAR': t!.contagem = null; break;
        case 'ALARME_SALVAR': {
          const dados = { nome: acao.nome, hora: acao.hora, dias: acao.dias, data: acao.dias.length ? null : v.hoje, ligado: true, adiadoAte: null };
          const a = v.alarmes.find((x) => x.id === acao.id);
          if (a) Object.assign(a, dados); else v.alarmes.push({ id: `n${++ids}`, ...dados });
          break;
        }
        case 'ALARME_LIGAR': v.alarmes.find((x) => x.id === acao.id)!.ligado = acao.ligado; break;
        case 'ALARME_EXCLUIR': v.alarmes = v.alarmes.filter((x) => x.id !== acao.id); break;
        case 'ADIAR': case 'PARAR': v.tocando = v.tocando.filter((x) => x.id !== acao.id); break;
        case 'PERDIDOS_FECHAR': v.perdidos = []; break;
        case 'AVISOS_FECHAR': v.avisos = []; break;
        case 'CRONOMETRO_INICIAR': v.cronometro.rodando = true; break;
        case 'CRONOMETRO_PAUSAR': v.cronometro.rodando = false; break;
        case 'CRONOMETRO_VOLTA': v.cronometro.voltas.push(Math.round(v.cronometro.decorridoMs)); break;
        case 'CRONOMETRO_ZERAR': v.cronometro = { decorridoMs: 0, rodando: false, voltas: [] }; break;
      }
    };
    const { invoke, transformCallback } = tauri;
    tauri.transformCallback = (f) => { const id = transformCallback(f); callbacks.set(id, f); return id; };
    tauri.invoke = async (comando, args) => {
      if (comando === 'plugin:event|listen' && args?.event === 'overtraining:relogio') ouvintes.push(callbacks.get(args.handler as number)!);
      if (comando === 'plugin:autostart|is_enabled') return r.automatico;
      if (comando === 'plugin:autostart|enable') { r.automatico = true; return null; }
      if (!comando.startsWith('relogio_')) return invoke(comando, args);
      r.chamadas.push(comando);
      if (comando === 'relogio_abrir' && r.falharAoAbrir > 0) { r.falharAoAbrir -= 1; throw { codigo: 'ERRO_BANCO', mensagem: 'x' }; }
      andar();
      if (comando === 'relogio_agir') { r.pedidos.push(structuredClone(args!.acao) as AcaoDoRelogio); agir(args!.acao as AcaoDoRelogio); }
      r.visao.ordem += 1;
      r.emitir(r.visao);
      return structuredClone(r.visao);
    };
  }, { inicial, falhas: falharAoAbrir });
}

async function abrir(page: Page, { largura = 1366, tema = 'CLARO' as 'CLARO' | 'ESCURO', visao = {} as Partial<VisaoDoRelogio>, caminho = '/treinador/foco', desktop = true, falhas = 0, tarefas = [TAREFA] } = {}) {
  await page.setViewportSize({ width: largura, height: 800 });
  const api = await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR });
  if (desktop) {
    await simularTauri(page, api, tema);
    await simularRelogio(page, { ...INICIAL, ...visao }, falhas);
  }
  const { errosDaPagina } = await simularApi(page, { ...api, 'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } } });
  const lista = structuredClone(tarefas);
  await page.route(/\/api\/tarefas(\/|$)/, (rota) => {
    const [, , , id] = new URL(rota.request().url()).pathname.split('/');
    const t = lista.find((x) => x.id === id);
    if (t) t.concluidaEm = new Date().toISOString();
    return rota.fulfill({ contentType: 'application/json', body: JSON.stringify(t ?? lista) });
  });
  await page.goto(caminho);
  return { errosDaPagina };
}

/** O que o Rust faria sozinho: muda o retrato e avisa as janelas. */
const mudar = (page: Page, parcial: Partial<VisaoDoRelogio>) => page.evaluate((p) => {
  const r = (window as unknown as Janela).relogioFalso;
  r.emitir({ ...r.visao, ...p, ordem: r.visao.ordem + 1 });
}, parcial);
const pedidos = (page: Page) => page.evaluate(() => (window as unknown as Janela).relogioFalso.pedidos);
const foto = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/item32-foco-${nome}.png`, animations: 'disabled' });
};
const aba = (page: Page, nome: string) => page.getByRole('tab', { name: nome, exact: true });
const botao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome, exact: typeof nome === 'string' });
const aviso = (page: Page) => page.getByTestId('aviso-do-relogio');
const semRolagemLateral = (page: Page) => expect.poll(() => page.getByTestId('cartao').evaluateAll((cs) => cs.every((c) => c.scrollWidth <= c.clientWidth && c.getBoundingClientRect().right <= innerWidth))).toBe(true);
const fimDoFoco = (extra: object = {}) => ({ fase: 'FIM_DO_FOCO' as const, contagem: { totalMs: 1_500_000, restanteMs: 0, rodando: false }, minutos: 25, pausaMinutos: 5, tarefa: { id: TAREFA.id, titulo: TAREFA.titulo }, ...extra });
const AVISOS = [{ titulo: 'Tarefa', corpo: 'Retornar o contato', hora: '10:05' }, { titulo: 'Nova mensagem', corpo: 'Lucas Fictício', hora: '10:12' }];

for (const largura of [390, 1366]) {
  test(`uma sessão inteira: tarefa, pausar, avisos no fim, concluir, pausa e mais uma (${largura} px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura });
    await expect(page.getByRole('heading', { level: 1, name: 'Foco' })).toBeVisible();
    await expect(page.getByText('da meta de 1 h')).toBeVisible();
    await botao(page, /^Tarefa \(opcional\): Nenhuma/).click();
    await page.getByRole('radio', { name: new RegExp(TAREFA.titulo) }).click();
    await semRolagemLateral(page);
    await foto(page, `nova-${largura}`);
    await botao(page, 'Começar o foco').click();

    await expect(page.getByRole('heading', { name: 'Em foco' })).toBeVisible();
    await expect(page.getByText(TAREFA.titulo)).toBeVisible();
    await expect(page.getByRole('timer')).toHaveText(/^24:5\d$/);
    await mudar(page, { avisos: AVISOS });
    await expect(page.getByText('2 avisos guardados para o fim')).toBeVisible();
    await foto(page, `em-foco-${largura}`);
    await botao(page, 'Pausar').click();
    await expect(page.getByText('Pausado')).toBeVisible();
    await botao(page, 'Continuar').click();

    await mudar(page, { foco: fimDoFoco(), avisos: AVISOS, dias: { [HOJE]: 1500, [somarDias(HOJE, -1)]: 3000 } });
    await expect(page.getByRole('heading', { name: 'Sessão concluída' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chegaram durante o foco' })).toBeVisible();
    await expect(page.getByLabel('Dias seguidos: 2')).toBeVisible();
    // Na própria tela o fim não vira cartão flutuante.
    await expect(aviso(page)).toHaveCount(0);
    await foto(page, `fim-${largura}`);
    await botao(page, 'Entendi').click();
    await expect(page.getByRole('heading', { name: 'Chegaram durante o foco' })).toHaveCount(0);
    await botao(page, 'Concluir a tarefa').click();
    await expect(page.getByText('Tarefa concluída', { exact: true })).toBeVisible();
    await botao(page, 'Fazer a pausa de 5 min').click();
    await expect(page.getByRole('heading', { name: 'Pausa', exact: true })).toBeVisible();

    await mudar(page, { foco: fimDoFoco({ fase: 'FIM_DA_PAUSA' }) });
    await expect(page.getByRole('heading', { name: 'A pausa acabou' })).toBeVisible();
    await botao(page, 'Mais uma sessão').click();
    await expect(page.getByRole('timer')).toHaveText(/^(25:00|24:5\d)$/);
    // A tarefa já concluída não vai para a sessão nova.
    expect((await pedidos(page)).filter((p) => p.tipo === 'FOCO_INICIAR')).toEqual([
      { tipo: 'FOCO_INICIAR', minutos: 25, pausaMinutos: 5, tarefa: { id: 't1', titulo: TAREFA.titulo } },
      { tipo: 'FOCO_INICIAR', minutos: 25, pausaMinutos: 5, tarefa: null },
    ]);
    await botao(page, 'Encerrar o foco').click();
    await expect(botao(page, 'Começar o foco')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`temporizadores: criar, editar, excluir e dois ao mesmo tempo (${largura} px)`, async ({ page }) => {
    await abrir(page, { largura });
    await aba(page, 'Temporizador').click();
    await expect(page).toHaveURL(/aba=temporizador/);
    await botao(page, 'Iniciar 5 min').click();
    await botao(page, 'Iniciar 10 min').click();
    await expect(page.getByRole('timer').nth(2)).toHaveText(/^04:5\d$/);
    await expect(page.getByRole('timer').nth(3)).toHaveText(/^09:5\d$/);
    await botao(page, 'Pausar 5 min').click();
    await expect(page.getByText('Pausado')).toBeVisible();
    await semRolagemLateral(page);
    await foto(page, `temporizadores-${largura}`);
    await botao(page, 'Zerar 5 min').click();
    await expect(page.getByRole('timer').nth(2)).toHaveText('05:00');

    await botao(page, 'Novo temporizador').click();
    const nova = page.getByRole('dialog', { name: 'Novo temporizador' });
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova.getByText('Informe quanto tempo contar.')).toBeVisible();
    await foto(page, `temporizador-erro-${largura}`);
    await nova.getByLabel('Minutos').fill('1');
    await nova.getByLabel('Segundos').fill('30');
    await nova.getByLabel('Nome (opcional)').fill('Descanso');
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Descanso' })).toBeVisible();

    await botao(page, 'Editar Descanso').click();
    await page.getByRole('dialog').getByLabel('Nome (opcional)').fill('Entre atendimentos');
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
    await botao(page, 'Excluir Entre atendimentos').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByRole('heading', { name: 'Entre atendimentos' })).toHaveCount(0);
  });

  test(`alarmes: vazio, criar nos dias da semana, desligar, editar e excluir (${largura} px)`, async ({ page }) => {
    await abrir(page, { largura, caminho: '/treinador/foco?aba=alarmes' });
    await expect(page.getByText('Nenhum alarme', { exact: true })).toBeVisible();
    await foto(page, `alarmes-vazio-${largura}`);
    await botao(page, 'Iniciar com o sistema').click();
    await expect(botao(page, 'Iniciar com o sistema')).toHaveCount(0);

    await botao(page, 'Novo alarme').click();
    const nova = page.getByRole('dialog', { name: 'Novo alarme' });
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova.getByText('Use HH:MM, de 00:00 a 23:59.')).toBeVisible();
    await expect(nova.getByLabel('Hora', { exact: true })).toBeFocused();
    await nova.getByLabel('Hora', { exact: true }).fill('0700');
    await nova.getByLabel('Nome (opcional)').fill('Primeiro aluno');
    await nova.getByRole('radio', { name: 'Nos dias da semana' }).click();
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova.getByText('Escolha pelo menos um dia.')).toBeVisible();
    await nova.getByRole('checkbox', { name: 'Segunda-feira' }).click();
    await nova.getByRole('checkbox', { name: 'Quarta-feira' }).click();
    await foto(page, `alarme-folha-${largura}`);
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova).toBeHidden();
    await expect(page.getByText('Segunda e quarta')).toBeVisible();

    const chave = page.getByRole('switch', { name: 'Ligar o alarme das 07:00, Primeiro aluno' });
    await chave.click();
    await expect(chave).not.toBeChecked();
    await expect(page.getByText('Segunda e quarta · desligado')).toBeVisible();
    await botao(page, 'Editar o alarme das 07:00, Primeiro aluno').click();
    const editar = page.getByRole('dialog', { name: 'Editar alarme' });
    await expect(editar.getByText('Salvar liga o alarme de novo.')).toBeVisible();
    // No PC o foco entra em Hora e a lista abre por cima das opções (`CampoDeHora`): sai do campo como quem usa o teclado.
    await editar.getByLabel('Hora', { exact: true }).press('Tab');
    await editar.getByRole('radio', { name: 'Só uma vez' }).click();
    await editar.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Uma vez, hoje')).toBeVisible();
    await expect(chave).toBeChecked();
    await semRolagemLateral(page);
    await botao(page, 'Excluir o alarme das 07:00, Primeiro aluno').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByText('Nenhum alarme', { exact: true })).toBeVisible();
  });

  test(`cronômetro com voltas (${largura} px)`, async ({ page }) => {
    await abrir(page, { largura, caminho: '/treinador/foco?aba=cronometro' });
    await expect(page.getByRole('timer')).toHaveText('00:00,0');
    await botao(page, 'Iniciar').click();
    await expect(page.getByRole('timer')).not.toHaveText('00:00,0');
    await botao(page, 'Marcar volta').click();
    await botao(page, 'Marcar volta').click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Volta 2' })).toBeVisible();
    await botao(page, 'Pausar').click();
    await semRolagemLateral(page);
    await foto(page, `cronometro-${largura}`);
    await botao(page, 'Zerar').click();
    await expect(page.getByRole('timer')).toHaveText('00:00,0');
    await expect(page.getByRole('listitem').filter({ hasText: 'Volta' })).toHaveCount(0);
  });

  test(`alarme tocando em outra tela: avisa sem roubar o foco, adia e para (${largura} px)`, async ({ page }) => {
    await abrir(page, { largura, caminho: '/treinador/tarefas' });
    const campo = page.getByRole('textbox', { name: 'Nova tarefa' });
    await campo.focus();
    await mudar(page, { tocando: [{ id: 'x1', tipo: 'ALARME', nome: 'Primeiro aluno', hora: '07:00' }, { id: 'x2', tipo: 'TEMPORIZADOR', nome: 'Descanso', hora: '07:00' }] });
    await expect(page.getByRole('alert').filter({ hasText: 'Alarme das 07:00' })).toContainText('Primeiro aluno');
    await expect(campo).toBeFocused();
    await foto(page, `tocando-${largura}`);
    await botao(page, 'Adiar 5 min: Alarme das 07:00').click();
    await expect(aviso(page)).toHaveCount(1);
    // Com uma janela aberta por cima da tela, Parar continua ao alcance do mouse.
    await botao(page, 'Mais opções da nova tarefa').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await botao(page, 'Parar: O tempo acabou').click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await pedidos(page)).toEqual([{ tipo: 'ADIAR', id: 'x1' }, { tipo: 'PARAR', id: 'x2' }]);
  });

  test(`tema escuro com nomes longos, adiado e não guardado (${largura} px)`, async ({ page }) => {
    const foco = { fase: 'FOCO' as const, contagem: { totalMs: 3_000_000, restanteMs: 1_200_000, rodando: true }, minutos: 50, pausaMinutos: null, tarefa: { id: 't1', titulo: `${LONGO} ${LONGO}` } };
    await abrir(page, {
      largura, tema: 'ESCURO', visao: {
        foco, naoGuardado: true, dias: { [HOJE]: 4200 }, temporizadores: [temporizador('a', 90, LONGO.slice(0, 60)), temporizador('b', 1440, 'x'.repeat(60))],
        alarmes: [{ id: 'a1', nome: LONGO.slice(0, 60), hora: '06:30', dias: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'], data: null, ligado: true, adiadoAte: null },
          { id: 'a2', nome: '', hora: '07:00', dias: [], data: HOJE, ligado: false, adiadoAte: '07:05' }],
      },
    });
    await expect(page.getByText('A última mudança ainda não foi guardada')).toBeVisible();
    await semRolagemLateral(page);
    await foto(page, `escuro-${largura}`);
    await aba(page, 'Alarmes').click();
    await expect(page.getByText('Adiado: toca de novo às 07:05')).toBeVisible();
    await semRolagemLateral(page);
    await foto(page, `escuro-alarmes-${largura}`);
    await aba(page, 'Temporizador').click();
    await semRolagemLateral(page);
    await foto(page, `escuro-temporizadores-${largura}`);
  });
}

test('o que não tocou aparece até "Entendi"', async ({ page }) => {
  await abrir(page, { caminho: '/treinador/ajuda', visao: { perdidos: [{ id: 'p1', tipo: 'ALARME', nome: 'Primeiro aluno', hora: '07:00', data: HOJE }] } });
  await expect(aviso(page)).toContainText('Alarme das 07:00 não tocou');
  await expect(aviso(page)).toContainText('O computador estava suspenso ou com o Overtraining fechado.');
  await foto(page, 'nao-tocou-1366');
  await mudar(page, { perdidos: [{ id: 'p1', tipo: 'ALARME', nome: '', hora: '07:00', data: HOJE }, { id: 'p2', tipo: 'TEMPORIZADOR', nome: 'Descanso', hora: '07:10', data: somarDias(HOJE, -1) }] });
  await expect(aviso(page)).toContainText('Temporizador das 07:10 de ontem não tocou · Descanso');
  await botao(page, 'Entendi').click();
  await expect(aviso(page)).toHaveCount(0);
});

test('o foco que acaba em outra tela leva de volta à sessão', async ({ page }) => {
  await abrir(page, { caminho: '/treinador/ajuda' });
  await mudar(page, { foco: fimDoFoco(), avisos: AVISOS });
  await expect(aviso(page)).toContainText('25 min de foco. 2 avisos chegaram nesse tempo.');
  await foto(page, 'fim-em-outra-tela-1366');
  await botao(page, 'Abrir o Foco').click();
  await expect(page.getByRole('heading', { name: 'Sessão concluída' })).toBeVisible();
  await expect(aviso(page)).toHaveCount(0);
});

test('fechar e abrir a tela não perde a sessão, o alarme nem o temporizador', async ({ page }) => {
  await abrir(page, { visao: { alarmes: [{ id: 'a1', nome: '', hora: '07:00', dias: ['MONDAY'], data: null, ligado: true, adiadoAte: null }] } });
  await botao(page, 'Começar o foco').click();
  await expect(page.getByRole('heading', { name: 'Em foco' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Em foco' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/^2[45]:\d\d$/);
  await aba(page, 'Alarmes').click();
  await expect(page.getByRole('heading', { name: '07:00' })).toBeVisible();
});

test('outra duração pede minutos válidos; a meta muda', async ({ page }) => {
  await abrir(page, { tarefas: [] });
  await page.getByRole('radio', { name: 'Outra' }).click();
  await botao(page, 'Começar o foco').click();
  await expect(page.getByText('Informe de 1 a 600 minutos.')).toBeVisible();
  await page.getByLabel('Minutos de foco').fill('40');
  await page.getByRole('radio', { name: 'Sem pausa' }).click();
  await botao(page, 'Mudar meta').click();
  await page.getByLabel('Minutos de foco por dia').fill('120');
  await botao(page, 'Salvar meta').click();
  await expect(page.getByText('da meta de 2 h')).toBeVisible();
  await botao(page, 'Começar o foco').click();
  expect((await pedidos(page)).at(-1)).toEqual({ tipo: 'FOCO_INICIAR', minutos: 40, pausaMinutos: null, tarefa: null });
});

test('o relógio que não abre diz e deixa tentar de novo', async ({ page }) => {
  await abrir(page, { falhas: 1 });
  await expect(page.getByText('Não deu para abrir o relógio neste computador.')).toBeVisible();
  await foto(page, 'erro-1366');
  await botao(page, 'Tentar de novo').click();
  await expect(botao(page, 'Começar o foco')).toBeVisible();
});

test('a conta que fecha leva os avisos junto', async ({ page }) => {
  await abrir(page, { caminho: '/treinador/ajuda' });
  await mudar(page, { tocando: [{ id: 'x1', tipo: 'ALARME', nome: '', hora: '07:00' }] });
  await expect(aviso(page)).toBeVisible();
  await page.evaluate(() => (window as unknown as Janela).relogioFalso.emitir(null));
  await expect(aviso(page)).toHaveCount(0);
});

test('o menu do app de computador leva ao Foco', async ({ page }) => {
  await abrir(page, { caminho: '/treinador/ajuda' });
  await page.getByRole('link', { name: 'Foco', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/foco$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Foco' })).toBeVisible();
});

for (const largura of [390, 1366]) {
  test(`no navegador não há menu nem rota (${largura} px)`, async ({ page }) => {
    await abrir(page, { desktop: false, largura });
    await expect(page).toHaveURL(/\/treinador$/);
    await expect(page.getByRole('link', { name: 'Alunos', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Foco', exact: true })).toHaveCount(0);
  });
}
