import { requisicao } from './cliente';
import { encerrarSinalAberto, enviarSinal, treinandoAgora } from './treinoAoVivo';

jest.mock('./cliente', () => ({ requisicao: jest.fn(() => Promise.resolve()) }));

const pedidos = requisicao as jest.Mock;
const treino = { planoVersaoId: 'v', sessaoUid: 's', data: '2026-10-19', exercicioUid: null, iniciadoEm: null };

test('o fim do sinal aberto não renova a sessão nem repete, e só vai uma vez', async () => {
  await encerrarSinalAberto();
  expect(pedidos).not.toHaveBeenCalled();

  await enviarSinal(treino, true);
  await encerrarSinalAberto();
  await encerrarSinalAberto();

  expect(pedidos.mock.calls.map(([, o]) => [o.corpo.ativo, o.semRenovar, o.semRepetir])).toEqual([[true, false, true], [false, true, true]]);
  expect(pedidos.mock.calls[1][1].corpo.sequencia).toBeGreaterThan(pedidos.mock.calls[0][1].corpo.sequencia);
});

test('a consulta do painel falha na hora, para o aviso aparecer', async () => {
  pedidos.mockClear();
  await treinandoAgora(false);
  expect(pedidos).toHaveBeenCalledWith('/painel/treinando-agora?meus=false', { semRepetir: true });
});
