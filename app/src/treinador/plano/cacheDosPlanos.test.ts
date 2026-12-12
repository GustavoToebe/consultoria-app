import type { PlanoDetalhe, PlanoResumo } from '../../api/tipos';
import { buscarNaRede, donoDaSessao, gravarNaSessao, lerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import {
  buscarPlanoNaSessao, chaveDasListas, chaveDoPlano, conferirComALista, guardarPlanoSalvo, planoNaSessao, resumoNaSessao, revalidacaoEntra,
} from './cacheDosPlanos';

const mockPlanoDaRede = jest.fn();
jest.mock('../../api/rotas', () => ({
  plano: (...args: unknown[]) => mockPlanoDaRede(...args),
  aluno: jest.fn(), listarAlimentos: jest.fn(), listarErgogenicos: jest.fn(), listarExercicios: jest.fn(), listarPlanos: jest.fn(),
}));
jest.mock('../../ui/usePadraoDoEditor', () => ({ buscarPadraoDoEditor: jest.fn(), CHAVE_DO_PADRAO_DO_EDITOR: 'padrao' }));

// Só dados fictícios.
const resumo = (versao: number, extra: Partial<PlanoResumo> = {}) => ({
  id: 'p1', alunoId: 'a1', pastaId: 'pa1', titulo: 'Treino fictício', versao, versaoPublicada: null, ...extra,
}) as unknown as PlanoResumo;
const detalhe = (versao: number, extra: Partial<PlanoResumo> = {}) =>
  ({ plano: resumo(versao, extra), versoes: [], rascunho: { sessoes: [] } }) as unknown as PlanoDetalhe<unknown>;

beforeEach(() => {
  limparCacheDaSessao();
  mockPlanoDaRede.mockReset();
});

describe('cache dos planos', () => {
  it('salvar troca o detalhe guardado e o resumo nas listas da pasta (selo do seletor e da Folha)', () => {
    gravarNaSessao(chaveDoPlano('treino', 'p1'), detalhe(1));
    gravarNaSessao(chaveDasListas('treino', 'a1', 0), [resumo(1), resumo(1, { id: 'p2' })]);
    guardarPlanoSalvo('treino', detalhe(2, { versaoPublicada: 2 }));
    expect(planoNaSessao('treino', 'p1')?.plano.versao).toBe(2);
    const lista = lerDaSessao<PlanoResumo[]>(chaveDasListas('treino', 'a1', 0)) ?? [];
    expect(lista.map((p) => [p.id, p.versaoPublicada])).toEqual([['p1', 2], ['p2', null]]);
    expect(resumoNaSessao('treino', 'p2')?.id).toBe('p2');
  });

  it('a lista fresca com versão mais nova derruba o detalhe guardado (publicado pela Folha, salvo em outra aba)', () => {
    gravarNaSessao(chaveDoPlano('treino', 'p1'), detalhe(1));
    conferirComALista('treino', [resumo(1)]);
    expect(planoNaSessao('treino', 'p1')).toBeDefined();
    conferirComALista('treino', [resumo(3)]);
    expect(planoNaSessao('treino', 'p1')).toBeUndefined();
  });

  it('o guardado vale 15 s; "Recarregar" (forcar) sempre vai à rede', async () => {
    mockPlanoDaRede.mockResolvedValue(detalhe(1));
    await buscarPlanoNaSessao('treino', 'p1');
    await buscarPlanoNaSessao('treino', 'p1');
    expect(mockPlanoDaRede).toHaveBeenCalledTimes(1);
    await buscarPlanoNaSessao('treino', 'p1', true);
    expect(mockPlanoDaRede).toHaveBeenCalledTimes(2);
  });

  it('a revalidação nunca passa por cima de edição local nem de salvamento em curso', () => {
    const base = { versaoNaTela: 1, versaoDoServidor: 2, temAlteracao: false, salvando: false };
    expect(revalidacaoEntra(base)).toBe(true);
    expect(revalidacaoEntra({ ...base, temAlteracao: true })).toBe(false);
    expect(revalidacaoEntra({ ...base, salvando: true })).toBe(false);
    expect(revalidacaoEntra({ ...base, versaoDoServidor: 1 })).toBe(false);
  });
});

describe('cache da sessão', () => {
  it('sair da conta apaga tudo, e a resposta que estava em voo não volta', async () => {
    let entregar: (v: unknown) => void = () => undefined;
    const emVoo = buscarNaRede('aluno:a1', () => new Promise((r) => { entregar = r; }));
    gravarNaSessao(chaveDoPlano('dieta', 'p9'), detalhe(1));
    limparCacheDaSessao();
    entregar({ nome: 'Aluno fictício' });
    await emVoo;
    expect(lerDaSessao('aluno:a1')).toBeUndefined();
    expect(planoNaSessao('dieta', 'p9')).toBeUndefined();
  });

  it('outra conta começa do zero', () => {
    donoDaSessao('u1');
    gravarNaSessao('aluno:a1', { nome: 'Aluno fictício' });
    donoDaSessao('u1');
    expect(lerDaSessao('aluno:a1')).toBeDefined();
    donoDaSessao('u2');
    expect(lerDaSessao('aluno:a1')).toBeUndefined();
  });

  it('pedidos iguais em voo viram um só', async () => {
    const buscar = jest.fn().mockResolvedValue(1);
    await Promise.all([buscarNaRede('x', buscar), buscarNaRede('x', buscar)]);
    expect(buscar).toHaveBeenCalledTimes(1);
  });
});
