import { ErroApi, requisicao } from '../api/cliente';
import { rotasDaLeitura, type LeituraDto } from '../api/leituras';
import { acompanharLeitura, leituraPendente } from './leitura';

jest.mock('../api/cliente', () => {
  class Erro extends Error { semConexao = false; }
  return { ErroApi: Erro, requisicao: jest.fn() };
});
jest.mock('../dominio/arquivoNoEditor', () => ({
  INTERVALO_DA_LEITURA_MS: 0,
  RecusaDaLeitura: class extends Error { override name = 'RecusaDaLeitura'; },
}));

const pedido = requisicao as jest.Mock;
const leitura = (estado: LeituraDto<string>['estado'], resultado: string | null = null, mensagem: string | null = null): LeituraDto<string> =>
  ({ id: 'l1', alvo: 'TREINO', estado, etapa: 'IA', erro: null, mensagem, resultado, criadaEm: '' });
const rotas = rotasDaLeitura<string>('/leituras');
const queda = () => Object.assign(new (ErroApi as unknown as new () => Error)(), { semConexao: true });

beforeEach(() => pedido.mockReset());

it('pergunta até ficar pronta e aguenta queda de conexão', async () => {
  pedido.mockResolvedValueOnce(leitura('LENDO')).mockRejectedValueOnce(queda()).mockResolvedValueOnce(leitura('PRONTA', 'ok'));
  const etapas: unknown[] = [];
  await expect(acompanharLeitura('a', leitura('NA_FILA'), rotas, { aoAndar: (e) => etapas.push(e) })).resolves.toBe('ok');
  expect(etapas.length).toBeGreaterThan(0);
  // Pronta e ainda não usada: reabrir a janela a encontra.
  expect(leituraPendente('a')).toBe('l1');
  expect(pedido).toHaveBeenLastCalledWith('/leituras/l1');
});

it('fechar a tela para de perguntar e guarda o id para retomar', async () => {
  await expect(acompanharLeitura('b', leitura('LENDO'), rotas, { parou: () => true })).resolves.toBeNull();
  expect(leituraPendente('b')).toBe('l1');
  expect(pedido).not.toHaveBeenCalled();
});

it('falha do servidor vira recusa com o texto dele', async () => {
  await expect(acompanharLeitura('c', leitura('FALHOU', null, 'Não deu.'), rotas)).rejects.toMatchObject({ name: 'RecusaDaLeitura', message: 'Não deu.' });
  expect(leituraPendente('c')).toBeUndefined();
});
