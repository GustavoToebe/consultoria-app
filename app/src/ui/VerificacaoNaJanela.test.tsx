/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ErroPonteDesktop, invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { useVerificacaoHumana, type VerificacaoHumana } from './useVerificacaoHumana';
import { VerificacaoNaJanela } from './VerificacaoNaJanela';

jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => true }));
jest.mock('../plataforma/ponteDesktop', () => {
  return { ...jest.requireActual('../plataforma/ponteDesktop'), invocarComandoDesktop: jest.fn() };
});
jest.mock('../api/rotas', () => ({
  configuracaoPublica: jest.fn(() => Promise.resolve({ verificacaoHumana: true, siteKey: '0x4AAAAAAAexemplo', cadastroAberto: false })),
}));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ modo: 'CLARO' }) }));
jest.mock('./Estados', () => ({
  MensagemErro: (props: { texto: string; tentarDeNovo: () => void }) => require('react').createElement('erro', props),
}));

const invocar = jest.mocked(invocarComandoDesktop);

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => invocar.mockReset());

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
  await act(async () => { r = create(<Tela />); });
  const erro = () => r.root.findAll((n) => (n.type as unknown) === 'erro')[0];
  return { v, erro };
}

it('não abre a janela ao montar nem depois de um envio: só quando um envio espera o token', async () => {
  invocar.mockResolvedValue('token-1');
  const { v } = await montar();
  act(() => v.valor.depoisDoEnvio());
  expect(invocar).not.toHaveBeenCalled();

  const acao = jest.fn();
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  expect(invocar).toHaveBeenCalledTimes(1);
  expect(invocar).toHaveBeenCalledWith('verificacao_humana_resolver', { tema: 'claro' });
  expect(acao).toHaveBeenCalledWith('token-1');
  expect(v.valor.esperandoToken).toBe(false);
});

it('o segundo envio (código em duas etapas) abre outra janela; envio repetido com ela aberta não', async () => {
  let entregar!: (token: string) => void;
  invocar.mockImplementation(() => new Promise((resolver) => { entregar = resolver as (token: string) => void; }));
  const { v } = await montar();
  const acao = jest.fn();
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  expect(invocar).toHaveBeenCalledTimes(1);
  await act(async () => entregar('token-1'));
  act(() => v.valor.depoisDoEnvio());
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  expect(invocar).toHaveBeenCalledTimes(2);
});

it('janela fechada: solta a espera, mostra o motivo e "Tentar de novo" abre outra', async () => {
  invocar.mockRejectedValueOnce(new ErroPonteDesktop('VERIFICACAO_NAO_CONCLUIDA', 'A janela de verificação foi fechada.'));
  const { v, erro } = await montar();
  const acao = jest.fn();
  await act(async () => { v.valor.adiarSemToken(null, acao); });
  expect(erro().props.texto).toBe('A janela de verificação foi fechada.');
  expect(v.valor.falhou).toBe(true);
  expect(v.valor.esperandoToken).toBe(false);

  invocar.mockResolvedValueOnce('token-2');
  await act(async () => erro().props.tentarDeNovo());
  expect(invocar).toHaveBeenCalledTimes(2);
  expect(v.valor.falhou).toBe(false);
  expect(v.valor.token).toBe('token-2');
  // O envio que desistiu não sai sozinho depois.
  expect(acao).not.toHaveBeenCalled();
});
