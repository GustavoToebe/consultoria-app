import { NOVIDADES_FICTICIAS } from './ficticias';
import type { Novidade } from './leitura';
import {
  arranjoDasNovidades, areasDoFiltro, areasDoMes, CARTAO_MINIMO, cabeAColunaDoResumo, chipsDoFiltro, dataComSemana, VAO_DA_GRADE, conteudoDaJanela, contagensDoFiltro, emLotes, filtrar, filtroAtivo, fraseDoDetalhe, irPara, janelaDeveAbrir, linkNoTempo, mesDeHoje,
  mostraRascunhos, naoVistas, porMes, resumoDoMes, rotuloDoMes, SEM_FILTRO, semanaDoEndereco, textoDasOutras, textoDaSemana, visiveisPara,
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

  it('a interna e a do aluno nunca aparecem ao treinador, nem para quem pode tudo ou na prévia', () => {
    for (const rascunhos of [false, true]) {
      const vistas = ids(visiveisPara(NOVIDADES_FICTICIAS, todos, rascunhos));
      expect(vistas).not.toContain('nov-teste-interna');
      expect(vistas).not.toContain('nov-teste-do-aluno');
    }
  });
});

describe('semana e detalhe do sino', () => {
  it('`?semana=` vale para qualquer dia da semana; o que não é data não filtra', () => {
    expect(semanaDoEndereco('2026-12-14')).toBe('2026-12-14');
    expect(semanaDoEndereco('2026-12-20')).toBe('2026-12-14');
    for (const ruim of [undefined, '', 'x', '2026-13-40', ['2026-12-14']]) expect(semanaDoEndereco(ruim)).toBeNull();
    expect(textoDaSemana('2026-12-14')).toBe('14 a 20/12');
    expect(textoDaSemana('2026-11-30')).toBe('30/11 a 06/12');
  });

  it('a semana filtra a página de segunda a domingo e conta como filtro', () => {
    const lista = visiveisPara(NOVIDADES_FICTICIAS, todos, false);
    const daSemana = { ...SEM_FILTRO, semana: '2026-11-30' };
    expect(ids(filtrar(lista, daSemana, '')).filter((id) => !id.includes('volume'))).toEqual(['nov-teste-financeiro-pix', 'nov-teste-treino-rapido']);
    expect(filtroAtivo(daSemana)).toBe(true);
  });

  it('a frase do detalhe não repete o que o corpo já diz', () => {
    const resumo = 'Marque o horário em dois toques. O aluno recebe o aviso.';
    expect(fraseDoDetalhe({ resumo, corpo: '' })).toBe(resumo);
    expect(fraseDoDetalhe({ resumo, corpo: '- Um\n- Dois' })).toBe('Marque o horário em dois toques.');
    expect(fraseDoDetalhe({ resumo, corpo: '## Como usar\n\nTexto.' })).toBe('Marque o horário em dois toques.');
    expect(fraseDoDetalhe({ resumo, corpo: 'Um parágrafo.\n\n- Um' })).toBeNull();
  });
});

describe('janela de entrada', () => {
  const lista = visiveisPara(NOVIDADES_FICTICIAS.filter((n) => !n.id.startsWith('nov-teste-volume-')), todos, false);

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
  const lista = visiveisPara(NOVIDADES_FICTICIAS.filter((n) => !n.id.startsWith('nov-teste-volume-')), todos, false);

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
  const lista = visiveisPara(NOVIDADES_FICTICIAS.filter((n) => !n.id.startsWith('nov-teste-volume-')), todos, false);

  it('agrupa por mês, do mais novo para o mais antigo', () => {
    expect(porMes(lista).map((g) => [g.rotulo, g.itens.length])).toEqual([['Dezembro de 2026', 3], ['Novembro de 2026', 1]]);
  });

  it('data do cabeçalho do cartão: dia/mês e dia da semana (sem depender do fuso)', () => {
    expect(dataComSemana('2026-12-14')).toBe('14/12, seg');
    expect(dataComSemana('2026-11-01')).toBe('01/11, dom');
  });

  it('o filtro de área mostra só as com itens, da maior contagem para a menor; "todas" traz as de zero; a escolhida fica', () => {
    const areas = ['Agenda', 'Alunos', 'Dieta', 'Treino'];
    const contagens = { Agenda: 1, Alunos: 0, Dieta: 3, Treino: 3 };
    expect(areasDoFiltro(areas, contagens, null, false)).toEqual(['Dieta', 'Treino', 'Agenda']);
    expect(areasDoFiltro(areas, contagens, 'Alunos', false)).toEqual(['Dieta', 'Treino', 'Agenda', 'Alunos']);
    expect(areasDoFiltro(areas, contagens, null, true)).toEqual(['Dieta', 'Treino', 'Agenda', 'Alunos']);
  });

  it('"Por área" do mês: só as áreas com itens nele, da maior contagem para a menor', () => {
    const dez = lista.map((n) => ({ ...n, data: '2026-12-10' }));
    const duas = [dez[0], dez[1], { ...dez[2], area: dez[0].area }, { ...dez[3], data: '2026-11-02' }];
    expect(areasDoMes(duas, '2026-12')).toEqual([{ area: dez[0].area, total: 2 }, { area: dez[1].area, total: 1 }]);
    expect(areasDoMes(duas, '2026-01')).toEqual([]);
  });

  it('"Só não vistas" filtra pela foto dos ids e não faz nada sem a foto', () => {
    const so = { ...SEM_FILTRO, soNaoVistas: true };
    expect(ids(filtrar(lista, so, '', new Set(['nov-teste-financeiro-pix'])))).toEqual(['nov-teste-financeiro-pix']);
    expect(filtrar(lista, so, '', null)).toHaveLength(lista.length);
    expect(filtroAtivo(SEM_FILTRO)).toBe(false);
    expect(filtroAtivo(so)).toBe(true);
    expect(chipsDoFiltro({ tipo: 'melhoria', area: 'Treino', semana: '2026-12-14', soNaoVistas: true }).map((c) => c.texto))
      .toEqual(['Semana: 14 a 20/12', 'Tipo: Melhoria', 'Área: Treino', 'Só não vistas']);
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

  it('o arranjo pela largura: estreito, filtros + feed e os três; colunas da grade com cartão de no mínimo 500', () => {
    expect(arranjoDasNovidades(390)).toEqual({ arranjo: 'estreito', feed: 390, colunas: 1 });
    expect(arranjoDasNovidades(700).arranjo).toBe('estreito');
    expect(arranjoDasNovidades(1000)).toEqual({ arranjo: 'filtros', feed: 708, colunas: 1 });
    expect(arranjoDasNovidades(1103).arranjo).toBe('filtros');
    expect(arranjoDasNovidades(1104)).toEqual({ arranjo: 'completo', feed: 500, colunas: 1 });
    // Menu aberto (240) + respiro (32): 1366 → 1094 (filtros, 1 coluna), 1920 → 1648, 2560 → 2288, 3440 → 3168.
    expect(arranjoDasNovidades(1094)).toEqual({ arranjo: 'filtros', feed: 802, colunas: 1 });
    expect(arranjoDasNovidades(1648)).toEqual({ arranjo: 'completo', feed: 1044, colunas: 2 });
    expect(arranjoDasNovidades(2288)).toEqual({ arranjo: 'completo', feed: 1684, colunas: 3 });
    expect(arranjoDasNovidades(3168)).toEqual({ arranjo: 'completo', feed: 2564, colunas: 4 });
  });

  it('sem a coluna do resumo, o feed fica com a largura dela', () => {
    expect(arranjoDasNovidades(1648, false)).toEqual({ arranjo: 'filtros', feed: 1356, colunas: 2 });
    expect(arranjoDasNovidades(2288, false)).toEqual({ arranjo: 'filtros', feed: 1996, colunas: 3 });
    expect(arranjoDasNovidades(3168, false)).toEqual({ arranjo: 'filtros', feed: 2876, colunas: 4 });
    expect(arranjoDasNovidades(390, false).arranjo).toBe('estreito');
  });

  it('a coluna do resumo só entra com 3 áreas no mês: com menos (o começo de cada mês), acaba muito antes da base', () => {
    const doMes = (...areas: string[]) => areas.map((area) => ({ data: '2027-01-05', area }) as Novidade);
    expect(cabeAColunaDoResumo([], '2027-01')).toBe(false);
    expect(cabeAColunaDoResumo(doMes('Agenda', 'Treino', 'Treino'), '2027-01')).toBe(false);
    expect(cabeAColunaDoResumo(doMes('Agenda', 'Treino', 'Dieta'), '2027-01')).toBe(true);
    expect(cabeAColunaDoResumo(doMes('Agenda', 'Treino', 'Dieta'), '2027-02')).toBe(false);
  });

  it('o cartão da grade nunca fica abaixo de 500, nas larguras em que a grade existe', () => {
    for (let largura = 1104; largura <= 3600; largura += 4) {
      const { feed, colunas } = arranjoDasNovidades(largura);
      expect((feed - (colunas - 1) * VAO_DA_GRADE) / colunas).toBeGreaterThanOrEqual(CARTAO_MINIMO);
    }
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
