import * as DocumentPicker from 'expo-document-picker';
import * as Renderer from 'react-test-renderer';

import { concluirEnvioDeMidia, iniciarEnvioDeMidia } from '../../api/rotas';
import type { ConversaResumo } from '../../api/tipos';
import { useAnexos } from './anexos';
import type { AcaoDoMenu } from '../FolhaDeAcoes';

const mockAvisar = jest.fn();
let mockUid = 0;

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../api/rotas', () => ({ iniciarEnvioDeMidia: jest.fn(), concluirEnvioDeMidia: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('../../aluno/atualizacao/fotos/prepararFoto', () => ({ comSeletor: (abrir: () => unknown) => abrir(), prepararFoto: jest.fn(), FotoRecusada: class extends Error {} }));
jest.mock('../../offline/arquivoDeMidia', () => ({ enviarVideoAoBucket: jest.fn() }));
jest.mock('../../dominio/uid', () => ({ novoUid: () => `id-${++mockUid}` }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));

const iniciar = jest.mocked(iniciarEnvioDeMidia);
const concluir = jest.mocked(concluirEnvioDeMidia);
const escolher = jest.mocked(DocumentPicker.getDocumentAsync);
const SEM_CONEXAO = { status: 0, error: {} };
const URL = 'https://bucket.ficticio.test/envio';
const bytes = new Blob(['%PDF-1.4 ficticio']);
const escolhido = (name: string, mimeType: string) => ({ canceled: false as const, assets: [{ uri: 'blob:ficticio', name, mimeType, size: bytes.size, file: bytes as File, lastModified: 0 }] });

let pedido: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockUid = 0;
  pedido = jest.fn(() => Promise.resolve({ status: 200 }));
  global.fetch = pedido;
  iniciar.mockResolvedValue({ mensagemId: 'm1', urlDeEnvio: URL });
  concluir.mockResolvedValue({} as never);
  escolher.mockResolvedValue(escolhido('plano.pdf', 'application/pdf'));
});

async function acaoDeArquivo(): Promise<AcaoDoMenu> {
  let acoes: AcaoDoMenu[] = [];
  function Gancho() {
    acoes = useAnexos({ id: 'c1' } as ConversaResumo);
    return null;
  }
  await Renderer.act(async () => { Renderer.create(<Gancho />); });
  return acoes[1];
}

/** Toca e deixa as promessas andarem (com folga para a espera entre as tentativas). */
const tocar = async (acao: () => void, ms = 0) => Renderer.act(async () => {
  acao();
  await new Promise((pronto) => setTimeout(pronto, ms));
});

it('toque duplo manda uma vez, direto ao bucket e sem credencial', async () => {
  const acao = await acaoDeArquivo();
  await tocar(() => { acao.aoTocar(); acao.aoTocar(); });
  expect(concluir).toHaveBeenCalledWith('c1', 'm1');
  expect(escolher).toHaveBeenCalledTimes(1);
  expect(iniciar).toHaveBeenCalledTimes(1);
  expect(iniciar).toHaveBeenCalledWith('c1', { idDoAparelho: 'id-1', tipoMime: 'application/pdf', bytes: bytes.size, nome: 'plano.pdf' });
  expect(pedido).toHaveBeenCalledWith(URL, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: bytes, credentials: 'omit' });
});

it('tipo que o WhatsApp não aceita não chega à API', async () => {
  escolher.mockResolvedValue(escolhido('pacote.zip', 'application/zip'));
  const acao = await acaoDeArquivo();
  await tocar(acao.aoTocar);
  expect(mockAvisar).toHaveBeenCalledWith('O WhatsApp não aceita este tipo de arquivo.', 'perigo');
  expect(iniciar).not.toHaveBeenCalled();
});

it('sem resposta no concluir, repete só ele, sem escolher nem subir de novo', async () => {
  concluir.mockRejectedValueOnce(SEM_CONEXAO);
  const acao = await acaoDeArquivo();
  await tocar(acao.aoTocar, 1500);
  expect(concluir).toHaveBeenCalledTimes(2);
  expect(iniciar).toHaveBeenCalledTimes(1);
  expect(pedido).toHaveBeenCalledTimes(1);
});

it('"Tentar de novo" repete o mesmo envio, com o mesmo id', async () => {
  iniciar.mockRejectedValueOnce(SEM_CONEXAO);
  const acao = await acaoDeArquivo();
  await tocar(acao.aoTocar);
  expect(mockAvisar).toHaveBeenLastCalledWith(expect.any(String), 'perigo', expect.objectContaining({ rotulo: 'Tentar de novo' }));
  await tocar(mockAvisar.mock.calls.at(-1)?.[2].aoTocar);
  expect(concluir).toHaveBeenCalledTimes(1);
  expect(iniciar.mock.calls.map(([, p]) => p.idDoAparelho)).toEqual(['id-1', 'id-1']);
  expect(escolher).toHaveBeenCalledTimes(1);
});
