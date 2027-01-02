/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { prepararArquivo } from '../exames/escolherArquivoDoExame';
import { LiberacoesMedicas } from './LiberacoesMedicas';

/** Folha da liberação fechada enquanto o arquivo é preparado: a cópia temporária não fica no aparelho (dado de saúde). */
jest.mock('../api/rotas', () => ({}));
jest.mock('lucide-react-native', () => ({ Camera: () => null, FileText: () => null, FileUp: () => null, Trash2: () => null }));
jest.mock('../api/exames', () => ({ corpoDosArquivos: jest.fn() }));
jest.mock('../exames/baixarOriginal', () => ({ baixarOriginal: jest.fn() }));
jest.mock('../exames/escolherArquivoDoExame', () => ({
  candidatoDoFile: jest.fn(), escolherArquivos: jest.fn(async () => [{ nome: 'ficticio.pdf' }]), escolherFotosDoAparelho: jest.fn(), prepararArquivo: jest.fn(),
}));
jest.mock('./cacheDaFicha', () => ({
  useCarregarDaFicha: () => ({ dados: { arquivoHabilitado: true, liberacoes: [] }, erro: null, carregando: false, recarregar: jest.fn() }),
}));
jest.mock('../aluno/useDiaDeHoje', () => ({ useHojeEmBrasilia: () => '2026-10-19' }));
jest.mock('../comunidade/useFecharComAviso', () => ({ useFecharComAviso: (_v: boolean, _s: boolean, aoFechar: () => void) => ({ fechar: aoFechar, aviso: null }) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: {} }) }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar?: () => void }) => require('react').createElement('Botao', { rotulo, onPress: aoTocar }),
}));
jest.mock('../ui/AreaDeEnvio', () => ({
  AreaDeEnvio: ({ aoEscolher }: { aoEscolher: () => void }) => require('react').createElement('Botao', { rotulo: 'Escolher arquivo', onPress: aoEscolher }),
}));
jest.mock('../ui/Folha', () => ({
  Folha: ({ children, rodape }: { children?: unknown; rodape?: unknown }) => require('react').createElement('Folha', null, children, rodape),
}));
jest.mock('../ui/DicaDoBotao', () => ({ DicaDoBotao: () => null }));
jest.mock('./financeiro/CampoDaConta', () => ({ ComRotulo: ({ children }: { children?: unknown }) => children }));
jest.mock('../ui/Campos', () => ({ CampoData: () => null }));
jest.mock('../ui/AtalhoDeData', () => ({ AtalhoDeData: () => null }));
jest.mock('../ui/Texto', () => ({ Texto: () => null }));
jest.mock('../ui/Divisor', () => ({ Divisor: () => null }));
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../ui/Estados', () => ({ MensagemErro: () => null }));
jest.mock('../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../ui/Selo', () => ({ Selo: () => null }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const tocar = async (r: ReactTestRenderer, rotulo: string) => {
  await act(async () => { r.root.find((n) => (n.type as unknown) === 'Botao' && n.props.rotulo === rotulo).props.onPress(); });
};

it('o arquivo que fica pronto depois de a folha fechar é descartado', async () => {
  let entregar!: (a: unknown) => void;
  (prepararArquivo as jest.Mock).mockReturnValue(new Promise((r) => { entregar = r; }));
  const descartar = jest.fn(async () => {});
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<LiberacoesMedicas alunoId="aluno-1" podeAlterar />); });
  await tocar(r, 'Registrar liberação');
  await tocar(r, 'Escolher arquivo');
  await tocar(r, 'Cancelar');
  await act(async () => { entregar({ nome: 'ficticio.pdf', descartar }); });
  expect(descartar).toHaveBeenCalledTimes(1);
});
