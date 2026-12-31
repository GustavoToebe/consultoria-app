import { router } from 'expo-router';

import { ConfirmarSaida } from './ConfirmarSaida';

const mockResumo = jest.fn();
const mockRascunhos = jest.fn();
let mockEhDesktop = true;
let mockPainel: { mensagem: string; perigo: boolean; titulo: string; rotuloConfirmar: string; aoConfirmar: () => void; aoCancelar: () => void };
const mockSair = jest.fn(async (..._a: unknown[]) => undefined);

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ sair: (...a: unknown[]) => mockSair(...a), usuario: null }) }));
jest.mock('./GuardaDeSaida', () => ({ useSaidaGuardada: () => ({ pendente: () => false, liberar: jest.fn() }) }));
jest.mock('./PainelConfirmacao', () => ({
  PainelConfirmacao: (props: typeof mockPainel & { children?: React.ReactNode }) => {
    mockPainel = props;
    return props.children ?? null;
  },
}));
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('./Botao', () => ({
  Botao: (props: { rotulo: string }) => require('react').createElement('botao', props),
}));
jest.mock('./Texto', () => ({ Texto: (props: object) => require('react').createElement('texto', props) }));
jest.mock('./Campo', () => ({ MensagemDeErro: (props: object) => require('react').createElement('erro', props) }));
jest.mock('lucide-react-native', () => ({ Trash2: () => null }));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => mockEhDesktop }));
jest.mock('../offline/repositorioDesktop', () => ({
  obterResumoFilaDesktop: () => mockResumo(),
  listarRascunhosDesktop: () => mockRascunhos(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

async function abrir() {
  await Renderer.act(async () => {
    Renderer.create(<ConfirmarSaida visivel aoFechar={jest.fn()} />);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockEhDesktop = true;
  mockResumo.mockResolvedValue({ estadoGeral: 'sincronizado' });
  mockRascunhos.mockResolvedValue([{ estado: 'sincronizado' }]);
});

it.each([
  ['fila', 'salvo_localmente', 'sincronizado'],
  ['rascunho', 'sincronizado', 'salvo_local'],
])('no desktop, avisa que sair apaga o que só está no computador (%s)', async (_caso, fila, rascunho) => {
  mockResumo.mockResolvedValue({ estadoGeral: fila });
  mockRascunhos.mockResolvedValue([{ estado: rascunho }]);
  await abrir();
  expect(mockPainel.mensagem).toContain('sair as apaga');
  expect(mockPainel.perigo).toBe(true);
});

it('sem pendência, ou fora do desktop, a pergunta é a de sempre', async () => {
  await abrir();
  expect(mockPainel.mensagem).toBe('Você vai precisar entrar de novo com e-mail e senha.');
  mockEhDesktop = false;
  mockResumo.mockClear();
  await abrir();
  expect(mockResumo).not.toHaveBeenCalled();
});

it('com algo por enviar: "Sair e guardar" é o padrão; "Sair e apagar" confirma dizendo o que se perde', async () => {
  mockEhDesktop = false;
  let tela!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    tela = Renderer.create(<ConfirmarSaida visivel aoFechar={jest.fn()} aviso="Aviso dos 30 dias." perda="1 treino e 1 foto não serão enviados." />);
  });
  const botao = () => tela.root.findAll((n) => String(n.type) === 'botao');
  expect(mockPainel).toMatchObject({ rotuloConfirmar: 'Sair e guardar', mensagem: 'Aviso dos 30 dias.', perigo: false });
  expect(botao().map((b) => b.props.rotulo)).toEqual(['Sair e apagar deste aparelho']);
  expect(tela.root.findAll((n) => String(n.type) === 'texto').map((n) => n.props.children)).toEqual(['Use em aparelho emprestado']);

  await Renderer.act(async () => botao()[0]!.props.aoTocar());
  expect(mockPainel).toMatchObject({ titulo: 'Apagar deste aparelho?', rotuloConfirmar: 'Sair e apagar', perigo: true });
  expect(mockPainel.mensagem).toContain('1 treino e 1 foto não serão enviados.');
  expect(mockSair).not.toHaveBeenCalled();

  // Falhou ao apagar: o painel fica e diz que a pessoa continua na conta.
  mockSair.mockRejectedValueOnce(new Error('preso'));
  await Renderer.act(async () => mockPainel.aoConfirmar());
  expect(mockSair).toHaveBeenCalledWith({ apagar: true });
  expect(router.replace).not.toHaveBeenCalled();
  expect(tela.root.findAll((n) => String(n.type) === 'erro')[0]!.props.erro).toContain('Parte pode já ter sido apagada. Você continua na conta');

  await Renderer.act(async () => mockPainel.aoConfirmar());
  expect(router.replace).toHaveBeenCalledWith('/entrar');
});

it('o envio em segundo plano zera a pendência com a confirmação aberta: o botão não vira "Sair" debaixo do dedo', async () => {
  mockEhDesktop = false;
  let tela!: import('react-test-renderer').ReactTestRenderer;
  const painel = (perda: string | null) => <ConfirmarSaida visivel aoFechar={jest.fn()} aviso={perda && 'Aviso.'} perda={perda} />;
  await Renderer.act(async () => {
    tela = Renderer.create(painel('1 treino não será enviado.'));
  });
  await Renderer.act(async () => tela.root.findAll((n) => String(n.type) === 'botao')[0]!.props.aoTocar());
  await Renderer.act(async () => tela.update(painel(null)));
  expect(mockPainel).toMatchObject({ titulo: 'Apagar deste aparelho?', rotuloConfirmar: 'Sair e apagar' });
  expect(mockPainel.mensagem).toContain('1 treino não será enviado.');
});

it('"Sair e guardar" sai sem apagar', async () => {
  mockSair.mockClear();
  await Renderer.act(async () => {
    Renderer.create(<ConfirmarSaida visivel aoFechar={jest.fn()} aviso="Aviso." perda="1 treino não será enviado." />);
  });
  await Renderer.act(async () => mockPainel.aoConfirmar());
  expect(mockSair).toHaveBeenCalledWith(undefined);
});
