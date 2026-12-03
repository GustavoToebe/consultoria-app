/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio } from '../../dominio/exemplosDeTreino.apoioTeste';
import { FolhaAlternativasDoExercicio } from './FolhaAlternativasDoExercicio';

/** "Alternativas de troca": chips com remover e trocar em todas; "Adicionar" fecha esta folha antes de abrir a da biblioteca. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Folha', () => ({
  LARGURA_FOLHA: 600,
  Folha: (p: { titulo: string; children?: unknown }) => require('react').createElement(require('react-native').View, { testID: `folha ${p.titulo}` }, p.children),
}));
jest.mock('../../ui/Botao', () => ({ Botao: (p: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').View, { testID: `botao ${p.rotulo}`, aoTocar: p.aoTocar }) }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: (p: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').View, { testID: `icone ${p.rotulo}`, aoTocar: p.aoTocar }) }));
jest.mock('../../ui/Campo', () => ({ MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const principal = exercicio('e', { nome: 'Supino', exercicioId: 'id-supino', alternativas: [{ exercicioId: 'id-halter', nome: 'Supino com halter', videoUrl: null }] });

function montar(e: ExercicioPlano) {
  const p = { aoMudar: jest.fn(), aoAdicionar: jest.fn(), aoTrocarEmTodas: jest.fn(), aoFechar: jest.fn() };
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<FolhaAlternativasDoExercicio exercicio={e} {...p} />); });
  const tocar = (id: string) => Renderer.act(() => raiz.root.find((n) => n.props.testID === id && typeof n.type === 'string').props.aoTocar());
  return { raiz, tocar, ...p };
}

describe('FolhaAlternativasDoExercicio', () => {
  it('título com a contagem; remover tira a alternativa; trocar em todas passa a escolhida', () => {
    const { raiz, tocar, aoMudar, aoTrocarEmTodas } = montar(principal);
    expect(raiz.root.findAll((n) => n.props.testID === 'folha Alternativas de troca · 1 de 3').length).toBeGreaterThan(0);
    tocar('icone Remover a alternativa Supino com halter');
    expect((aoMudar.mock.calls.at(-1)?.[0] as ExercicioPlano).alternativas ?? []).toEqual([]);
    tocar('icone Trocar em todas as sessões: Supino por Supino com halter');
    expect(aoTrocarEmTodas).toHaveBeenCalledWith(principal.alternativas![0]);
  });

  it('adicionar fecha a folha e abre a da biblioteca', () => {
    const { tocar, aoAdicionar, aoFechar } = montar(principal);
    tocar('botao Adicionar alternativa');
    expect(aoFechar).toHaveBeenCalled();
    expect(aoAdicionar).toHaveBeenCalled();
  });

  it('fora da biblioteca: sem "trocar em todas"', () => {
    const { raiz } = montar({ ...principal, exercicioId: null });
    expect(raiz.root.findAll((n) => String(n.props.testID).startsWith('icone Trocar em todas'))).toHaveLength(0);
  });
});
