import type { AlergenosDaDieta, ConteudoDieta } from '../../api/tipos';
import { ProvedorDeAlergenos } from '../../ui/AlertaDeAlergeno';
import { ComplementoNoEditor } from './ComplementosDaDieta';
import { ComplementosEmLeitura } from './ComplementosEmLeitura';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const dados: AlergenosDaDieta = { restrito: false, alergias: ['Leite'], semAlerta: [], alimentos: [] };
const medicacao = { uid: 'm1', nome: 'Item fictício', principioAtivo: '', concentracao: '', dose: '1', horario: '', observacao: '', prescricao: '' };
const conteudo = { orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: [medicacao] } as unknown as ConteudoDieta;

async function texto(peca: React.ReactElement) {
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(<ProvedorDeAlergenos dados={dados}>{peca}</ProvedorDeAlergenos>);
  });
  const saida = JSON.stringify(montado.toJSON());
  await Renderer.act(async () => montado.unmount());
  return saida;
}

it('medicação na leitura da dieta avisa que não foi conferida', async () => {
  expect(await texto(<ComplementosEmLeitura conteudo={conteudo} outros={[medicacao]} bloco="outros" />)).toContain('Não conferido para leite');
});

it('medicação no editor da dieta avisa que não foi conferida', async () => {
  const props = {
    conteudo, aoMudar: jest.fn(), comDesfazer: jest.fn(), porcoes: {}, veBiblioteca: false, veErgogenicos: true, editaErgogenicos: false,
    aoEscolherDaBiblioteca: jest.fn(), aba: 'outros' as const,
  };
  expect(await texto(<ComplementoNoEditor {...(props as unknown as React.ComponentProps<typeof ComplementoNoEditor>)} />)).toContain('Não conferido para leite');
});
