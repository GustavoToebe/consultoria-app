import { concluirEnvioDeMidia, iniciarEnvioDeMidia } from '../../api/rotas';
import { VozRecusada } from '../../dominio/gravacaoDeVoz';
import { prepararVoz } from '../../servicos/gravadorDeVoz';
import { lerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { descartarGravacao, enviarGravacao, type Gravacao, guardarGravacao, novaGravacao } from './gravacoes';

jest.mock('../../api/rotas', () => ({ iniciarEnvioDeMidia: jest.fn(), concluirEnvioDeMidia: jest.fn() }));
jest.mock('../../servicos/gravadorDeVoz', () => ({ prepararVoz: jest.fn() }));
jest.mock('../../offline/arquivoDeMidia', () => ({ enviarVideoAoBucket: jest.fn() }));

const iniciar = jest.mocked(iniciarEnvioDeMidia);
const concluir = jest.mocked(concluirEnvioDeMidia);
const preparar = jest.mocked(prepararVoz);
const guardada = () => lerDaSessao<Gravacao>('mensagens:gravacao:c1');
const pronto = new Blob(['ogg ficticio'], { type: 'audio/ogg' });
const fim = jest.fn();
let subida: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  limparCacheDaSessao();
  preparar.mockResolvedValue(pronto);
  iniciar.mockResolvedValue({ mensagemId: 'm1', urlDeEnvio: 'https://bucket.ficticio.test/envio' });
  concluir.mockResolvedValue({ id: 'm1' } as never);
  subida = jest.fn(() => Promise.resolve({ status: 200 }));
  global.fetch = subida as unknown as typeof fetch;
  guardarGravacao('c1', novaGravacao(new Blob(['webm ficticio']), 12));
});

it('toque duplo prepara e envia uma vez; enviada, sai da memória', async () => {
  await Promise.all([enviarGravacao('c1', fim), enviarGravacao('c1', fim)]);
  expect(preparar).toHaveBeenCalledTimes(1);
  expect(iniciar).toHaveBeenCalledTimes(1);
  expect(iniciar).toHaveBeenCalledWith('c1', expect.objectContaining({ tipoMime: 'audio/ogg', bytes: pronto.size }));
  expect(subida).toHaveBeenCalledWith('https://bucket.ficticio.test/envio', { method: 'PUT', headers: { 'Content-Type': 'audio/ogg' }, body: pronto, credentials: 'omit' });
  expect(fim.mock.calls).toEqual([[{ mensagem: { id: 'm1' } }]]);
  expect(guardada()).toBeUndefined();
});

it('falhou a subida: a gravação fica, e a nova tentativa usa o mesmo id e os mesmos bytes', async () => {
  subida.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await enviarGravacao('c1', fim);
  expect(guardada()).toMatchObject({ enviando: false, erro: 'O arquivo não subiu. Tente de novo.' });
  await enviarGravacao('c1', fim);
  expect(preparar).toHaveBeenCalledTimes(1);
  const [a, b] = iniciar.mock.calls.map(([, p]) => p);
  expect(b).toEqual(a);
  expect(guardada()).toBeUndefined();
});

it('falhou o preparo: nada chega à API e a gravação fica', async () => {
  preparar.mockRejectedValueOnce(new VozRecusada('preparo'));
  await enviarGravacao('c1', fim);
  expect(iniciar).not.toHaveBeenCalled();
  expect(guardada()?.erro).toMatch(/preparar o áudio/);
});

it('saiu da conta no meio do preparo: não envia com a conta seguinte nem devolve a gravação', async () => {
  preparar.mockImplementationOnce(async () => { limparCacheDaSessao(); return pronto; });
  await enviarGravacao('c1', fim);
  expect(iniciar).not.toHaveBeenCalled();
  expect(fim).not.toHaveBeenCalled();
  expect(guardada()).toBeUndefined();
});

it('descartar apaga só a da conversa', () => {
  guardarGravacao('c2', novaGravacao(new Blob(['outra']), 3));
  descartarGravacao('c1');
  expect(guardada()).toBeUndefined();
  expect(lerDaSessao('mensagens:gravacao:c2')).toBeDefined();
});
