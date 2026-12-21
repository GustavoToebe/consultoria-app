import { alterarAlimento, catalogoAlimentosPorIds, salvarMedidasDoCatalogo } from '../../api/rotas';
import type { Alimento, CatalogoAlimento } from '../../api/tipos';
import { chaveDoItemDaTaco } from '../../dominio/taco';
import { gravarNaSessao, lerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_ALIMENTOS } from '../plano/cacheDosPlanos';
import { salvarMedidaNoAlimento } from './salvarMedidaNoAlimento';

jest.mock('../../api/rotas', () => ({
  alterarAlimento: jest.fn(),
  catalogoAlimentosPorIds: jest.fn(),
  salvarMedidasDoCatalogo: jest.fn(),
}));

/** Alimentos e números fictícios. */
const feijao: Alimento = {
  id: 'feijao', nome: 'Feijão fictício', baseQuantidade: 100, baseUnidade: 'g', kcal: 76, proteina: 4.8, carboidrato: 13.6, gordura: 0.5,
  fibra: 8.5, gramasPorUnidade: null, fonte: 'Rótulo', origem: 'MANUAL', fatorCorrecao: 1, fatorCoccao: 2.5, grupo: 'Leguminosas',
  medidasCaseiras: [{ nome: 'concha', quantidade: 80 }], criadoNaMontagem: true,
};
const catalogo: CatalogoAlimento = {
  id: 'taco-1', nome: 'Arroz da TACO fictício', baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28, gordura: 0.2,
  fonte: 'TACO 4ª ed.', grupo: null, codigoFonte: '1', tracos: [], fatorCorrecao: null, fatorCoccao: null,
  medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 25, padrao: true }], versaoDasMedidas: 'v-1',
};

beforeEach(() => {
  jest.clearAllMocks();
  limparCacheDaSessao();
});

it('alimento da biblioteca: PUT /alimentos inteiro com a medida nova no fim, e a lista da sessão atualizada', async () => {
  const salvo = { ...feijao, medidasCaseiras: [...feijao.medidasCaseiras!, { nome: 'colher de servir cheia', quantidade: 45 }] };
  jest.mocked(alterarAlimento).mockResolvedValue(salvo);
  gravarNaSessao(CHAVE_DOS_ALIMENTOS, [feijao]);
  await salvarMedidaNoAlimento(feijao, ' colher de  servir cheia ', 45);
  const { id: _id, origem: _origem, criadoNaMontagem: _criado, ...esperado } = feijao;
  expect(alterarAlimento).toHaveBeenCalledWith('feijao', { ...esperado, medidasCaseiras: salvo.medidasCaseiras });
  expect(catalogoAlimentosPorIds).not.toHaveBeenCalled();
  expect(lerDaSessao<Alimento[]>(CHAVE_DOS_ALIMENTOS)).toEqual([salvo]);
});

it('item da TACO: ajuste da consultoria com as medidas e a versão lidas agora, sem mexer na base', async () => {
  const doEditor: Alimento = { ...feijao, id: 'taco-1', origem: 'TACO', medidasCaseiras: [] };
  jest.mocked(catalogoAlimentosPorIds).mockResolvedValue([catalogo]);
  const salvo = { ...catalogo, medidasCaseiras: [...catalogo.medidasCaseiras!, { nome: 'concha', quantidade: 100 }], versaoDasMedidas: 'v-2' };
  jest.mocked(salvarMedidasDoCatalogo).mockResolvedValue(salvo);
  await salvarMedidaNoAlimento(doEditor, 'concha', 100);
  expect(catalogoAlimentosPorIds).toHaveBeenCalledWith(['taco-1']);
  expect(salvarMedidasDoCatalogo).toHaveBeenCalledWith('taco-1', {
    medidas: [{ nome: 'colher de sopa', quantidade: 25, padrao: true }, { nome: 'concha', quantidade: 100 }], versao: 'v-1',
  });
  expect(alterarAlimento).not.toHaveBeenCalled();
  expect(lerDaSessao<Alimento>(chaveDoItemDaTaco('taco-1'))?.medidasCaseiras).toEqual(salvo.medidasCaseiras);
});

it('falha da API sobe para a janela (que mostra o erro e não fecha)', async () => {
  jest.mocked(alterarAlimento).mockRejectedValue(new Error('falhou'));
  await expect(salvarMedidaNoAlimento(feijao, 'pires', 30)).rejects.toThrow('falhou');
});
