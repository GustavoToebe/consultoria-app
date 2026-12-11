import { NOVIDADES_FICTICIAS } from './ficticias';
import type { Novidade } from './leitura';
import {
  conteudoDaJanela, emLotes, filtrar, janelaDeveAbrir, linkNoTempo, mostraRascunhos, naOrdem, naoVistas, porMes, rotuloDoMes, SEM_FILTRO,
  textoDasOutras, visiveisPara,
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
    expect(ids(naOrdem(destaques, 'antiga'))).toEqual(['nov-teste-financeiro-pix', 'nov-teste-agenda-nova']);
    expect(textoDasOutras(1)).toBe('E mais 1 melhoria ou correção');
    expect(textoDasOutras(3)).toBe('E mais 3 melhorias e correções');
  });
});

describe('página', () => {
  const lista = visiveisPara(NOVIDADES_FICTICIAS, todos, false);

  it('agrupa por mês na ordem da lista', () => {
    expect(rotuloDoMes('2026-03-01')).toBe('Março de 2026');
    expect(porMes(lista).map((g) => [g.rotulo, g.itens.length])).toEqual([['Dezembro de 2026', 3], ['Novembro de 2026', 1]]);
  });

  it('filtra por tipo e área e busca sem acento em todos os termos', () => {
    expect(ids(filtrar(lista, { tipo: 'correcao', area: null }, ''))).toEqual(['nov-teste-correcao-dieta']);
    expect(ids(filtrar(lista, { tipo: null, area: 'Agenda' }, ''))).toEqual(['nov-teste-agenda-nova']);
    expect(ids(filtrar(lista, SEM_FILTRO, 'AGENDA compromisso'))).toEqual(['nov-teste-agenda-nova']);
    expect(ids(filtrar(lista, SEM_FILTRO, 'CORRECAO'))).toEqual(['nov-teste-correcao-dieta']);
    expect(filtrar(lista, SEM_FILTRO, 'agenda inexistente')).toEqual([]);
    expect(filtrar(lista, SEM_FILTRO, '   ').length).toBe(lista.length);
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
