import { StepperDeCarga } from './AjusteDeCarga';

/**
 * Modo placas do `StepperDeCarga` (carga de trabalho em placas, D21): as placas são só a leitura da base em kg. Montar,
 * focar, desfocar e receber o mesmo valor de novo nunca chamam `aoMudarKg`; só digitar ou tocar − / + chamam.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Botao', () => ({ Botao: () => null }));
// Primitivos da biblioteca de componentes que o Jest não transforma (o `Campos` importa o interruptor).
jest.mock('@rn-primitives/switch', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', fatorTexto: 1 }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const ROTULO = 'Carga de trabalho de hoje, em placas';

async function montar(valorKg: number | null, sugestaoKg: number | null) {
  const aoMudarKg = jest.fn();
  const props = { sugestaoKg, passo: 0.5, rotulo: 'carga de trabalho', rotuloDoCampo: 'Carga de trabalho de hoje', aoMudarKg, placas: { pesoKg: 5 } };
  let arvore!: Arvore;
  await Renderer.act(async () => {
    arvore = Renderer.create(<StepperDeCarga {...props} valorKg={valorKg} />);
  });
  const no = (rotulo: string, prop: string) => arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo && typeof x.props[prop] === 'function')[0]!;
  return {
    aoMudarKg,
    campo: () => no(ROTULO, 'onChangeText'),
    tocar: (rotulo: string) => Renderer.act(async () => no(rotulo, 'onPress').props.onPress()),
    digitar: (t: string) => Renderer.act(async () => no(ROTULO, 'onChangeText').props.onChangeText(t)),
    reidratar: (kg: number | null) => Renderer.act(async () => arvore.update(<StepperDeCarga {...props} valorKg={kg} />)),
    focarEDesfocar: () => Renderer.act(async () => {
      no(ROTULO, 'onFocus').props.onFocus();
      no(ROTULO, 'onBlur').props.onBlur();
    }),
    desmontar: () => Renderer.act(async () => arvore.unmount()),
  };
}

describe('StepperDeCarga em placas', () => {
  it('62,5 kg gravados aparecem como 13 e nada chama aoMudarKg sem o aluno mexer', async () => {
    const t = await montar(62.5, 62.5);
    expect(t.campo().props.value).toBe('13');
    await t.focarEDesfocar();
    await t.reidratar(62.5);
    expect(t.campo().props.value).toBe('13');
    expect(t.aoMudarKg).not.toHaveBeenCalled();
    await t.desmontar();
  });

  it('só a sugestão (62,5 kg): 13 apagado no campo vazio, sem gravar', async () => {
    const t = await montar(null, 62.5);
    expect(t.campo().props.value).toBe('');
    expect(t.campo().props.placeholder).toBe('13');
    await t.focarEDesfocar();
    await t.reidratar(null);
    expect(t.aoMudarKg).not.toHaveBeenCalled();
    await t.desmontar();
  });

  it('− e + andam 1 placa a partir das placas mostradas e dizem "1 placa"; digitar 13 manda 65 kg', async () => {
    const t = await montar(62.5, 62.5);
    await t.tocar('Aumentar 1 placa em carga de trabalho');
    expect(t.aoMudarKg).toHaveBeenLastCalledWith(70);
    await t.tocar('Diminuir 1 placa em carga de trabalho');
    expect(t.aoMudarKg).toHaveBeenLastCalledWith(60);
    await t.digitar('13');
    expect(t.aoMudarKg).toHaveBeenLastCalledWith(65);
    await t.desmontar();
  });

  it('0 ou mais de 50 placas ficam só na caixa, com o erro; apagar manda nulo', async () => {
    const t = await montar(60, null);
    await t.digitar('0');
    await t.digitar('51');
    expect(t.aoMudarKg).not.toHaveBeenCalled();
    await t.digitar('');
    expect(t.aoMudarKg).toHaveBeenLastCalledWith(null);
    await t.desmontar();
  });
});
