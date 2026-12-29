import type { AcademiaNaConta, EnvioDaAcademia, RespostaDaAcademia } from '../dominio/academiaSincronizada';
import { PREFERENCIAS_PADRAO, type Preferencias } from '../dominio/preferencias';
import { criarSincronizacaoDaAcademia } from './academiaNaConta';

const academia = (anilhasKg: number[]) => ({ anilhasKg, pilha: { auxiliaresKg: [] }, halteresKg: [] });
const vazia: AcademiaNaConta = { versao: 0, academia: null, equipamentos: {} };

function cenario(local: Partial<Preferencias>, servidor: AcademiaNaConta) {
  let preferencias: Preferencias = { ...PREFERENCIAS_PADRAO, ...local };
  let conta = servidor;
  const envios: EnvioDaAcademia[] = [];
  const efeitos = {
    buscar: jest.fn(async () => conta),
    enviar: jest.fn(async (corpo: EnvioDaAcademia): Promise<RespostaDaAcademia> => {
      envios.push(corpo);
      if (corpo.versaoBase !== conta.versao) return { situacao: 'CONFLITO', academia: conta };
      conta = { versao: conta.versao + 1, academia: corpo.academia, equipamentos: corpo.equipamentos };
      return { situacao: 'ACEITO', academia: conta };
    }),
    vivo: jest.fn(() => true),
    ler: () => preferencias,
    guardar: (parcial: Partial<Preferencias>) => {
      preferencias = { ...preferencias, ...parcial };
    },
  };
  return { sincronizar: criarSincronizacaoDaAcademia(efeitos), efeitos, envios, preferencias: () => preferencias, conta: () => conta, mudarConta: (c: AcademiaNaConta) => (conta = c) };
}

describe('academia na conta', () => {
  it('o que já estava no aparelho sobe uma vez', async () => {
    const c = cenario({ academia: academia([20, 10]), tipoDeEquipamentoPorExercicio: { a: 'PILHA' } }, vazia);
    await c.sincronizar();
    await c.sincronizar();
    expect(c.envios).toHaveLength(1);
    expect(c.conta()).toMatchObject({ versao: 1, academia: { anilhasKg: [20, 10] }, equipamentos: { a: 'PILHA' } });
    expect(c.preferencias().academiaNaConta?.versao).toBe(1);
  });

  it('celular novo recebe a conta sem enviar nada', async () => {
    const c = cenario({}, { versao: 3, academia: academia([15]), equipamentos: {} });
    await c.sincronizar();
    expect(c.envios).toHaveLength(0);
    expect(c.preferencias().academia?.anilhasKg).toEqual([15]);
  });

  it('saiu da área do aluno com a busca no ar: nada é enviado nem gravado', async () => {
    const c = cenario({ academia: academia([20]) }, vazia);
    c.efeitos.vivo.mockReturnValue(false);
    await c.sincronizar();
    expect(c.envios).toHaveLength(0);
    expect(c.preferencias().academiaNaConta).toBeNull();
  });

  it('sem internet fica por enviar; depois envia sobre o que o outro celular gravou', async () => {
    const c = cenario({ academia: academia([20]), academiaNaConta: { versao: 1, academia: academia([20]), equipamentos: {} } }, { versao: 1, academia: academia([20]), equipamentos: {} });
    c.efeitos.guardar({ academia: academia([20, 5]) });
    c.efeitos.buscar.mockRejectedValueOnce(new Error('sem rede'));
    await c.sincronizar();
    expect(c.envios).toHaveLength(0);
    c.mudarConta({ versao: 2, academia: academia([20]), equipamentos: { b: 'HALTER' } });
    await c.sincronizar();
    expect(c.conta()).toMatchObject({ versao: 3, academia: { anilhasKg: [20, 5] }, equipamentos: { b: 'HALTER' } });
  });
});
