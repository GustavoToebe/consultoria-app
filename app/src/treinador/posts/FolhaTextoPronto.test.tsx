/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { novoPost } from '../../dominio/post';
import { AreaDeEnvio } from '../../ui/AreaDeEnvio';
import { FolhaTextoPronto } from './FolhaTextoPronto';

interface Foto { uri: string; bytes: number; arquivo: null }
const foto = (n: number): Foto => ({ uri: `data:imagem-ficticia-${n}`, bytes: 10, arquivo: null });
let mockLote = 0;
const mockPreparar = jest.fn(async (arquivos: readonly File[]) => ({ fotos: arquivos.map(() => foto(++mockLote)), recusa: null as string | null, recusadas: [] as { nome: string; motivo: string }[] }));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('../../aluno/atualizacao/fotos/prepararFoto', () => ({
  FotoRecusada: class extends Error {}, escolherFotos: jest.fn(), escolherArquivosDeFoto: async () => [], prepararArquivosDeFoto: (a: File[]) => mockPreparar(a),
}));
jest.mock('./postsParaLer', () => ({ descartarPrints: jest.fn() }));
jest.mock('./AjusteDoTexto', () => ({ useAjusteDoTexto: () => ({ proposta: null, ajustando: false }) }));
jest.mock('./EscolhaDoEstilo', () => ({ EscolhaDoEstilo: () => null }));
jest.mock('./PreviaDaPagina', () => ({ PreviaDaPagina: () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 1, item: 1 }, fatorTexto: 1 }) }));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ children, rodape }: { children?: ReactNode; rodape?: ReactNode }) => require('react').createElement(require('react-native').View, null, children, rodape),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Campo', () => ({ Campo: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
const original = Platform.OS;
beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; Platform.OS = 'web'; });
afterAll(() => { Platform.OS = original; });
beforeEach(() => mockPreparar.mockClear());

const MARCA = { nome: 'Consultoria Fictícia', corPrimaria: '#335577' } as unknown as Parameters<typeof FolhaTextoPronto>[0]['marca'];
async function abrir(): Promise<Raiz> {
  let raiz!: Raiz;
  await Renderer.act(async () => {
    raiz = Renderer.create(<FolhaTextoPronto documento={novoPost(MARCA, { titulo: '' }).documento} marca={MARCA} comOver={false} aoUsar={jest.fn()} aoFechar={jest.fn()} />);
  });
  return raiz;
}
const textos = (raiz: Raiz) => JSON.stringify(raiz.toJSON());
const comRotulo = (raiz: Raiz, rotulo: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
const arquivos = (quantos: number) => Array.from({ length: quantos }, (_, i) => ({ name: `f${i + 1}.png` }) as File);
const soltarNaArea = (raiz: Raiz, lista: File[]) => Renderer.act(async () => { raiz.root.findByType(AreaDeEnvio).props.aoSoltar(lista); });

it('sem imagem: a área de envio padrão, com os limites da imagem do post', async () => {
  const raiz = await abrir();
  expect(raiz.root.findByType(AreaDeEnvio).props).toMatchObject({ oQue: 'as imagens', botao: 'Escolher imagens', varios: true, formatos: 'JPG, PNG ou HEIC', limite: 'até 10 imagens; o app reduz cada uma a 700 KB' });
  expect(textos(raiz)).toContain('Uma por página, na ordem, a partir da segunda.');
});

it('com imagem: a grade no lugar da área, e "Adicionar mais" no último quadro', async () => {
  const raiz = await abrir();
  await soltarNaArea(raiz, arquivos(3));
  expect(raiz.root.findAllByType(AreaDeEnvio)).toHaveLength(0);
  const itens = raiz.root.findAll((n) => n.props.role === 'listitem' && typeof n.type === 'string');
  expect(itens).toHaveLength(4);
  expect(itens[3].findAll((n) => n.props.accessibilityLabel === 'Adicionar mais imagens').length).toBeGreaterThan(0);
  await Renderer.act(async () => { comRotulo(raiz, 'Tirar a imagem 3')[0].props.onPress(); });
  expect(comRotulo(raiz, 'Tirar a imagem 3')).toHaveLength(0);
});

it('o que não entra aparece com o nome: formato e quantidade', async () => {
  const raiz = await abrir();
  mockPreparar.mockResolvedValueOnce({ fotos: [], recusa: 'x', recusadas: [{ nome: 'nota.txt', motivo: 'Este formato de foto não é aceito.' }] });
  await soltarNaArea(raiz, arquivos(1));
  expect(raiz.root.findByType(AreaDeEnvio).props.erros).toEqual([{ nome: 'nota.txt', motivo: 'Este formato de foto não é aceito.' }]);
  await soltarNaArea(raiz, arquivos(12));
  expect(mockPreparar).toHaveBeenLastCalledWith(expect.objectContaining({ length: 10 }));
  expect(textos(raiz)).toContain('f11.png, f12.png');
  expect(textos(raiz)).toContain('O post tem até 10 imagens.');
});
