import { ErroApi } from '../api/cliente';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import { ErroDeMidia } from './enviadorDeMidias';
import { enviarMidiaDoAparelho } from './enviarMidia';

const mockEnviarFoto = jest.fn();
const mockIniciar = jest.fn();
const mockConfirmar = jest.fn();
jest.mock('../api/rotas', () => ({
  enviarFotoDaSessao: (...a: unknown[]) => mockEnviarFoto(...a),
  iniciarVideoDaSessao: (...a: unknown[]) => mockIniciar(...a),
  confirmarVideoDaSessao: (...a: unknown[]) => mockConfirmar(...a),
}));
const mockAnexar = jest.fn();
jest.mock('../aluno/atualizacao/fotos/enviarFotoDoAparelho', () => ({ anexarFoto: (...a: unknown[]) => mockAnexar(...a) }));
const mockDisponivel = jest.fn();
const mockBucket = jest.fn();
const mockApagar = jest.fn();
const mockCarregar = jest.fn(async (_uri: string) => undefined);
const mockSoNaAba = jest.fn(async () => false);
jest.mock('./arquivoDeMidia', () => ({
  carregarMidiaLocal: (u: string) => mockCarregar(u),
  midiaSoNaAba: () => mockSoNaAba(),
  midiaLocalDisponivel: (u: string) => mockDisponivel(u),
  arquivoEmMemoria: () => null,
  enviarVideoAoBucket: (...a: unknown[]) => mockBucket(...a),
  apagarMidiaLocal: (u: string) => mockApagar(u),
}));

const midia = (extra: Partial<MidiaPendente> = {}): MidiaPendente => ({
  id: 'm1',
  sessaoConcluidaId: 'sess-1',
  tipo: 'FOTO',
  uriLocal: 'file:///foto.jpg',
  tamanho: 1000,
  duracaoSegundos: null,
  estado: 'enviando',
  tentativas: 0,
  proximaTentativaEm: null,
  motivo: null,
  criadaEm: '2026-11-30T12:00:00.000Z',
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockDisponivel.mockReturnValue(true);
  mockBucket.mockResolvedValue(200);
  mockEnviarFoto.mockResolvedValue({});
  mockIniciar.mockResolvedValue({ urlPut: 'https://bucket.exemplo.com/obj?x=1', cabecalhos: { 'x-amz-meta': 'a' }, expiraEm: '2030-01-01T00:00:00Z' });
  mockConfirmar.mockResolvedValue({});
});

describe('enviarMidiaDoAparelho', () => {
  it('carrega o arquivo guardado antes de dizer que ele sumiu (web depois de recarregar)', async () => {
    mockDisponivel.mockImplementation(() => mockCarregar.mock.calls.length > 0);
    await enviarMidiaDoAparelho(midia());
    expect(mockEnviarFoto).toHaveBeenCalled();
  });

  it('foto: multipart com o id da sessão e o da mídia e o arquivo local sai depois', async () => {
    await enviarMidiaDoAparelho(midia());
    expect(mockAnexar).toHaveBeenCalledWith(expect.any(FormData), { uri: 'file:///foto.jpg', arquivo: null });
    expect(mockEnviarFoto).toHaveBeenCalledWith('sess-1', 'm1', expect.any(FormData));
    expect(mockApagar).toHaveBeenCalledWith('file:///foto.jpg');
  });

  it('vídeo: iniciar → PUT no bucket (sem passar pelo cliente da API) → confirmar, na ordem', async () => {
    const ordem: string[] = [];
    mockIniciar.mockImplementation(async () => (ordem.push('iniciar'), { urlPut: 'https://bucket.exemplo.com/obj', cabecalhos: { 'x-amz-meta': 'a' }, expiraEm: 'x' }));
    mockBucket.mockImplementation(async () => (ordem.push('put'), 200));
    mockConfirmar.mockImplementation(async () => (ordem.push('confirmar'), {}));
    await enviarMidiaDoAparelho(midia({ tipo: 'VIDEO', uriLocal: 'file:///v.mov', tamanho: 5000, duracaoSegundos: 11.2 }));
    expect(ordem).toEqual(['iniciar', 'put', 'confirmar']);
    expect(mockIniciar).toHaveBeenCalledWith('sess-1', 'm1', { tamanho: 5000, contentType: 'video/quicktime', duracaoSegundos: 12 });
    expect(mockBucket).toHaveBeenCalledWith('file:///v.mov', 'https://bucket.exemplo.com/obj', { 'Content-Type': 'video/quicktime', 'x-amz-meta': 'a' }, 'video/quicktime');
    expect(mockApagar).toHaveBeenCalledWith('file:///v.mov');
  });

  it('vídeo já confirmado antes (MIDIA_EM_USO no iniciar) segue para confirmar em vez de falhar para sempre', async () => {
    mockIniciar.mockRejectedValue(new ErroApi(409, 'MIDIA_EM_USO', 'em uso'));
    await enviarMidiaDoAparelho(midia({ tipo: 'VIDEO', uriLocal: 'file:///v.mp4' }));
    expect(mockBucket).not.toHaveBeenCalled();
    expect(mockConfirmar).toHaveBeenCalledWith('sess-1', 'm1');
    expect(mockApagar).toHaveBeenCalledWith('file:///v.mp4');
  });

  it('bucket que não responde 2xx: erro (a fila repete com endereço novo), sem confirmar e sem apagar o arquivo', async () => {
    mockBucket.mockResolvedValue(403);
    await expect(enviarMidiaDoAparelho(midia({ tipo: 'VIDEO', uriLocal: 'file:///v.mp4' }))).rejects.toThrow(/403/);
    expect(mockConfirmar).not.toHaveBeenCalled();
    expect(mockApagar).not.toHaveBeenCalled();
  });

  it('endereço de envio que não é https (nem máquina local) é recusado sem enviar nada', async () => {
    mockIniciar.mockResolvedValue({ urlPut: 'http://exemplo.com/obj', cabecalhos: {}, expiraEm: 'x' });
    await expect(enviarMidiaDoAparelho(midia({ tipo: 'VIDEO', uriLocal: 'file:///v.mp4' }))).rejects.toMatchObject({ permanente: true });
    expect(mockBucket).not.toHaveBeenCalled();
  });

  it('arquivo que não está mais no aparelho é falha sem remédio', async () => {
    mockDisponivel.mockReturnValue(false);
    await expect(enviarMidiaDoAparelho(midia())).rejects.toBeInstanceOf(ErroDeMidia);
    await expect(enviarMidiaDoAparelho(midia())).rejects.toMatchObject({ permanente: true });
    expect(mockEnviarFoto).not.toHaveBeenCalled();
  });
});

describe('vídeo sem o arquivo no aparelho', () => {
  const video = () => midia({ tipo: 'VIDEO', uriLocal: 'blob:v' });
  beforeEach(() => mockDisponivel.mockReturnValue(false));

  it('o envio anterior chegou: confirmar conclui, sem falha', async () => {
    await enviarMidiaDoAparelho(video());
    expect(mockConfirmar).toHaveBeenCalledWith('sess-1', 'm1');
    expect(mockIniciar).not.toHaveBeenCalled();
  });

  it.each([404, 409, 422])('o servidor não tem o arquivo (%i): falha sem remédio', async (status) => {
    mockConfirmar.mockRejectedValue(new ErroApi(status, 'X', 'x'));
    await expect(enviarMidiaDoAparelho(video())).rejects.toMatchObject({ permanente: true });
  });

  it.each([0, 429, 503])('sem resposta definitiva (%i) a fila tenta confirmar de novo', async (status) => {
    mockConfirmar.mockRejectedValue(new ErroApi(status, 'X', 'x'));
    await expect(enviarMidiaDoAparelho(video())).rejects.toMatchObject({ status });
  });
});

it.each(['FOTO', 'VIDEO'] as const)('computador compartilhado, janela sem o arquivo (%s): a falha não é definitiva', async (tipo) => {
  mockDisponivel.mockReturnValue(false);
  mockSoNaAba.mockResolvedValueOnce(true);
  await expect(enviarMidiaDoAparelho(midia({ tipo }))).rejects.toMatchObject({ name: 'ErroDeMidia', permanente: false });
  expect(mockConfirmar).not.toHaveBeenCalled();
});
