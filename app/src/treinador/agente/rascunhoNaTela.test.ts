import { ErroApi } from '../../api/cliente';
import type { PlanoResumo } from '../../api/tipos';
import { limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { chaveDoItem, gravarItem, limparSessaoDaPasta } from '../plano/sessaoDaPasta';
import { publicarRascunho } from './rascunhoNaTela';

const mockPlano = jest.fn();
const mockPublicar = jest.fn();
jest.mock('../../api/rotas', () => ({ plano: (...a: unknown[]) => mockPlano(...a), publicarPlano: (...a: unknown[]) => mockPublicar(...a) }));
jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: jest.fn() }));
jest.mock('../../ui/usePadraoDoEditor', () => ({ buscarPadraoDoEditor: jest.fn(), CHAVE_DO_PADRAO_DO_EDITOR: 'padrao' }));

// Só dados fictícios.
const detalhe = (versao: number) => ({ plano: { id: 'p1', alunoId: 'a1', pastaId: 'pa1', titulo: 'Treino fictício', versao, versaoPublicada: 1 }, versoes: [], rascunho: { sessoes: [] } });

beforeEach(() => {
  limparCacheDaSessao();
  limparSessaoDaPasta();
  mockPlano.mockReset().mockResolvedValue(detalhe(5));
  mockPublicar.mockReset().mockResolvedValue(detalhe(6));
});

describe('publicar pelos cartões do assistente', () => {
  it('cartão de publicação: vai a versão do cartão, mesmo com o app já numa mais nova', async () => {
    gravarItem(chaveDoItem('treino', 'p1'), { tipo: 'treino', id: 'p1', plano: detalhe(5).plano as unknown as PlanoResumo, versao: 5, pendente: false, salvoAs: null, falha: null, conflito: false });
    await expect(publicarRascunho('treino', 'p1', false, { mensagemId: 'm1', versao: 3 })).resolves.toEqual({ tipo: 'publicado', numero: 1 });
    expect(mockPublicar).toHaveBeenCalledWith('treino', 'p1', 3, false, undefined, 'm1');
  });

  it('rascunho mudado depois do cartão: conflito, sem tentar com outra versão', async () => {
    mockPublicar.mockRejectedValue(new ErroApi(409, 'CONFLITO_EDICAO', 'O plano mudou.'));
    await expect(publicarRascunho('treino', 'p1', false, { mensagemId: 'm1', versao: 3 })).resolves.toEqual({ tipo: 'conflito' });
    expect(mockPublicar).toHaveBeenCalledTimes(1);
  });

  it('cartão de alteração: sem versão, publica o rascunho de agora', async () => {
    await publicarRascunho('treino', 'p1', true, { mensagemId: 'm2' });
    expect(mockPublicar).toHaveBeenCalledWith('treino', 'p1', 5, true, undefined, 'm2');
  });
});
