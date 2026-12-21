/* eslint-disable @typescript-eslint/no-require-imports */
import type { Configuracao } from '../api/tipos';
import { corDoTipoDeSerie } from '../dominio/corDaSerie';
import { papelDe } from '../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { PREFERENCIAS_PADRAO, type Preferencias } from '../dominio/preferencias';
import { coresDeIdentificacao, ESCURO } from '../tema/tokens';
import { corDaSerie } from './pinturaDaSerie';
import { useCorDosTipos } from './useCorDosTipos';

/** A cor das séries no editor: sem cor do treinador e sem modo daltônico, igual à de antes (`ui/pinturaDaSerie.corDaSerie`). */
let mockPreferencias: Preferencias = PREFERENCIAS_PADRAO;
const mockIdentificacao = coresDeIdentificacao(ESCURO, 'escuro');
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', identificacao: mockIdentificacao, preferencias: mockPreferencias }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const CODIGOS = ['WARM_UP', 'FEEDER', 'WORKING', 'TOP_SET', 'BACK_OFF'];

function doHook(config: Configuracao = CONFIGURACAO_PADRAO) {
  let valor!: ReturnType<typeof useCorDosTipos>;
  function Sonda() { valor = useCorDosTipos(config); return null; }
  Renderer.act(() => { Renderer.create(<Sonda />); });
  return valor;
}

describe('useCorDosTipos', () => {
  afterEach(() => { mockPreferencias = PREFERENCIAS_PADRAO; });

  it.each(['TIPO', 'ACAO'] as const)('sem cor nem modo daltônico, a mesma cor de antes (modo %s), sem marcador', (modo) => {
    mockPreferencias = { ...PREFERENCIAS_PADRAO, corDasSeries: modo };
    const { daSerie } = doHook();
    for (const codigo of [...CODIGOS, null]) {
      const antes = corDaSerie(modo, corDoTipoDeSerie(codigo, papelDe(CONFIGURACAO_PADRAO, codigo)), mockIdentificacao, ESCURO);
      expect(daSerie(codigo)).toEqual({ ...antes, marcador: null });
    }
  });

  it('a cor do treinador (HEX) pinta a série e o selo; no modo de ação, a de ação', () => {
    const config = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, cor: '#C2410C' } : t)) };
    const tipo = doHook(config).daSerie('WORKING');
    expect(tipo.categoria?.cor).toBe(tipo.cor);
    expect(tipo.cor).not.toBe(mockIdentificacao.INDIGO.cor);
    mockPreferencias = { ...PREFERENCIAS_PADRAO, corDasSeries: 'ACAO' };
    expect(doHook(config).daSerie('WORKING')).toEqual({ cor: ESCURO.acao, categoria: null, marcador: null });
  });

  it('modo daltônico: marcador junto da cor do tipo; nenhum no modo de ação', () => {
    mockPreferencias = { ...PREFERENCIAS_PADRAO, modoDaltonico: true };
    const { daSerie, doResumo } = doHook();
    expect(daSerie('WORKING').marcador).toEqual({ letra: 'W', forma: 'LOSANGO' });
    expect(doResumo('WARM_UP').marcador).toEqual({ letra: 'A', forma: 'CIRCULO' });
    expect(daSerie(null).marcador).toBeNull();
    mockPreferencias = { ...PREFERENCIAS_PADRAO, modoDaltonico: true, corDasSeries: 'ACAO' };
    expect(doHook().daSerie('WORKING').marcador).toBeNull();
  });

  it('doTipo (Marca): o rascunho do treinador, com o papel; também no modo de ação; sem cor no papel "Outro"', () => {
    mockPreferencias = { ...PREFERENCIAS_PADRAO, corDasSeries: 'ACAO' };
    const { doTipo } = doHook();
    expect(doTipo('CRIADO', 'AQUECIMENTO')).toEqual(mockIdentificacao.CIANO);
    expect(doTipo('CRIADO', 'AQUECIMENTO', '#C2410C')?.cor).not.toBe(mockIdentificacao.CIANO.cor);
    expect(doTipo('CRIADO', 'OUTRO')).toBeNull();
  });

  it('daSerie: tipo criado pelo treinador sem cor leva a do papel (a sequência das receitas)', () => {
    const config = { ...CONFIGURACAO_PADRAO, tipos: [...CONFIGURACAO_PADRAO.tipos, { ...CONFIGURACAO_PADRAO.tipos[0], codigo: 'CRIADO', nome: 'Meu aquec.', papel: 'AQUECIMENTO' as const }] };
    expect(doHook(config).daSerie('CRIADO').categoria).toEqual(mockIdentificacao.CIANO);
  });

  it('Resumo: a cor do tipo também no modo de ação, como antes', () => {
    mockPreferencias = { ...PREFERENCIAS_PADRAO, corDasSeries: 'ACAO' };
    expect(doHook().doResumo('WORKING')).toEqual({ categoria: mockIdentificacao.INDIGO, marcador: null });
  });
});
