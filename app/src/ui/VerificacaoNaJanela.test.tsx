/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ANUNCIO_DO_DESAFIO } from '../dominio/verificacaoHumana';
import { ErroPonteDesktop, invocarComandoDesktop, ouvirEventoDesktop } from '../plataforma/ponteDesktop';
import { useVerificacaoHumana, type VerificacaoHumana } from './useVerificacaoHumana';
import { VerificacaoNaJanela } from './VerificacaoNaJanela';

jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => true }));
jest.mock('../plataforma/ponteDesktop', () => {
  return { ...jest.requireActual('../plataforma/ponteDesktop'), invocarComandoDesktop: jest.fn(), ouvirEventoDesktop: jest.fn() };
});
jest.mock('../api/rotas', () => ({
  configuracaoPublica: jest.fn(() => Promise.resolve({ verificacaoHumana: true, siteKey: '0x4AAAAAAAexemplo', cadastroAberto: false })),
}));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ modo: 'CLARO', cores: { superficie: '#FFFFFF' } }) }));
jest.mock('./Estados', () => ({
  MensagemErro: (props: { texto: string; tentarDeNovo: () => void }) => require('react').createElement('erro', props),
}));

const invocar = jest.mocked(invocarComandoDesktop);
const ouvir = jest.mocked(ouvirEventoDesktop);

/** O `resolver` responde pelo que o teste mandar; os outros comandos só registram a chamada. */
const resolver = jest.fn<Promise<unknown>, []>();
const abertas = () => invocar.mock.calls.filter(([comando]) => comando === 'verificacao_humana_resolver');
const areas = () => invocar.mock.calls.filter(([comando]) => comando === 'verificacao_humana_posicionar').map(([, args]) => args?.area);
const canceladas = () => invocar.mock.calls.filter(([comando]) => comando === 'verificacao_humana_cancelar');

// Espaço reservado e a página em volta dele, só o que a peça usa.
const tela = { topo: 200, aMostra: true };
const caixa = {
  getBoundingClientRect: () => ({ left: 100, right: 460, top: tela.topo, bottom: tela.topo + 65, width: 360, height: 65 }),
  contains: () => tela.aMostra,
  scrollIntoView: jest.fn(),
};
let teclar: ((tecla: { key: string; preventDefault: () => void }) => void) | null = null;
let quadro: () => void = () => {};
let interagir: () => void = () => {};

const globais = globalThis as unknown as Record<string, unknown>;
const documentoOriginal = globais.document;

beforeAll(() => {
  globais.IS_REACT_ACT_ENVIRONMENT = true;
  globais.innerWidth = 1000;
  globais.document = {
    elementFromPoint: () => caixa,
    addEventListener: (_: string, ouvinte: typeof teclar) => { teclar = ouvinte; },
    removeEventListener: () => { teclar = null; },
  };
});
afterAll(() => { globais.document = documentoOriginal; });
beforeEach(() => {
  Object.assign(tela, { topo: 200, aMostra: true });
  teclar = null;
  resolver.mockReset();
  invocar.mockReset();
  invocar.mockImplementation((comando) => (comando === 'verificacao_humana_resolver' ? resolver() : Promise.resolve(undefined)) as Promise<never>);
  ouvir.mockReset();
  ouvir.mockImplementation((_, aviso) => {
    interagir = () => (aviso as () => void)();
    return Promise.resolve(() => {});
  });
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((proximo) => {
    quadro = () => proximo(0);
    return 1;
  });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

/** O hook de verdade com a peça, como numa tela. */
async function montar() {
  const v = { valor: null as unknown as VerificacaoHumana };
  function Tela() {
    const verificacao = useVerificacaoHumana();
    v.valor = verificacao;
    return verificacao.exigida ? (
      <VerificacaoNaJanela siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave}
        aoReconferir={verificacao.reconferir} aoFalhar={verificacao.aoFalhar} />
    ) : null;
  }
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<Tela />, { createNodeMock: () => caixa }); });
  const erro = () => r.root.findAll((n) => (n.type as unknown) === 'erro')[0];
  const anuncio = () => r.root.findAll((n) => (n.type as unknown) === 'div' && n.props['aria-live'] === 'polite')[0].props.children;
  const espacos = () => r.root.findAll((n) => (n.type as unknown) === 'div' && n.props.style?.height === 65);
  return { v, r, erro, anuncio, espacos };
}

/** Um envio sem token: o que faz a verificação abrir. */
async function enviar(v: { valor: VerificacaoHumana }, acao = jest.fn()) {
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  return acao;
}

/** `resolver` que só responde quando o teste entregar. */
function pendente() {
  const resposta = { entregar: (_: string | null) => {} };
  resolver.mockImplementation(() => new Promise((ok) => { resposta.entregar = ok; }));
  return resposta;
}

it('não abre a janela ao montar nem depois de um envio: só quando um envio espera o token', async () => {
  resolver.mockResolvedValue('token-1');
  const { v, espacos } = await montar();
  act(() => v.valor.depoisDoEnvio());
  expect(invocar).not.toHaveBeenCalled();

  const acao = await enviar(v);
  expect(abertas()).toEqual([['verificacao_humana_resolver', { tema: 'claro', fundo: '#FFFFFF' }]]);
  expect(acao).toHaveBeenCalledWith('token-1');
  expect(v.valor.esperandoToken).toBe(false);
  expect(espacos()).toHaveLength(0);
  expect(canceladas()).toHaveLength(0);
});

it('o segundo envio (código em duas etapas) abre outra janela; envio repetido com ela aberta não', async () => {
  const resposta = pendente();
  const { v } = await montar();
  const acao = await enviar(v);
  await enviar(v, acao);
  expect(abertas()).toHaveLength(1);
  await act(async () => resposta.entregar('token-1'));
  act(() => v.valor.depoisDoEnvio());
  await enviar(v, acao);
  expect(abertas()).toHaveLength(2);
});

it('falha: solta a espera, mostra o motivo no lugar e "Tentar de novo" abre outra', async () => {
  resolver.mockRejectedValueOnce(new ErroPonteDesktop('VERIFICACAO_NAO_CONCLUIDA', 'A verificação demorou demais.'));
  const { v, erro, espacos } = await montar();
  const acao = await enviar(v);
  expect(erro().props.texto).toBe('A verificação demorou demais.');
  expect(espacos()).toHaveLength(0);
  expect(v.valor.falhou).toBe(true);
  expect(v.valor.esperandoToken).toBe(false);

  resolver.mockResolvedValueOnce('token-2');
  await act(async () => erro().props.tentarDeNovo());
  expect(abertas()).toHaveLength(2);
  expect(v.valor.falhou).toBe(false);
  expect(v.valor.token).toBe('token-2');
  // O envio que desistiu não sai sozinho depois.
  expect(acao).not.toHaveBeenCalled();
});

it('sem pedido de interação não aparece nada nem há o que posicionar; o pedido abre o espaço e anuncia', async () => {
  const resposta = pendente();
  const { v, anuncio, espacos } = await montar();
  await enviar(v);
  expect(espacos()).toHaveLength(0);
  expect(areas()).toHaveLength(0);
  expect(anuncio()).toBe('');
  act(() => interagir());
  expect(espacos()).toHaveLength(1);
  expect(areas()).toHaveLength(1);
  expect(anuncio()).toBe(ANUNCIO_DO_DESAFIO);
  await act(async () => resposta.entregar('token-1'));
  expect(espacos()).toHaveLength(0);
  expect(anuncio()).toBe('');
  expect(v.valor.token).toBe('token-1');
});

it('a janela segue o espaço: avisa a cada mudança e esconde quando ele sai de vista', async () => {
  pendente();
  const { v } = await montar();
  await enviar(v);
  act(() => interagir());
  const area = { x: 100, y: 200, largura: 360, altura: 65, larguraDaTela: 1000 };
  expect(areas()).toEqual([area]);
  act(() => quadro());
  expect(areas()).toHaveLength(1);
  tela.topo = 120;
  act(() => quadro());
  tela.aMostra = false;
  act(() => quadro());
  act(() => quadro());
  tela.aMostra = true;
  act(() => quadro());
  expect(areas()).toEqual([area, { ...area, y: 120 }, null, { ...area, y: 120 }]);
});

it.each([
  ['Esc na tela', async () => { await act(async () => teclar?.({ key: 'Escape', preventDefault: () => {} })); }, 1],
  ['desistência na janela (Esc ou Alt+F4)', null, 0],
])('%s: solta o botão sem erro', async (_, desistir, cancelamentos) => {
  const resposta = pendente();
  const { v, erro, espacos } = await montar();
  const acao = await enviar(v);
  act(() => interagir());
  if (desistir) await desistir();
  else await act(async () => resposta.entregar(null));
  expect(canceladas()).toHaveLength(cancelamentos);
  expect(erro()).toBeUndefined();
  expect(espacos()).toHaveLength(0);
  expect(v.valor.falhou).toBe(false);
  expect(v.valor.esperandoToken).toBe(false);
  expect(acao).not.toHaveBeenCalled();
});

it('a tela sair fecha a janela', async () => {
  pendente();
  const { v, r } = await montar();
  await enviar(v);
  act(() => r.unmount());
  expect(canceladas()).toHaveLength(1);
});
