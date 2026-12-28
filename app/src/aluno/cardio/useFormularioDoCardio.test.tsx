import type { DadosCardio } from '../../offline/repositorioLocal';
import { alvoDoAndamento, type AlvoDoCardio } from './alvoDoCardio';
import { useFormularioDoCardio, type FormularioDoCardio } from './useFormularioDoCardio';

/** O id que o formulário grava (o do cronômetro) e o que "Criar imagem" abre (o do registro que o aparelho manteve). */
const mockSalvar = jest.fn((d: DadosCardio) => Promise.resolve({ id: d.id!, data: d.data }));
const mockPush = jest.fn();
let mockCriarImagem = () => {};
// No jest o `expo-crypto` não gera nada.
jest.mock('../../dominio/uid', () => ({ novoUid: () => 'id-novo' }));
jest.mock('expo-router', () => ({ router: { push: (c: string) => mockPush(c) } }));
jest.mock('../../offline/AlunoProvider', () => ({ useAluno: () => ({ salvarCardio: mockSalvar, definirCardioEmAndamento: () => Promise.resolve() }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: (_: string, __: string, acao?: { aoTocar: () => void }) => { if (acao) mockCriarImagem = acao.aoTocar; } }) }));
jest.mock('../../ui/erros', () => ({ focarPrimeiroComErro: () => undefined }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const resumo = (id?: string) => alvoDoAndamento({ id, data: '2026-10-19', tipo: 'ESTEIRA', timer: { inicioEm: 0, pausadoEm: 600_000 } }, 600_000);

async function salvar(alvo: AlvoDoCardio) {
  let form!: FormularioDoCardio;
  function Peca() {
    form = useFormularioDoCardio(alvo, () => undefined);
    return null;
  }
  await Renderer.act(async () => { Renderer.create(<Peca />); });
  await Renderer.act(async () => form.salvar());
}

beforeAll(() => { jest.useFakeTimers({ now: new Date('2026-10-19T12:00:00-03:00') }); });
afterAll(() => { jest.useRealTimers(); });
beforeEach(() => { mockSalvar.mockClear(); mockPush.mockClear(); });

it('grava com o id do cronômetro; o guardado sem id ganha um', async () => {
  await salvar(resumo('cron-1'));
  await salvar(resumo('cron-1'));
  await salvar(resumo());
  expect(mockSalvar.mock.calls.map(([d]) => d.id)).toEqual(['cron-1', 'cron-1', 'id-novo']);
});

it('"Criar imagem" abre o registro que o aparelho devolveu', async () => {
  mockSalvar.mockResolvedValueOnce({ id: 'anterior', data: '2026-10-19' });
  await salvar(resumo('cron-1'));
  mockCriarImagem();
  expect(mockPush).toHaveBeenCalledWith('/aluno/cardio/imagem?data=2026-10-19&id=anterior');
});
