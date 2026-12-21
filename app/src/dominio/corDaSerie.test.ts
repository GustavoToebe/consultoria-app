import { CHAVES_DE_IDENTIFICACAO } from '../tema/tokens';
import { PALETA_DALTONICA } from './coresDeSerie';
import { corDaDivisao, corDaRefeicao, corDoTipoDeSerie } from './corDaSerie';

describe('corDoTipoDeSerie', () => {
  it('dá a cor própria dos cinco tipos padrão, mesmo com outro papel', () => {
    expect(corDoTipoDeSerie('WARM_UP', 'AQUECIMENTO')).toBe('CIANO');
    expect(corDoTipoDeSerie('FEEDER', 'PREPARACAO')).toBe('AZUL');
    expect(corDoTipoDeSerie('WORKING', 'TRABALHO')).toBe('INDIGO');
    expect(corDoTipoDeSerie('TOP_SET', 'TRABALHO')).toBe('VIOLETA');
    expect(corDoTipoDeSerie('BACK_OFF', 'POS_TRABALHO')).toBe('MAGENTA');
    expect(corDoTipoDeSerie('TOP_SET', 'OUTRO')).toBe('VIOLETA');
    expect(corDoTipoDeSerie('WORKING', null)).toBe('INDIGO');
  });

  it('tipo criado pelo treinador usa a cor do papel; "Outro" fica sem cor', () => {
    expect(corDoTipoDeSerie('MEU_AQUECIMENTO', 'AQUECIMENTO')).toBe('CIANO');
    expect(corDoTipoDeSerie('PREPARO', 'PREPARACAO')).toBe('AZUL');
    expect(corDoTipoDeSerie('PESADA', 'TRABALHO')).toBe('INDIGO');
    expect(corDoTipoDeSerie('DESCARGA', 'POS_TRABALHO')).toBe('MAGENTA');
    expect(corDoTipoDeSerie('ALONGAR', 'OUTRO')).toBeNull();
  });

  it('sem código conhecido e sem papel não tem cor', () => {
    expect(corDoTipoDeSerie(null, null)).toBeNull();
    expect(corDoTipoDeSerie(undefined, undefined)).toBeNull();
    expect(corDoTipoDeSerie('DESCONHECIDO', undefined)).toBeNull();
    expect(corDoTipoDeSerie('constructor', undefined)).toBeNull();
  });
});

describe('corDoTipoDeSerie com a cor do tipo', () => {
  it('sem cor (ou inválida) cai na paleta de hoje', () => {
    for (const cor of [undefined, null, '', 'azul', '#FFF', '#GGGGGG']) {
      expect(corDoTipoDeSerie('WORKING', 'TRABALHO', cor)).toBe('INDIGO');
      expect(corDoTipoDeSerie('ALONGAR', 'OUTRO', cor)).toBeNull();
    }
  });

  it('com HEX válido vale o HEX, normalizado, em tipo padrão, do treinador ou "Outro"', () => {
    expect(corDoTipoDeSerie('WORKING', 'TRABALHO', ' #2563eb ')).toBe('#2563EB');
    expect(corDoTipoDeSerie('PESADA', 'TRABALHO', '#C62828', { corDasSeries: 'TIPO' })).toBe('#C62828');
    expect(corDoTipoDeSerie('ALONGAR', 'OUTRO', '#C62828')).toBe('#C62828');
  });

  it('corDasSeries ACAO mantém como está: ignora a cor do tipo e o modo daltônico', () => {
    expect(corDoTipoDeSerie('WORKING', 'TRABALHO', '#C62828', { corDasSeries: 'ACAO' })).toBe('INDIGO');
    expect(corDoTipoDeSerie('WORKING', 'TRABALHO', '#C62828', { corDasSeries: 'ACAO', modoDaltonico: true })).toBe('INDIGO');
    expect(corDoTipoDeSerie('ALONGAR', 'OUTRO', '#C62828', { corDasSeries: 'ACAO' })).toBeNull();
  });

  it('modo daltônico troca a chave pelo tom da paleta distinguível; sem chave segue o HEX do tipo', () => {
    expect(corDoTipoDeSerie('WORKING', 'TRABALHO', '#C62828', { modoDaltonico: true })).toBe(PALETA_DALTONICA.INDIGO);
    expect(corDoTipoDeSerie('WARM_UP', null, null, { modoDaltonico: true })).toBe(PALETA_DALTONICA.CIANO);
    expect(corDoTipoDeSerie('ALONGAR', 'OUTRO', '#C62828', { modoDaltonico: true })).toBe('#C62828');
    expect(corDoTipoDeSerie('ALONGAR', 'OUTRO', null, { modoDaltonico: true })).toBeNull();
  });
});

describe('corDaDivisao', () => {
  it('A azul, B magenta, C ciano e depois violeta e índigo, em ciclo', () => {
    expect([0, 1, 2, 3, 4].map(corDaDivisao)).toEqual(['AZUL', 'MAGENTA', 'CIANO', 'VIOLETA', 'INDIGO']);
    expect(corDaDivisao(5)).toBe('AZUL');
    expect(corDaDivisao(7)).toBe('CIANO');
  });

  it('índice inválido conta como A', () => {
    expect(corDaDivisao(-1)).toBe('AZUL');
    expect(corDaDivisao(1.5)).toBe('AZUL');
    expect(corDaDivisao(Number.NaN)).toBe('AZUL');
  });

  it('as cinco primeiras usam as cinco cores da paleta, sem repetir', () => {
    expect(new Set([0, 1, 2, 3, 4].map(corDaDivisao))).toEqual(new Set(CHAVES_DE_IDENTIFICACAO));
  });
});

describe('corDaRefeicao', () => {
  it('segue a ordem do dia, em ciclo', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(corDaRefeicao)).toEqual(['MAGENTA', 'INDIGO', 'CIANO', 'AZUL', 'VIOLETA', 'MAGENTA', 'INDIGO']);
    expect(corDaRefeicao(-3)).toBe('MAGENTA');
    expect(corDaRefeicao(1.5)).toBe('MAGENTA');
  });
});
