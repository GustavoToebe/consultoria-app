import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';

import { removerFoto } from '../../../api/rotas';
import { ajustePadrao } from '../../../dominio/enquadramento';
import { aplicarAjuste } from './aplicarAjuste';
import { enviarFotoDoAparelho } from './enviarFotoDoAparelho';
import { escolherFotos, FotoRecusada } from './prepararFoto';
import { useFotosDoFormulario, type EstadoDasFotos } from './useFotosDoFormulario';

const mockAvisar = jest.fn();
jest.mock('../../../api/cliente', () => ({ ErroApi: class ErroApi extends Error {} }));
jest.mock('../../../api/dono', () => ({ doMesmoDono: () => (f: () => unknown) => f() }));
jest.mock('../../../api/rotas', () => ({ removerFoto: jest.fn(async () => undefined), baixarFotoDoAluno: jest.fn() }));
jest.mock('../../../dominio/uid', () => ({ novoUid: () => 'uid' }));
jest.mock('../../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../../ui/erros', () => ({ textoDoErro: () => 'Falhou.' }));
jest.mock('../../../ui/useCarregar', () => ({ useCarregar: () => ({ carregando: false, dados: { habilitado: true, maximoPorPergunta: 6 } }) }));
jest.mock('./aplicarAjuste', () => ({ aplicarAjuste: jest.fn(async () => null) }));
jest.mock('./configuracaoSalva', () => ({ buscarConfiguracaoDeFotos: jest.fn() }));
jest.mock('./enviarFotoDoAparelho', () => ({ enviarFotoDoAparelho: jest.fn(async () => 'nova') }));
// Web: nada fica no aparelho, a foto sobe na hora.
jest.mock('./fotosLocais', () => ({ fotosLocaisDisponiveis: false, apagarTemporaria: jest.fn(async () => undefined) }));
jest.mock('./prepararFoto', () => ({
  escolherFotos: jest.fn(async () => ({ fotos: [{ uri: 'blob:nova', bytes: 1, arquivo: null }], recusa: null })),
  FotoRecusada: class FotoRecusada extends Error {
    constructor(mensagem: string, readonly motivo?: string) { super(mensagem); }
  },
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => jest.clearAllMocks());

const COSTAS = { tipo: 'enviada', id: 'costas' } as const;
const TAMANHO = { largura: 300, altura: 400 };

/** O formulário com três fotos já enviadas: a pergunta está cheia, e "anexar" não aceitaria outra. */
function montar(online = true) {
  let estado: EstadoDasFotos = { respostas: { corpo: ['frente', 'costas', 'lado'] }, locais: {} };
  const espiado: { atual: ReturnType<typeof useFotosDoFormulario> | null } = { atual: null };
  function Espiao() {
    const fotos = useFotosDoFormulario({
      usuarioId: 'u', destino: { pastaId: 'p' }, online, editavel: true, locais: {},
      ler: () => estado, aplicar: (novo) => { estado = novo; },
    });
    useEffect(() => { espiado.atual = fotos; });
    return null;
  }
  act(() => { create(<Espiao />); });
  return { controle: () => espiado.atual!.controle, corpo: () => estado.respostas.corpo };
}

it('"Trocar" põe a foto escolhida no lugar da antiga, mesmo sem ajuste, e só depois apaga a antiga', async () => {
  const f = montar();
  await act(() => f.controle().ajuste!.trocarItem('corpo', COSTAS, 'galeria'));
  expect(f.controle().ajuste!.emAndamento).toMatchObject({ uri: 'blob:nova', perguntaId: 'corpo' });
  // Até o "Usar foto" nada muda.
  expect(f.corpo()).toEqual(['frente', 'costas', 'lado']);
  await act(() => f.controle().ajuste!.usar(TAMANHO, ajustePadrao()));
  expect(f.corpo()).toEqual(['frente', 'nova', 'lado']);
  expect(removerFoto).toHaveBeenCalledTimes(1);
  expect(removerFoto).toHaveBeenCalledWith('costas');
  expect(f.controle().ajuste!.emAndamento).toBeNull();
});

it('"Trocar" passa pelo recorte e pela tarja: sobe a foto pintada, não a escolhida', async () => {
  const pintada = { uri: 'blob:pintada', bytes: 1, arquivo: null };
  jest.mocked(aplicarAjuste).mockResolvedValueOnce(pintada);
  const f = montar();
  await act(() => f.controle().ajuste!.trocarItem('corpo', COSTAS, 'galeria'));
  await act(() => f.controle().ajuste!.usar(TAMANHO, ajustePadrao()));
  expect(jest.mocked(enviarFotoDoAparelho).mock.calls[0][1]).toBe(pintada);
});

it('subida que falha deixa a antiga no lugar e a folha aberta para tentar de novo', async () => {
  jest.mocked(enviarFotoDoAparelho).mockRejectedValueOnce(new Error('rede'));
  const f = montar();
  await act(() => f.controle().ajuste!.trocarItem('corpo', COSTAS, 'galeria'));
  await act(() => f.controle().ajuste!.usar(TAMANHO, ajustePadrao()));
  expect(f.corpo()).toEqual(['frente', 'costas', 'lado']);
  expect(removerFoto).not.toHaveBeenCalled();
  expect(f.controle().erroDaFoto).toMatchObject({ perguntaId: 'corpo', texto: 'Falhou.' });
  expect(f.controle().ajuste!.emAndamento).not.toBeNull();
});

it('seletor que não abriu lembra a foto em troca: a nova tentativa não acrescenta outra', async () => {
  jest.mocked(escolherFotos).mockRejectedValueOnce(new FotoRecusada('Não abriu.', 'seletor'));
  const f = montar();
  await act(() => f.controle().ajuste!.trocarItem('corpo', COSTAS, 'galeria'));
  expect(f.controle().erroDaFoto).toMatchObject({ motivo: 'seletor', trocando: COSTAS });
});

it('sem internet, a já enviada não troca', async () => {
  const f = montar(false);
  await act(() => f.controle().ajuste!.trocarItem('corpo', COSTAS, 'galeria'));
  expect(escolherFotos).not.toHaveBeenCalled();
  expect(mockAvisar).toHaveBeenCalledWith('Conecte-se à internet para trocar uma foto já enviada.');
});
