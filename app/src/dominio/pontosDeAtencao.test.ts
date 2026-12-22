import type { Atualizacao, ConteudoQuestionario, FatoDeAtencao, TipoPergunta } from '../api/tipos';
import { respostaDeItens } from './respostasAtualizacao';
import { chipsDosPontos, linhaDaAtualizacao, pontoDePoucosTreinos, pontosDeAtencao, textoDoPonto, textoDosPontos } from './pontosDeAtencao';

const modelo: ConteudoQuestionario = {
  instrucoes: [],
  secoes: [{ uid: 's', titulo: 'Fictícia', perguntas: [
    { id: 'p-peso', tipo: 'PESO', rotulo: 'Peso em jejum', obrigatoria: true },
    { id: 'sono', tipo: 'NOTA', rotulo: 'Como foi o sono', rotuloCurto: 'Sono', obrigatoria: false },
    { id: 'dor', tipo: 'SIM_NAO', rotulo: 'Sentiu dores', obrigatoria: false },
    { id: 'humor', tipo: 'NOTA', rotulo: 'Humor', obrigatoria: false },
    { id: 'trocar', tipo: 'ITENS_DO_PLANO' as TipoPergunta, rotulo: 'Quer trocar', obrigatoria: false },
  ] }],
};

type Base = Pick<Atualizacao, 'id' | 'dataAtualizacao' | 'enviadaEm' | 'fase' | 'modelo' | 'respostas' | 'resumo' | 'atencao'>;
const base = (id: string, data: string, respostas: Atualizacao['respostas'], extra: Partial<Base> = {}): Base => ({
  id, dataAtualizacao: data, enviadaEm: `${data}T12:00:00Z`, fase: 'ENVIADA', modelo, respostas,
  resumo: { diasComTreino: 2, mediaDiasPorSemana: 1, pesoAnterior: null }, ...extra,
});
const fato = (tipo: FatoDeAtencao['tipo'], perguntaId: string | null, limiteVigente: number | null, valorObservado: number | null = null): FatoDeAtencao =>
  ({ tipo, perguntaId, limiteVigente, valorObservado });

const respostasAtuais: Atualizacao['respostas'] = {
  'p-peso': 72.5, sono: 4, dor: true, humor: 6,
  trocar: respostaDeItens([{ id: 'i1', nome: 'Batata-doce' }, { id: 'i2', nome: 'Arroz branco' }]),
};
const TODOS: FatoDeAtencao[] = [
  fato('PESO_MUDOU', 'p-peso', 2, 2.5),
  fato('POUCOS_TREINOS', null, 3, 2),
  fato('ITEM_MARCADO', 'trocar', null),
  fato('NOTA_CAIU', 'sono', 2, -3),
  fato('SIM', 'dor', null),
  fato('NOTA_ABAIXO', 'sono', 5, 4),
];

describe('textoDosPontos', () => {
  test('singular, plural e nada com 0, nulo ou ausente', () => {
    expect(textoDosPontos(1)).toBe('1 ponto de atenção');
    expect(textoDosPontos(3)).toBe('3 pontos de atenção');
    expect(textoDosPontos(0)).toBeNull();
    expect(textoDosPontos(null)).toBeNull();
    expect(textoDosPontos(undefined)).toBeNull();
  });
});

describe('textoDoPonto: o mesmo texto na lista e no detalhe, um por tipo de regra', () => {
  test.each([
    [fato('POUCOS_TREINOS', null, 3, 0), null, 'Dias com treino registrado: 0', 'Regra: 3 dias com treino ou menos, contados no envio'],
    [fato('POUCOS_TREINOS', null, 1, 1), null, 'Dias com treino registrado: 1', 'Regra: 1 dia com treino ou menos, contados no envio'],
    [fato('NOTA_ABAIXO', 'sono', 5, 4), 'Sono', 'Sono: 4', 'Regra: Sono 5 ou menos'],
    [fato('NOTA_ABAIXO', 'sono', 5, 4.5), 'Sono', 'Sono: 4,5', 'Regra: Sono 5 ou menos'],
    [fato('NOTA_CAIU', 'sono', 2, -3), 'Sono', 'Sono: caiu 3 pontos', 'Regra: nota caiu 2 pontos ou mais'],
    [fato('NOTA_CAIU', 'sono', 1, -1), 'Sono', 'Sono: caiu 1 ponto', 'Regra: nota caiu 1 ponto ou mais'],
    [fato('SIM', 'dor', null), 'Sentiu dores', 'Sentiu dores: Sim', 'Regra: resposta Sim em Sentiu dores'],
    [fato('PESO_MUDOU', 'p-peso', 2, 2.5), 'Peso em jejum', 'Peso em jejum: mudou +2,5 kg', 'Regra: peso mudou 2 kg ou mais'],
    [fato('PESO_MUDOU', null, 1.5, -2), null, 'Peso: mudou −2,0 kg', 'Regra: peso mudou 1,5 kg ou mais'],
    [fato('ITEM_MARCADO', 'trocar', null), 'Quer trocar', 'Quer trocar: item marcado', 'Regra: item marcado em Quer trocar'],
    [fato('SIM', 'sumiu', null), null, 'Pergunta: Sim', 'Regra: resposta Sim em Pergunta'],
  ] as const)('%o', (f, rotulo, texto, regra) => {
    expect(textoDoPonto(f, rotulo)).toMatchObject({ texto, regra });
  });

  test('sem o número gravado: só o rótulo', () => {
    expect(textoDoPonto(fato('NOTA_ABAIXO', 'sono', 5, null), 'Sono')).toMatchObject({ rotulo: 'Sono', valor: null, texto: 'Sono' });
  });
});

describe('pontosDeAtencao (detalhe)', () => {
  test('sem fatos, nada', () => {
    expect(pontosDeAtencao(base('c', '2026-11-20', respostasAtuais))).toEqual([]);
    expect(pontosDeAtencao(base('c', '2026-11-20', respostasAtuais, { atencao: null }))).toEqual([]);
  });

  test('um ponto por fato, na ordem: perguntas do questionário, dias com treino e o peso no fim', () => {
    const atual = base('c', '2026-11-20', respostasAtuais, { atencao: TODOS });
    expect(pontosDeAtencao(atual).map((p) => [p.texto, p.regra])).toEqual([
      ['Sono: 4', 'Regra: Sono 5 ou menos'],
      ['Sono: caiu 3 pontos', 'Regra: nota caiu 2 pontos ou mais'],
      ['Sentiu dores: Sim', 'Regra: resposta Sim em Sentiu dores'],
      ['Quer trocar: item marcado', 'Regra: item marcado em Quer trocar'],
      ['Dias com treino registrado: 2', 'Regra: 3 dias com treino ou menos, contados no envio'],
      ['Peso em jejum: mudou +2,5 kg', 'Regra: peso mudou 2 kg ou mais'],
    ]);
  });

  test('pergunta fora desta versão vai depois das do questionário, como "Pergunta"', () => {
    const atual = base('c', '2026-11-20', { sono: 4 }, {
      atencao: [fato('POUCOS_TREINOS', null, 3, 2), fato('SIM', 'sumiu', null), fato('NOTA_ABAIXO', 'sono', 5, 4)],
    });
    expect(pontosDeAtencao(atual).map((p) => p.texto)).toEqual(['Sono: 4', 'Pergunta: Sim', 'Dias com treino registrado: 2']);
  });

  test('tipo que o app não conhece fica fora, sem quebrar', () => {
    const atual = base('c', '2026-11-20', {}, { atencao: [fato('NOVO' as FatoDeAtencao['tipo'], 'sono', 1), fato('SIM', 'dor', null)] });
    expect(pontosDeAtencao(atual).map((p) => p.texto)).toEqual(['Sentiu dores: Sim']);
  });

  test('rótulo da versão da própria atualização e o limite gravado no envio', () => {
    const outraVersao = base('c', '2026-11-20', { sono: 6 }, {
      modelo: { instrucoes: [], secoes: [{ titulo: 'x', perguntas: [{ id: 'sono', tipo: 'NOTA', rotulo: 'Qualidade do sono', obrigatoria: false }] }] },
      atencao: [fato('NOTA_ABAIXO', 'sono', 6, 6)],
    });
    expect(pontosDeAtencao(outraVersao)[0]).toMatchObject({ texto: 'Qualidade do sono: 6', regra: 'Regra: Qualidade do sono 6 ou menos' });
  });

  test('itens marcados: os nomes da resposta; sem eles, os da API', () => {
    const atual = base('c', '2026-11-20', respostasAtuais, { atencao: [fato('ITEM_MARCADO', 'trocar', null)] });
    expect(pontosDeAtencao(atual)[0].itens).toBe('Batata-doce, Arroz branco');
    const daApi = base('c', '2026-11-20', { trocar: respostaDeItens([{ id: 'i1' }]) }, {
      atencao: [{ ...fato('ITEM_MARCADO', 'trocar', null), itensMarcados: [' Ovo ', ''] }],
    });
    expect(pontosDeAtencao(daApi)[0].itens).toBe('Ovo');
  });

  test('a lista (rótulo vindo da API) e o detalhe dizem o mesmo texto', () => {
    const atual = base('c', '2026-11-20', respostasAtuais, { atencao: TODOS });
    const daLista = chipsDosPontos(TODOS_NA_ORDEM.map((f, i) => ({ ...f, rotulo: ROTULOS_NA_ORDEM[i] })), 6).textos;
    // O de poucos treinos não é chip de atenção na lista: pinta o chip de treino.
    expect(daLista).toEqual(pontosDeAtencao(atual).filter((p) => p.tipo !== 'POUCOS_TREINOS').map((p) => p.texto));
  });
});

const TODOS_NA_ORDEM = [TODOS[5], TODOS[3], TODOS[4], TODOS[2], TODOS[1], TODOS[0]];
const ROTULOS_NA_ORDEM = ['Sono', 'Sono', 'Sentiu dores', 'Quer trocar', null, 'Peso em jejum'];

describe('chipsDosPontos (lista)', () => {
  const pontos = [
    { ...fato('NOTA_ABAIXO', 'sono', 5, 4), rotulo: 'Sono' },
    { ...fato('SIM', 'dor', null), rotulo: 'Sentiu dores' },
    { ...fato('POUCOS_TREINOS', null, 3, 0), rotulo: null },
    { ...fato('PESO_MUDOU', null, 2, -2.4), rotulo: null },
  ];
  test('os 2 primeiros e quantos sobram, sem o de poucos treinos (é o chip de treino em âmbar)', () => {
    expect(chipsDosPontos(pontos)).toEqual({ textos: ['Sono: 4', 'Sentiu dores: Sim'], mais: 1 });
    expect(pontoDePoucosTreinos(pontos)).toBe(pontos[2]);
    expect(pontoDePoucosTreinos(pontos.slice(0, 2))).toBeNull();
    expect(chipsDosPontos(pontos.slice(0, 2))).toEqual({ textos: ['Sono: 4', 'Sentiu dores: Sim'], mais: 0 });
  });
  test('sem pontos, nulo e tipo desconhecido', () => {
    expect(chipsDosPontos(null)).toEqual({ textos: [], mais: 0 });
    expect(chipsDosPontos([{ ...fato('NOVO' as FatoDeAtencao['tipo'], null, 1), rotulo: null }])).toEqual({ textos: [], mais: 0 });
  });
});

describe('linhaDaAtualizacao (linha suave da lista)', () => {
  const agora = new Date('2026-12-14T15:00:00Z');
  test('enviada: data, há N dias e a pasta; a data completa na dica', () => {
    expect(linhaDaAtualizacao({ dataAtualizacao: '2026-12-15', enviadaEm: '2026-12-10T14:32:00Z', inicioDaPasta: '2026-12-01', fimDaPasta: '2026-12-15' }, agora))
      .toEqual({ texto: 'Enviada em 10/12 · há 4 dias · Pasta 01/12–15/12', dica: 'Enviada em 10/12/2026 às 11:32' });
  });
  test('hoje, ontem e plano anterior', () => {
    expect(linhaDaAtualizacao({ dataAtualizacao: '2026-12-15', enviadaEm: '2026-12-14T12:00:00Z' }, agora).texto).toBe('Enviada em 14/12 · hoje');
    expect(linhaDaAtualizacao({ dataAtualizacao: '2026-12-15', enviadaEm: '2026-12-13T12:00:00Z', pastaAnterior: true }, agora).texto).toBe('Enviada em 13/12 · ontem · Plano anterior');
  });
  test('sem envio: a data da atualização', () => {
    expect(linhaDaAtualizacao({ dataAtualizacao: '2026-12-18', enviadaEm: null, inicioDaPasta: '2026-12-01', fimDaPasta: '2026-12-18' }, agora))
      .toEqual({ texto: 'Data: 18/12 · Pasta 01/12–18/12', dica: null });
  });
});
