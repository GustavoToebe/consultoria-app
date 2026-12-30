import { ErroApi } from '../../api/cliente';
import type { DadosCardio, RegistroCardioLocal } from '../../offline/repositorioLocal';
import { alvoDoAndamento, alvoDoRegistro, type AlvoDoCardio } from './alvoDoCardio';
import { useFormularioDoCardio, type FormularioDoCardio } from './useFormularioDoCardio';

/** O id que o formulário grava (o do cronômetro) e o registro que a tela seguinte recebe (o que o aparelho manteve). */
const mockSalvar = jest.fn((d: DadosCardio) => Promise.resolve({ id: d.id!, data: d.data }));
const mockPush = jest.fn();
const mockAvisar = jest.fn();
// No jest o `expo-crypto` não gera nada.
jest.mock('../../dominio/uid', () => ({ novoUid: () => 'id-novo' }));
jest.mock('expo-router', () => ({ router: { push: (c: string) => mockPush(c) } }));
jest.mock('../../offline/AlunoProvider', () => ({ useAluno: () => ({ cardios: [], salvarCardio: mockSalvar, definirCardioEmAndamento: () => Promise.resolve() }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: (...a: unknown[]) => mockAvisar(...a) }) }));
jest.mock('../../ui/erros', () => ({ focarPrimeiroComErro: () => undefined }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const resumo = (id?: string) => alvoDoAndamento({ id, data: '2026-10-19', tipo: 'ESTEIRA', timer: { inicioEm: 0, pausadoEm: 600_000 } }, 600_000);

async function salvar(alvo: AlvoDoCardio, aoSalvo: (r: unknown) => void = () => undefined) {
  let form!: FormularioDoCardio;
  function Peca() {
    form = useFormularioDoCardio(alvo, aoSalvo);
    return null;
  }
  await Renderer.act(async () => { Renderer.create(<Peca />); });
  await Renderer.act(async () => form.salvar());
}

beforeAll(() => { jest.useFakeTimers({ now: new Date('2026-10-19T12:00:00-03:00') }); });
afterAll(() => { jest.useRealTimers(); });
beforeEach(() => { mockSalvar.mockClear(); mockPush.mockClear(); mockAvisar.mockClear(); });

it('grava com o id do cronômetro; o guardado sem id ganha um', async () => {
  await salvar(resumo('cron-1'));
  await salvar(resumo('cron-1'));
  await salvar(resumo());
  expect(mockSalvar.mock.calls.map(([d]) => d.id)).toEqual(['cron-1', 'cron-1', 'id-novo']);
});

it('a recusa do aparelho mostra a própria mensagem', async () => {
  mockSalvar.mockRejectedValueOnce(new ErroApi(409, 'PLANO_NOVO', 'Há um plano novo.'));
  let form!: FormularioDoCardio;
  function Peca() {
    form = useFormularioDoCardio(resumo('cron-1'), () => undefined);
    return null;
  }
  await Renderer.act(async () => { Renderer.create(<Peca />); });
  await Renderer.act(async () => form.salvar());
  expect(form.falha).toBe('Há um plano novo.');
});

it('o "Salvou" recebe o registro que o aparelho devolveu, sem aviso por cima', async () => {
  const aoSalvo = jest.fn();
  mockSalvar.mockResolvedValueOnce({ id: 'anterior', data: '2026-10-19' });
  await salvar(resumo('cron-1'), aoSalvo);
  expect(aoSalvo).toHaveBeenCalledWith({ id: 'anterior', data: '2026-10-19' });
  expect(mockAvisar).not.toHaveBeenCalled();
});

it('corrigir um registro antigo só avisa, e "Criar imagem" abre o registro devolvido', async () => {
  const registro = { id: 'c1', data: '2026-10-19', tipo: 'BIKE', duracaoSeg: 1800, alteradoEm: '', situacao: 'ENVIADO', motivo: null } as unknown as RegistroCardioLocal;
  await salvar(alvoDoRegistro(registro));
  const [texto, , acao] = mockAvisar.mock.calls[0];
  expect(texto).toBe('Cardio salvo.');
  acao.aoTocar();
  expect(mockPush).toHaveBeenCalledWith('/aluno/cardio/imagem?data=2026-10-19&id=c1');
});
