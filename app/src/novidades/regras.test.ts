import { NOVIDADES_FICTICIAS } from './ficticias';
import type { Novidade } from './leitura';
import {
  arranjoDasNovidades, chipsDoFiltro, conteudoDaJanela, contagensDoFiltro, emLotes, filtrar, filtroAtivo, irPara, janelaDeveAbrir, linkNoTempo, mesDeHoje,
  mostraRascunhos, naoVistas, partesDoDia, porMes, porMesEDia, resumoDoMes, rotuloDoMes, SEM_FILTRO, textoDasOutras, visiveisPara,
} from './regras';

const todos = () => true;
const nada = () => false;
const ids = (lista: readonly Novidade[]) => lista.map((n) => n.id);
const estado = (vistas: string[], adiadoHoje = false) => ({ vistas: new Set(vistas), adiadoHoje });

describe('rascunhos', () => {
  it('produção nunca mostra rascunho; dev e prévia mostram', () => {
    expect(mostraRascunhos({ nodeEnv: 'production' })).toBe(false);
    expect(mostraRascunhos({ nodeEnv: 'production', previa: '0' })).toBe(false);
    expect(mostraRascunhos({ nodeEnv: 'production', previa: '1' })).toBe(true);
    expect(mostraRascunhos({ nodeEnv: 'development' })).toBe(true);
    expect(mostraRascunhos({ nodeEnv: 'test' })).toBe(true);
  });

  it('a lista de produção não traz o rascunho, nem para quem pode tudo', () => {
    expect(ids(visiveisPara(NOVIDADES_FICTICIAS, todos, false))).not.toContain('nov-teste-rascunho-secreto');
    expect(ids(visiveisPara(NOVIDADES_FICTICIAS, todos, true))).toContain('nov-teste-rascunho-secreto');
  });
});

describe('para quem', () => {
  it('`para` vazio é de todos; com códigos, de quem tem algum deles', () => {
    expect(ids(visiveisPara(NOVIDADES_FICTICIAS, nada, false))).not.toContain('nov-teste-financeiro-pix');
    expect(ids(visiveisPara(NOVIDADES_FICTICIAS, (c) => c === 'FINANCEIRO_LER', false))).toContain('nov-teste-financeiro-pix');
    expect(ids(visiveisPara(NOVIDADES_FICTICIAS, nada, false))).toContain('nov-teste-agenda-nova');
  });
});

describe('janela de entrada', () => {
  const lista = visiveisPara(NOVIDADES_FICTICIAS, todos, false);

  it('estado desconhecido não conta nada como não visto e não abre', () => {
    expect(naoVistas(lista, null)).toEqual([]);
    expect(janelaDeveAbrir(lista, null)).toBe(false);
  });

  it('abre com destaque não visto e sem adiamento de hoje', () => {
    expect(janelaDeveAbrir(lista, estado([]))).toBe(true);
    expect(janelaDeveAbrir(lista, estado([], true))).toBe(false);
    expect(janelaDeveAbrir(lista, estado(['nov-teste-agenda-nova', 'nov-teste-financeiro-pix']))).toBe(false);
  });

  it('separa destaques das outras e conta as outras', () => {
    const { destaques, outras } = conteudoDaJanela(lista, estado([]));
    expect(ids(destaques)).toEqual(['nov-teste-agenda-nova', 'nov-teste-financeiro-pix']);
    expect(outras).toBe(2);
    expect(textoDasOutras(1)).toBe('+1 melhoria ou correção');
    expect(textoDasOutras(3)).toBe('+3 melhorias e correções');
  });

  it('a navegação (seta, bolinha e teclado) nunca sai do intervalo', () => {
    expect(irPara(-1, 3)).toBe(0);
    expect(irPara(1, 3)).toBe(1);
    expect(irPara(3, 3)).toBe(2);
    expect(irPara(0, 1)).toBe(0);
  });
});

describe('página', () => {
  const lista = visiveisPara(NOVIDADES_FICTICIAS, todos, false);

  it('agrupa por mês na ordem da lista', () => {
    expect(rotuloDoMes('2026-03-01')).toBe('Março de 2026');
    expect(porMes(lista).map((g) => [g.rotulo, g.itens.length])).toEqual([['Dezembro de 2026', 3], ['Novembro de 2026', 1]]);
  });

  it('filtra por tipo e área e busca sem acento em todos os termos', () => {
    expect(ids(filtrar(lista, { ...SEM_FILTRO, tipo: 'correcao' }, ''))).toEqual(['nov-teste-correcao-dieta']);
    expect(ids(filtrar(lista, { ...SEM_FILTRO, area: 'Agenda' }, ''))).toEqual(['nov-teste-agenda-nova']);
    expect(ids(filtrar(lista, SEM_FILTRO, 'AGENDA compromisso'))).toEqual(['nov-teste-agenda-nova']);
    expect(ids(filtrar(lista, SEM_FILTRO, 'CORRECAO'))).toEqual(['nov-teste-correcao-dieta']);
    expect(filtrar(lista, SEM_FILTRO, 'agenda inexistente')).toEqual([]);
    expect(filtrar(lista, SEM_FILTRO, '   ').length).toBe(lista.length);
  });
});

describe('linha do tempo e filtros laterais', () => {
  const lista = visiveisPara(NOVIDADES_FICTICIAS, todos, false);

  it('agrupa por mês e, dentro dele, por dia', () => {
    expect(porMesEDia(lista).map((g) => [g.rotulo, g.dias.map((d) => [d.data, d.itens.length])])).toEqual([
      ['Dezembro de 2026', [['2026-12-08', 1], ['2026-12-05', 1], ['2026-12-03', 1]]],
      ['Novembro de 2026', [['2026-11-20', 1]]],
    ]);
    const doisNoDia = [lista[0], { ...lista[1], data: lista[0].data }];
    expect(porMesEDia(doisNoDia)[0].dias).toEqual([{ data: lista[0].data, itens: doisNoDia }]);
  });

  it('data pequena do dia: dia, mês curto e dia da semana (sem depender do fuso)', () => {
    expect(partesDoDia('2026-12-08')).toEqual({ dia: '8', mes: 'dez', semana: 'ter' });
    expect(partesDoDia('2026-11-01')).toEqual({ dia: '1', mes: 'nov', semana: 'dom' });
  });

  it('"Só não vistas" filtra pela foto dos ids e não faz nada sem a foto', () => {
    const so = { ...SEM_FILTRO, soNaoVistas: true };
    expect(ids(filtrar(lista, so, '', new Set(['nov-teste-financeiro-pix'])))).toEqual(['nov-teste-financeiro-pix']);
    expect(filtrar(lista, so, '', null)).toHaveLength(lista.length);
    expect(filtroAtivo(SEM_FILTRO)).toBe(false);
    expect(filtroAtivo(so)).toBe(true);
    expect(chipsDoFiltro({ tipo: 'melhoria', area: 'Treino', soNaoVistas: true }).map((c) => c.texto)).toEqual(['Tipo: Melhoria', 'Área: Treino', 'Só não vistas']);
  });

  it('a contagem de cada opção respeita a busca e os outros filtros, não o próprio grupo', () => {
    const todas = new Set(ids(lista));
    expect(contagensDoFiltro(lista, SEM_FILTRO, '', todas)).toEqual({
      tipos: { novidade: 2, melhoria: 1, correcao: 1 }, areas: { Agenda: 1, Dieta: 1, Financeiro: 1, Treino: 1 }, naoVistas: 4,
    });
    // Com o tipo "melhoria" ligado, os tipos seguem contando todos (a faceta é o próprio grupo), as áreas só as de melhoria.
    const c = contagensDoFiltro(lista, { ...SEM_FILTRO, tipo: 'melhoria' }, '', todas);
    expect(c.tipos).toEqual({ novidade: 2, melhoria: 1, correcao: 1 });
    expect(c.areas).toEqual({ Agenda: 0, Dieta: 0, Financeiro: 0, Treino: 1 });
    expect(contagensDoFiltro(lista, SEM_FILTRO, 'calorias', todas).tipos.correcao).toBe(1);
  });

  it('"Neste mês" conta por tipo no mês pedido; o mês de hoje é o de Brasília', () => {
    expect(resumoDoMes(lista, '2026-12')).toEqual({ novidade: 2, melhoria: 1, correcao: 0 });
    expect(resumoDoMes(lista, '2026-11')).toEqual({ novidade: 0, melhoria: 0, correcao: 1 });
    expect(resumoDoMes(lista, '2026-01')).toEqual({ novidade: 0, melhoria: 0, correcao: 0 });
    expect(mesDeHoje(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
    expect(mesDeHoje(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12');
  });

  it('o arranjo pela largura: estreito, filtros + feed e os três, centralizado e até 1300', () => {
    expect(arranjoDasNovidades(390)).toEqual({ arranjo: 'estreito', feed: 390, conjunto: 390 });
    expect(arranjoDasNovidades(800).arranjo).toBe('estreito');
    expect(arranjoDasNovidades(1000)).toEqual({ arranjo: 'filtros', feed: 728, conjunto: 1000 });
    expect(arranjoDasNovidades(1100)).toEqual({ arranjo: 'filtros', feed: 760, conjunto: 1032 });
    expect(arranjoDasNovidades(1366)).toEqual({ arranjo: 'completo', feed: 760, conjunto: 1300 });
    for (const l of [1280, 1366, 1920, 2560, 3440]) expect(arranjoDasNovidades(l).conjunto).toBeLessThanOrEqual(1300);
    expect(arranjoDasNovidades(3440)).toEqual({ arranjo: 'completo', feed: 760, conjunto: 1300 });
  });
});

describe('envio e vídeo', () => {
  it('manda as vistas em lotes de 200', () => {
    expect(emLotes(Array.from({ length: 450 }, (_, i) => i)).map((l) => l.length)).toEqual([200, 200, 50]);
    expect(emLotes([])).toEqual([]);
  });

  it('vídeo de fora do YouTube abre no tempo pelo fragmento', () => {
    expect(linkNoTempo('https://videos.exemplo.test/a.mp4', 30)).toBe('https://videos.exemplo.test/a.mp4#t=30');
    expect(linkNoTempo('https://videos.exemplo.test/a.mp4#t=5', 0)).toBe('https://videos.exemplo.test/a.mp4');
  });
});
