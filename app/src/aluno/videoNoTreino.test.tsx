/* eslint-disable @typescript-eslint/no-require-imports */
import { type ReactNode } from 'react';
import { Linking } from 'react-native';

import { semRede } from '../api/cliente';
import { exercicio, serie } from '../dominio/exemplosDeTreino.apoioTeste';
import { FormularioDaColeta } from './coleta/FormularioDaColeta';
import { ExercicioAluno } from './ExercicioAluno';

/**
 * O vídeo do YouTube dentro do app no celular (treino e coleta de avaliação): o toque abre a folha, o player só monta
 * depois de "Assistir aqui", fechar não perde o que estava na tela; outro link abre fora e sem rede só avisa.
 */
const mockAvisar = jest.fn();
jest.mock('../api/cliente', () => ({ ...jest.requireActual('../api/cliente'), semRede: jest.fn() }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ pacote: null, cardios: [], cardioEmAndamento: null }), useAparelhosDoAluno: () => ({ aparelhos: [], alterar: () => Promise.resolve(), resolverConflito: () => Promise.resolve() }), usePlacasDoExercicio: () => ({ emPlacas: false, pesoDaPlacaKg: null, definir: () => Promise.resolve({ ok: true }) }) }));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('../ui/ChipsDeFiltro', () => ({ ChipsDeUmaOpcao: () => null, ChipsMultiplos: () => null }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('./SeloComExplicacao', () => ({ SeloComExplicacao: () => null }));
jest.mock('./TipoDaSerieComExplicacao', () => ({ TipoDaSerieComExplicacao: () => null }));
jest.mock('../ui/Folha', () => ({
  Folha: ({ visivel, titulo, aoFechar, children }: { visivel: boolean; titulo: string; aoFechar: () => void; children: ReactNode }) =>
    visivel ? require('react').createElement('Folha', { titulo },
      require('react').createElement(require('react-native').Pressable, { accessibilityLabel: `Fechar ${titulo}`, onPress: aoFechar }), children) : null,
}));
jest.mock('../comunidade/PlayerDeVideo', () => ({ PlayerDeVideo: ({ id }: { id: string }) => require('react').createElement('Player', { id }) }));
jest.mock('../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: ({ children }: { children?: ReactNode }) => children }));
jest.mock('../ui/Campos', () => ({
  ...jest.requireActual('../ui/Campos'),
  CampoData: () => null,
  CampoNumerico: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string | null; aoMudar: (v: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor ?? '', onChangeText: aoMudar }),
}));
jest.mock('../ui/CampoQueCresce', () => ({ CampoQueCresce: () => null }));
jest.mock('../ui/EspacosDeFoto', () => ({ EspacosDeFoto: () => null }));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../tema/tokens').coresDeIdentificacao(require('../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const YOUTUBE = 'https://www.youtube.com/watch?v=abcDEF12345';
const PLAYLIST = 'https://www.youtube.com/playlist?list=exemplo';
const OUTRO_SITE = 'https://video.exemplo.invalid/aula';

const montados: Arvore[] = [];
const abrirUrl = jest.spyOn(Linking, 'openURL');
beforeEach(() => {
  jest.mocked(semRede).mockResolvedValue(false);
  abrirUrl.mockReset().mockResolvedValue(true);
  mockAvisar.mockReset();
});
afterEach(async () => {
  await Renderer.act(async () => montados.splice(0).forEach((m) => m.unmount()));
});

async function montar(elemento: React.ReactElement) {
  let r!: Arvore;
  await Renderer.act(async () => { r = Renderer.create(elemento); });
  montados.push(r);
  return r;
}
const treino = (videoUrl: string) => montar(
  <ExercicioAluno exercicio={exercicio('ex', { nome: 'Remada', videoUrl, series: [serie('s1')] })} data="2026-11-03" cargaDoDia={null} ultima={null}
    registroDe={() => undefined} config={{ arredondamentoKg: 0.5, tipoTrabalho: 'WS' }} aoMudarCargaDoDia={jest.fn()} aoRegistrar={jest.fn()} chaveDaExecucao={(uid) => uid} />,
);
const coleta = (videoUrl: string, videoNaPagina = false) => montar(
  <FormularioDaColeta videoNaPagina={videoNaPagina}
    coleta={{ id: 'c', situacao: 'PEDIDA', medidas: ['cintura'], vistas: [], fotos: [], fotosHabilitadas: false, unidade: 'CM', instrucoes: null, videoUrl } as never}
    subirFoto={jest.fn()} enviar={jest.fn()} aoEnviado={jest.fn()} />,
);

const alvos = (r: Arvore, rotulo: string) => r.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
const tocar = (r: Arvore, rotulo: string) => Renderer.act(async () => {
  const [alvo] = alvos(r, rotulo);
  if (!alvo) throw new Error(`Sem "${rotulo}"`);
  alvo.props.onPress();
});
const quantos = (r: Arvore, tipo: string) => r.root.findAll((n) => String(n.type) === tipo).length;

describe.each([
  { onde: 'no treino', abrirTela: treino, botao: 'Vídeo de Remada', nome: 'Remada', folha: 'Vídeo' },
  { onde: 'na coleta', abrirTela: coleta, botao: 'Ver vídeo de instrução', nome: 'Vídeo de instrução', folha: 'Vídeo de instrução' },
])('vídeo do YouTube $onde', ({ abrirTela, botao, nome, folha }) => {
  it('abre a folha sem sair do app, o player só depois do toque e fechar o desmonta', async () => {
    const r = await abrirTela(YOUTUBE);
    expect(quantos(r, 'Folha')).toBe(0);
    await tocar(r, botao);
    expect(quantos(r, 'Folha')).toBe(1);
    expect(quantos(r, 'Player')).toBe(0);
    expect(abrirUrl).not.toHaveBeenCalled();
    await tocar(r, `Assistir aqui: ${nome}`);
    expect(quantos(r, 'Player')).toBe(1);
    await tocar(r, `Abrir no YouTube: ${nome}`);
    expect(abrirUrl).toHaveBeenCalledWith(YOUTUBE);
    await tocar(r, `Fechar ${folha}`);
    expect(quantos(r, 'Folha')).toBe(0);
    expect(quantos(r, 'Player')).toBe(0);
  });

  it('sem rede só avisa: nenhuma folha, e o botão continua para tentar de novo', async () => {
    jest.mocked(semRede).mockResolvedValueOnce(true);
    const r = await abrirTela(YOUTUBE);
    await tocar(r, botao);
    expect(quantos(r, 'Folha')).toBe(0);
    expect(mockAvisar).toHaveBeenCalledWith('O vídeo precisa de internet.');
    await tocar(r, botao);
    expect(quantos(r, 'Folha')).toBe(1);
  });
});

it.each([
  { onde: 'no treino (link do YouTube sem id de vídeo)', abrirTela: treino, botao: 'Vídeo de Remada', url: PLAYLIST },
  { onde: 'na coleta (outro site)', abrirTela: coleta, botao: 'Ver vídeo de instrução', url: OUTRO_SITE },
])('$onde abre fora do app, sem folha', async ({ abrirTela, botao, url }) => {
  const r = await abrirTela(url);
  await tocar(r, botao);
  expect(abrirUrl).toHaveBeenCalledWith(url);
  expect(quantos(r, 'Folha')).toBe(0);
});

it('no convite público o vídeo entra na própria página, sem folha, e o mesmo botão fecha', async () => {
  const r = await coleta(YOUTUBE, true);
  await tocar(r, 'Ver vídeo de instrução');
  expect(quantos(r, 'Folha')).toBe(0);
  await tocar(r, 'Assistir aqui: Vídeo de instrução');
  expect(quantos(r, 'Player')).toBe(1);
  await tocar(r, 'Fechar vídeo');
  expect(quantos(r, 'Player')).toBe(0);
});

it('a medida digitada na coleta continua depois de ver o vídeo', async () => {
  const r = await coleta(YOUTUBE);
  const campo = () => r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0]!;
  await Renderer.act(async () => campo().props.onChangeText('80'));
  await tocar(r, 'Ver vídeo de instrução');
  await tocar(r, 'Fechar Vídeo de instrução');
  expect(campo().props.value).toBe('80');
});
