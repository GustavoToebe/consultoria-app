/* eslint-disable @typescript-eslint/no-require-imports */
import { useState, type ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { publicarNoMuralDoAluno } from '../api/comunidade';
import type { RascunhoDoPost } from '../dominio/comunidade';
import type { AnexosDoTreino } from './anexosDoTreino';
import { fotosDoTreino } from './anexosDoTreino';
import { FolhaNovaPublicacao } from './FolhaNovaPublicacao';
import { enviarImagemAoMural, rotasDaFotoDoMural } from './fotosDoMural';

/** A folha com a regra de verdade e as peças de UI trocadas por nós simples: o cartão do treino e as fotos do treino. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('../api/cliente', () => ({ ErroApi: require('@plataforma/web').ErroApi }));
jest.mock('../api/comunidade', () => ({ publicarNoMuralDoAluno: jest.fn().mockResolvedValue({}), publicarNoMuralDaEquipe: jest.fn() }));
jest.mock('../aluno/atualizacao/fotos/prepararFoto', () => ({ FotoRecusada: class extends Error {} }));
jest.mock('./fotosDoMural', () => ({
  enviarImagemAoMural: jest.fn(),
  escolherEEnviarFotoDoMural: jest.fn(),
  rotasDaFotoDoMural: { aluno: { apagar: jest.fn().mockResolvedValue(undefined), baixar: jest.fn() }, equipe: {} },
}));
jest.mock('./anexosDoTreino', () => ({ fotosDoTreino: jest.fn() }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO }) }));
jest.mock('../ui/Folha', () => ({
  Folha: ({ children, rodape }: { children?: ReactNode; rodape?: ReactNode }) => require('react').createElement(require('react-native').View, null, children, rodape),
}));
const pressionavel = (rotulo: string, aoTocar: () => void, desabilitado?: boolean) =>
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, disabled: !!desabilitado, onPress: aoTocar });
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) => pressionavel(rotulo, aoTocar, desabilitado),
}));
jest.mock('../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) => pressionavel(rotulo, aoTocar, desabilitado),
}));
jest.mock('../ui/Campo', () => ({ Campo: () => null, MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro) }));
jest.mock('../ui/Campos', () => ({ CampoData: () => null, Interruptor: () => null }));
jest.mock('../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../ui/Estados', () => ({ Alerta: () => null, MensagemErro: () => null }));
jest.mock('../ui/ImagemProtegida', () => ({ ImagemProtegida: () => null }));
jest.mock('../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: ({ children }: { children?: ReactNode }) => children }));
jest.mock('./CampoDaCapa', () => ({ CampoDaCapa: () => null }));
jest.mock('./EscolhaDoGrupo', () => ({ EscolhaDoGrupo: () => null }));
jest.mock('./useFecharComAviso', () => ({ useFecharComAviso: (_v: boolean, _a: boolean, descartar: () => void) => ({ fechar: descartar, aviso: null }) }));

const DO_TREINO: AnexosDoTreino = {
  cartao: 'data:image/png;base64,CARTAO', cartaoId: 'cartao-1', cartaoComFoto: false, sessaoId: 's1', locais: [], noServidor: true,
};
const FOTOS = [{ id: 't1', uri: 'data:image/jpeg;base64,UM' }, { id: 't2', uri: 'data:image/jpeg;base64,DOIS' }];
const ABERTO: RascunhoDoPost = { tipo: 'RESULTADO', texto: 'Treino concluído: Treino A.', fotoIds: ['cartao-1'] };

function Teste({ inicial }: { inicial: RascunhoDoPost }) {
  const [rascunho, setRascunho] = useState(inicial);
  return (
    <FolhaNovaPublicacao visivel papel="aluno" rascunho={rascunho} aoMudar={setRascunho} inicial={inicial} comFotos online
      doTreino={DO_TREINO} aoFechar={() => undefined} aoPublicar={() => undefined} />
  );
}

async function montar(inicial: RascunhoDoPost = ABERTO) {
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<Teste inicial={inicial} />); });
  return r;
}

const porRotulo = (r: ReactTestRenderer, rotulo: string) => r.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
const tocar = async (r: ReactTestRenderer, rotulo: string) => { await act(async () => { porRotulo(r, rotulo)[0]!.props.onPress(); }); };
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').map((n) => n.props.children).flat().join(' | ');
const caixa = (r: ReactTestRenderer, n: number) => porRotulo(r, `Foto ${n} do treino`)[0]!;

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  jest.clearAllMocks();
  (fotosDoTreino as jest.Mock).mockResolvedValue(FOTOS);
  (enviarImagemAoMural as jest.Mock).mockResolvedValue('copia-1');
});

it('abre com o cartão anexado (1/4) e as fotos do treino desmarcadas, com o aviso', async () => {
  const r = await montar();
  expect(porRotulo(r, 'Tirar o cartão')).toHaveLength(1);
  expect(porRotulo(r, 'Anexar o cartão')).toHaveLength(0);
  expect(textos(r)).toContain('1/4 fotos');
  expect(textos(r)).toContain('Todos da comunidade vão ver');
  expect(caixa(r, 1).props.accessibilityState.checked).toBe(false);
  expect(caixa(r, 2).props.accessibilityState.checked).toBe(false);
  expect(enviarImagemAoMural).not.toHaveBeenCalled();
});

it('tirar o cartão apaga a pendente, libera a vaga e oferece anexar de novo', async () => {
  const r = await montar();
  await tocar(r, 'Tirar o cartão');
  expect(rotasDaFotoDoMural.aluno.apagar).toHaveBeenCalledWith('cartao-1');
  expect(textos(r)).toContain('0/4 fotos');
  expect(porRotulo(r, 'Anexar o cartão')).toHaveLength(1);
  await tocar(r, 'Anexar o cartão');
  expect(enviarImagemAoMural).toHaveBeenCalledWith('data:image/png;base64,CARTAO', 'aluno');
  expect(porRotulo(r, 'Tirar o cartão')).toHaveLength(1);
});

it('marcar uma foto do treino envia uma cópia e publica com o cartão primeiro', async () => {
  const r = await montar();
  await tocar(r, 'Foto 1 do treino');
  expect(enviarImagemAoMural).toHaveBeenCalledWith('data:image/jpeg;base64,UM', 'aluno');
  expect(caixa(r, 1).props.accessibilityState.checked).toBe(true);
  expect(textos(r)).toContain('2/4 fotos');
  await tocar(r, 'Publicar');
  expect(publicarNoMuralDoAluno).toHaveBeenCalledWith({ tipo: 'RESULTADO', texto: 'Treino concluído: Treino A.', fotoIds: ['cartao-1', 'copia-1'] });
  // Desmarcar apaga só a cópia.
  await tocar(r, 'Foto 1 do treino');
  expect(rotasDaFotoDoMural.aluno.apagar).toHaveBeenCalledWith('copia-1');
  expect(caixa(r, 1).props.accessibilityState.checked).toBe(false);
});

it('com 4 fotos (o cartão conta), as do treino não marcam até liberar uma vaga', async () => {
  const r = await montar({ ...ABERTO, fotoIds: ['cartao-1', 'p1', 'p2', 'p3'] });
  expect(textos(r)).toContain('4/4 fotos');
  expect(caixa(r, 1).props.disabled).toBe(true);
  expect(caixa(r, 1).props.accessibilityHint).toBe('Até 4 fotos por publicação.');
  await tocar(r, 'Tirar o cartão');
  expect(caixa(r, 1).props.disabled).toBe(false);
});
