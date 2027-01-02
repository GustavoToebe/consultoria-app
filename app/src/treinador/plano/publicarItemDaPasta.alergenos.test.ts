import { publicarPlano } from '../../api/rotas';
import { problemasNaLinha, publicarItemDaPasta } from './usePlanoEditor';

jest.mock('../../api/cliente', () => ({
  ErroApi: class ErroApi extends Error {
    status: number;
    codigo: string;
    campos: unknown[];
    constructor(s: number, c: string, mensagem: string, f: unknown[] = []) {
      super(mensagem);
      this.status = s;
      this.codigo = c;
      this.campos = f;
    }
  },
}));
jest.mock('../../api/rotas', () => ({ publicarPlano: jest.fn(), salvarRascunho: jest.fn() }));
jest.mock('./cacheDosPlanos', () => ({ guardarPlanoSalvo: jest.fn() }));
jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: jest.fn() }));
jest.mock('../../desktop/gerenciadorDeJanelas', () => ({}));
jest.mock('../../offline/repositorioDesktop', () => ({}));

it('a confirmação devolve a assinatura dos alertas que a pessoa viu, e ela não aparece como aviso', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ErroApi } = require('../../api/cliente');
  const publicar = publicarPlano as unknown as jest.Mock;
  const aviso = { field: 'refeicoes[0].opcoes[0].itens[0]', message: 'Refeição 1, item 1: alerta' };
  publicar.mockRejectedValueOnce(new ErroApi(422, 'CONFIRMAR_AVISOS', 'x', [aviso, { field: 'assinaturaDosAlertas', message: 'abc' }]));
  publicar.mockResolvedValueOnce({ plano: { versao: 2, versaoPublicada: 1 }, versoes: [] });

  expect(await publicarItemDaPasta('dieta', 'p1', 1, false)).toEqual({ tipo: 'avisos', avisos: [{ caminho: aviso.field, mensagem: aviso.message }] });
  expect((await publicarItemDaPasta('dieta', 'p1', 1, true)).tipo).toBe('publicado');
  expect(publicar).toHaveBeenLastCalledWith('dieta', 'p1', 1, true, undefined, 'abc');
});

it('na confirmação nenhum aviso fica de fora: o alerta de saúde vem por último', () => {
  const avisos = Array.from({ length: 8 }, (_, i) => ({ caminho: `a${i}`, mensagem: `aviso ${i}` }));
  expect(problemasNaLinha({ tipo: 'avisos', avisos })).toHaveLength(8);
  expect(problemasNaLinha({ tipo: 'erros', erros: avisos })).toHaveLength(5);
});
