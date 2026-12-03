/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio } from '../../dominio/exemplosDeTreino.apoioTeste';
import { FolhaNomeEVideo } from './FolhaNomeEVideo';

/** "Nome de exibição e vídeo": os campos do cartão, cada mudança direto no plano, erro do nome vazio e do link. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/Folha', () => ({
  LARGURA_FOLHA: 600,
  Folha: (p: { titulo: string; children?: unknown; rodape?: unknown }) => require('react').createElement(require('react-native').View, { testID: `folha ${p.titulo}` }, p.children, p.rodape),
}));
jest.mock('../../ui/Botao', () => ({ Botao: (p: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').View, { testID: `botao ${p.rotulo}`, aoTocar: p.aoTocar }) }));
jest.mock('../../ui/Campo', () => ({ Campo: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}`, campo: p }) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
interface PropsDoCampo { valor: string; erro?: string; aoMudar: (t: string) => void }

function montar(e: ExercicioPlano) {
  const aoMudar = jest.fn();
  const aoFechar = jest.fn();
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<FolhaNomeEVideo exercicio={e} aoMudar={aoMudar} aoFechar={aoFechar} />); });
  const campo = (r: string) => raiz.root.find((n) => n.props.testID === `campo ${r}` && typeof n.type === 'string').props.campo as PropsDoCampo;
  return { raiz, campo, aoMudar, aoFechar };
}

describe('FolhaNomeEVideo', () => {
  it('nome e vídeo vão ao plano; link vazio vira nulo; Concluir fecha', () => {
    const { raiz, campo, aoMudar, aoFechar } = montar(exercicio('e', { nome: 'Supino' }));
    Renderer.act(() => campo('Nome de exibição').aoMudar('Supino reto'));
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ nome: 'Supino reto' }));
    Renderer.act(() => campo('Vídeo (link do YouTube, opcional)').aoMudar('  '));
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ videoUrl: null }));
    Renderer.act(() => raiz.root.find((n) => n.props.testID === 'botao Concluir' && typeof n.type === 'string').props.aoTocar());
    expect(aoFechar).toHaveBeenCalled();
  });

  it('nome vazio e link que não é do YouTube mostram o erro no campo', () => {
    const { campo } = montar(exercicio('e', { nome: '', videoUrl: 'http://exemplo.invalido' }));
    expect(campo('Nome de exibição').erro).toBeTruthy();
    expect(campo('Vídeo (link do YouTube, opcional)').erro).toBeTruthy();
  });
});
