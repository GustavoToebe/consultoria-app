import type { ItemDoSino } from '../api/tipos';
import type { Novidade } from '../novidades/leitura';
import {
  acaoDoToque, agruparPorDia, contagemParaTela, corpoSemImagens, destinoValido, ehNovidade, haQuantoTempo, iconeDoTipo, itemDaNovidade,
  mesclarComNovidades, novidadesNaJanela, rotuloDoContador, soNaoLidas, totalDoSino,
} from './notificacoes';

// "Agora" fixo: 21/12/2026 15:00 em Brasília (18:00 UTC).
const AGORA = new Date('2026-12-21T18:00:00Z');
const antes = (ms: number) => new Date(AGORA.getTime() - ms).toISOString();
const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const item = (id: string, criadaEm: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => ({
  id, origem: 'NOTIFICACAO', tipo: 'PLANO_LIBERADO', titulo: 'Plano liberado', texto: 'Texto fixo.', corpo: null, destino: null, urgente: false,
  criadaEm, lida: false, ...extra,
});

const novidade = (extra: Partial<Novidade> = {}): Novidade => ({
  id: 'agenda-2026-12', data: '2026-12-18', titulo: 'Agenda nova', tipo: 'novidade', destaque: true, area: 'Agenda', para: [], status: 'publicado',
  link: '/treinador/agenda', video: null, capitulos: [], resumo: 'Resumo.', corpo: 'Corpo.', prs: [], ...extra,
});

describe('contador', () => {
  it('some sem não lidas, mostra o número e vira 99+ acima de 99', () => {
    expect(contagemParaTela(0)).toBe('');
    expect(contagemParaTela(-3)).toBe('');
    expect(contagemParaTela(Number.NaN)).toBe('');
    expect(contagemParaTela(1)).toBe('1');
    expect(contagemParaTela(99)).toBe('99');
    expect(contagemParaTela(100)).toBe('99+');
    expect(contagemParaTela(2500)).toBe('99+');
  });

  it('diz ao leitor de tela quantas não lidas há', () => {
    expect(rotuloDoContador(0)).toBe('Nenhuma notificação não lida');
    expect(rotuloDoContador(1)).toBe('1 notificação não lida');
    expect(rotuloDoContador(3)).toBe('3 notificações não lidas');
    expect(rotuloDoContador(250)).toBe('Mais de 99 notificações não lidas');
  });

  it('soma avisos, comunicados (já na contagem da API) e novidades não vistas; o inválido vale 0', () => {
    expect(totalDoSino(3, 2)).toBe(5);
    expect(totalDoSino(3)).toBe(3);
    expect(totalDoSino(-1, 4)).toBe(4);
    expect(totalDoSino(Number.NaN, 1)).toBe(1);
    expect(totalDoSino(2.9, 1.2)).toBe(3);
  });
});

describe('destino', () => {
  it('aceita só rota interna do app', () => {
    for (const bom of ['/', '/aluno', '/treinador/novidades', '/treinador/atualizacoes?comAtencao=true', '/treinador/financeiro?aba=cobrancas&situacao=VENCIDA']) {
      expect(destinoValido(bom)).toBe(bom);
    }
  });

  it('recusa URL externa, esquema, host, relativo, espaço, ../ e o que não é texto', () => {
    for (const ruim of ['https://evil.app/x', 'http://x', '//evil.app', 'javascript:alert(1)', 'treinador/novidades', '/a/../b', '/a b', '/a//b', '/x?y=<z>', '/x#frag', '', '\\\\evil', '/' + 'a'.repeat(200)]) {
      expect(destinoValido(ruim)).toBeNull();
    }
    expect(destinoValido(null)).toBeNull();
    expect(destinoValido(undefined)).toBeNull();
    expect(destinoValido(42 as unknown as string)).toBeNull();
  });
});

describe('ícone por tipo', () => {
  it('um por tipo conhecido e sino para o resto', () => {
    expect(iconeDoTipo('COMPROMISSO')).toBe('calendario');
    expect(iconeDoTipo('PLANO_LIBERADO')).toBe('treino');
    expect(iconeDoTipo('ATUALIZACAO_ATENCAO')).toBe('alerta');
    expect(iconeDoTipo('NOTA_NO_TREINO')).toBe('nota');
    expect(iconeDoTipo('COBRANCA_ATRASADA')).toBe('cobranca');
    expect(iconeDoTipo('ACESSO_PAUSADO')).toBe('pausa');
    expect(iconeDoTipo('REENGAJAMENTO')).toBe('retorno');
    expect(iconeDoTipo('SATISFACAO')).toBe('satisfacao');
    expect(iconeDoTipo('EXAME_ENVIADO')).toBe('exame');
    expect(iconeDoTipo('DESAFIO_RESULTADO')).toBe('desafio');
    expect(iconeDoTipo('COMUNICADO')).toBe('comunicado');
    expect(iconeDoTipo('NOVIDADE')).toBe('novidade');
    expect(iconeDoTipo('TIPO_NOVO_DA_API')).toBe('sino');
    expect(iconeDoTipo('toString')).toBe('sino');
  });
});

describe('há quanto tempo', () => {
  it('minutos e horas no mesmo dia', () => {
    expect(haQuantoTempo(antes(10_000), AGORA)).toBe('agora');
    expect(haQuantoTempo(antes(5 * MIN), AGORA)).toBe('há 5 min');
    expect(haQuantoTempo(antes(2 * HORA), AGORA)).toBe('há 2 h');
    expect(haQuantoTempo(new Date(AGORA.getTime() + HORA).toISOString(), AGORA)).toBe('agora');
  });

  it('o dia é o de Brasília: 23:30 de ontem lá é "ontem", mesmo a poucas horas', () => {
    // 21/12 02:00 UTC = 20/12 23:00 em Brasília.
    expect(haQuantoTempo('2026-12-21T02:00:00Z', AGORA)).toBe('ontem');
  });

  it('ontem, há N dias até 30, depois a data', () => {
    expect(haQuantoTempo(antes(DIA), AGORA)).toBe('ontem');
    expect(haQuantoTempo(antes(2 * DIA), AGORA)).toBe('há 2 dias');
    expect(haQuantoTempo(antes(30 * DIA), AGORA)).toBe('há 30 dias');
    expect(haQuantoTempo(antes(60 * DIA), AGORA)).toBe('22/10');
    expect(haQuantoTempo('2025-10-05T15:00:00Z', AGORA)).toBe('05/10/2025');
  });

  it('instante inválido não quebra', () => {
    expect(haQuantoTempo('lixo', AGORA)).toBe('');
  });
});

describe('agrupar por dia', () => {
  it('Hoje, Ontem e a data, na ordem de entrada, sem separar o mesmo dia', () => {
    const itens = [
      item('a', antes(HORA)), item('b', antes(3 * HORA)), item('c', antes(DIA)), item('d', antes(5 * DIA)), item('e', antes(5 * DIA + HORA)),
      item('f', '2025-03-04T15:00:00Z'),
    ];
    const grupos = agruparPorDia(itens, AGORA);
    expect(grupos.map((g) => g.rotulo)).toEqual(['Hoje', 'Ontem', '16/12', '04/03/2025']);
    expect(grupos.map((g) => g.itens.map((i) => i.id))).toEqual([['a', 'b'], ['c'], ['d', 'e'], ['f']]);
  });

  it('lista vazia e instante inválido', () => {
    expect(agruparPorDia([], AGORA)).toEqual([]);
    expect(agruparPorDia([item('x', 'lixo')], AGORA)).toEqual([]);
  });

  it('a aba Não lidas tira os lidos', () => {
    expect(soNaoLidas([item('a', antes(HORA)), item('b', antes(HORA), { lida: true })]).map((i) => i.id)).toEqual(['a']);
  });
});

describe('novidades no sino', () => {
  it('a novidade vira item: lida quando vista, destino só se for rota interna', () => {
    const naoVista = itemDaNovidade(novidade(), new Set());
    expect(naoVista).toMatchObject({
      id: 'novidade:agenda-2026-12', origem: 'NOVIDADE', tipo: 'NOVIDADE', titulo: 'Agenda nova', texto: 'Resumo.', corpo: 'Corpo.',
      destino: '/treinador/agenda', lida: false, urgente: false,
    });
    expect(Date.parse(naoVista.criadaEm)).toBe(Date.parse('2026-12-18T15:00:00Z'));
    expect(itemDaNovidade(novidade(), new Set(['agenda-2026-12'])).lida).toBe(true);
    expect(itemDaNovidade(novidade({ link: null }), new Set()).destino).toBeNull();
    expect(itemDaNovidade(novidade({ link: 'https://evil.app' }), new Set()).destino).toBeNull();
    expect(ehNovidade(naoVista)).toBe(true);
    expect(ehNovidade(item('a', antes(HORA)))).toBe(false);
  });

  it('mescla com a lista da API do mais novo ao mais antigo', () => {
    const lista = mesclarComNovidades(
      [item('aviso', '2026-12-20T12:00:00Z'), item('antigo', '2026-12-01T12:00:00Z')],
      [novidade({ id: 'outra-novidade', data: '2026-12-19' })],
      new Set(),
    );
    expect(lista.map((i) => i.id)).toEqual(['aviso', 'novidade:outra-novidade', 'antigo']);
  });
});

describe('painel do sino', () => {
  it('com mais páginas por vir, só as novidades até o aviso mais antigo já carregado', () => {
    const lista = [novidade({ id: 'nova', data: '2026-12-19' }), novidade({ id: 'velha', data: '2026-11-02' })];
    expect(novidadesNaJanela(lista, '2026-12-10T12:00:00Z').map((n) => n.id)).toEqual(['nova']);
    expect(novidadesNaJanela(lista, null).map((n) => n.id)).toEqual(['nova', 'velha']);
    expect(novidadesNaJanela(lista, 'invalido').map((n) => n.id)).toEqual(['nova', 'velha']);
  });

  it('comunicado e novidade abrem a folha; aviso vai ao destino interno ou só marca', () => {
    expect(acaoDoToque({ origem: 'COMUNICADO', destino: null })).toBe('folha');
    expect(acaoDoToque({ origem: 'NOVIDADE', destino: '/treinador/agenda' })).toBe('folha');
    expect(acaoDoToque({ origem: 'NOTIFICACAO', destino: '/treinador/atualizacoes' })).toBe('destino');
    expect(acaoDoToque({ origem: 'NOTIFICACAO', destino: 'https://fora.exemplo' })).toBe('marcar');
    expect(acaoDoToque({ origem: 'NOTIFICACAO', destino: null })).toBe('marcar');
  });

  it('tira as imagens do corpo sem sobrar "!" nem linhas vazias a mais', () => {
    expect(corpoSemImagens('Antes\n\n![Foto](https://img.exemplo/a.png)\n\nDepois [link](https://exemplo.app)')).toBe('Antes\n\nDepois [link](https://exemplo.app)');
    expect(corpoSemImagens('Sem imagem.')).toBe('Sem imagem.');
  });
});
