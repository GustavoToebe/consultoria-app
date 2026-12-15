import type { Tarja } from '../../../dominio/tarjasDaFoto';
import { FolhaAjustarFoto, TEXTO_DA_TARJA } from './FolhaAjustarFoto';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../primitivosFalsos.apoioTeste').primitivosFalsos());
// A `Folha` usa gestos nativos; aqui mostra o conteúdo e o rodapé.
jest.mock('../../../ui/Folha', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Folha: ({ children, rodape }: { children: unknown; rodape: unknown }) => require('react').createElement(require('react').Fragment, null, children, rodape),
}));
jest.mock('../../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityHint: motivo, accessibilityState: { disabled: !!desabilitado }, onPress: desabilitado ? undefined : aoTocar }),
}));
jest.mock('../../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../../tema/tokens').ESCURO, variante: 'escuro', fatorTexto: 1, preferencias: { animacoes: false } }),
}));
let mockUid = 0;
jest.mock('../../../dominio/uid', () => ({ novoUid: () => `uid-${(mockUid += 1)}` }));
jest.mock('./PintorDeTarjas', () => ({ usePintorDeTarjas: () => ({ pintar: jest.fn(), elemento: null }) }));
// A foto: um botão que "carrega" com 300 × 400 (o tamanho que a prévia leria).
jest.mock('../../../fotos/QuadroAjustavel', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    QuadroAjustavel: ({ aoCarregar }: { aoCarregar: (t: { largura: number; altura: number }) => void }) =>
      createElement(Pressable, { accessibilityLabel: 'carregar foto', onPress: () => aoCarregar({ largura: 300, altura: 400 }) }),
    GuiasDoEnquadramento: () => null,
    useGuiasDoGesto: () => ({ visiveis: false, aoAtivar: () => undefined, pulsar: () => undefined }),
  };
});
// O zoom de verdade usa gestos; aqui só a presença dele importa.
jest.mock('../../../fotos/ControlesDoEnquadramento', () => ({
  MOTIVO_JA_ORIGINAL: 'Já está no enquadramento original.',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  LinhaDoZoom: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'Zoom' }),
}));
// As tarjas: um botão por tarja (tocar = escolher) e um "fora" (tocar fora = tirar a escolha). `editavel` fica no nome.
jest.mock('./TarjasNaPrevia', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement, Fragment } = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    TarjasNaPrevia: ({ tarjas, editavel, aoSelecionar, aoRemover }: { tarjas: Tarja[]; editavel: boolean; aoSelecionar: (id: string | null) => void; aoRemover: (id: string) => void }) =>
      createElement(Fragment, null,
        ...tarjas.map((t, i) => createElement(Pressable, { key: t.id, accessibilityLabel: `tarja ${i + 1}${editavel ? ' editável' : ''}`, onPress: () => aoSelecionar(t.id) })),
        ...tarjas.map((t, i) => createElement(Pressable, { key: `x${t.id}`, accessibilityLabel: `× da tarja ${i + 1}`, onPress: () => aoRemover(t.id) })),
        createElement(Pressable, { key: 'fora', accessibilityLabel: 'fora da tarja', onPress: () => aoSelecionar(null) })),
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

async function montar() {
  const aoUsar = jest.fn();
  const aoTrocar = jest.fn();
  let arvore!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    arvore = Renderer.create(
      <FolhaAjustarFoto emAndamento={{ chave: 'k', perguntaId: 'p', uri: 'file:///foto.jpg', podeTrocar: true }} rotulo="Frente"
        ocupado={false} aoUsar={aoUsar} aoTrocar={aoTrocar} aoFechar={() => undefined} />,
    );
  });
  // Dá tamanho ao palco e carrega a foto.
  const palco = arvore.root.find((x) => x.props.testID === 'palco-da-foto');
  await Renderer.act(async () => palco.props.onLayout({ nativeEvent: { layout: { width: 328, height: 420 } } }));
  const tocaveis = () => arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && typeof x.props.onPress === 'function');
  const achar = (rotulo: string) => tocaveis().find((x) => x.props.accessibilityLabel === rotulo);
  const tocar = async (rotulo: string) => {
    const no = achar(rotulo);
    if (!no) throw new Error(`Sem "${rotulo}"`);
    await Renderer.act(async () => no.props.onPress());
  };
  const tem = (rotulo: string) => arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo).length > 0;
  const estado = (rotulo: string) => arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo && x.props.accessibilityState)[0]?.props;
  await tocar('carregar foto');
  return { arvore, aoUsar, aoTrocar, tocar, tem, estado, achar };
}

describe('FolhaAjustarFoto', () => {
  it('no original, "Restaurar" fica desabilitado com o motivo só para o leitor (nenhuma frase na tela)', async () => {
    const { estado, arvore } = await montar();
    const restaurar = estado('Restaurar enquadramento');
    expect(restaurar.accessibilityState.disabled).toBe(true);
    expect(restaurar.accessibilityHint).toBe('Já está no enquadramento original.');
    // Texto escrito na tela (filhos de texto), fora as props de acessibilidade.
    const escrito: string[] = [];
    const juntar = (no: unknown) => {
      if (typeof no === 'string') escrito.push(no);
      else if (Array.isArray(no)) no.forEach(juntar);
      else if (no && typeof no === 'object' && 'children' in no) juntar((no as { children: unknown }).children);
    };
    juntar(arvore.toJSON());
    expect(escrito.join(' ')).toContain('Restaurar');
    expect(escrito.join(' ')).not.toContain('enquadramento original');
    // Girar tira do original e libera o "Restaurar".
    const girar = arvore.root.findAll((x) => x.props.accessibilityLabel === 'Girar à direita' && typeof x.props.onPress === 'function')[0];
    await Renderer.act(async () => girar.props.onPress());
    expect(estado('Restaurar enquadramento').accessibilityState.disabled).toBe(false);
  });

  it('"Cobrir área" troca o zoom pelos controles da tarja, que só aparecem com uma selecionada', async () => {
    const { tocar, tem, estado } = await montar();
    // Enquadrar: o zoom aparece e as tarjas não se editam; nada de controles da tarja.
    expect(tem('Zoom')).toBe(true);
    expect(tem('Adicionar tarja')).toBe(false);
    expect(estado('Cobrir área').accessibilityState.selected).toBe(false);

    await tocar('Cobrir área');
    expect(estado('Cobrir área').accessibilityState.selected).toBe(true);
    expect(tem('Zoom')).toBe(false);
    // Sem tarja escolhida: "Adicionar tarja" (sem gesto), sem as setas.
    expect(tem('Adicionar tarja')).toBe(true);
    expect(tem('Mover a tarja para a esquerda')).toBe(false);

    await tocar('Adicionar tarja');
    // A nova fica escolhida: as setas e o −/+ aparecem.
    expect(tem('tarja 1 editável')).toBe(true);
    expect(tem('Mover a tarja para a esquerda')).toBe(true);
    expect(tem('Aumentar a tarja')).toBe(true);
    // Tocar fora tira a escolha e os controles somem.
    await tocar('fora da tarja');
    expect(tem('Mover a tarja para a esquerda')).toBe(false);
    await tocar('tarja 1 editável');
    expect(tem('Mover a tarja para a esquerda')).toBe(true);

    // Sair do modo: volta o zoom, a tarja continua (só o preenchimento) e não se edita.
    await tocar('Cobrir área');
    expect(tem('Zoom')).toBe(true);
    expect(tem('tarja 1')).toBe(true);
    expect(tem('Mover a tarja para a esquerda')).toBe(false);
  });

  it('desenha duas, remove uma e o "Desfazer" traz de volta; "Usar foto" leva as tarjas para pintar', async () => {
    const { tocar, tem, estado, aoUsar } = await montar();
    expect(estado('Desfazer a última mudança da tarja').accessibilityState.disabled).toBe(true);
    await tocar('Cobrir área');
    await tocar('Adicionar tarja');
    await tocar('fora da tarja');
    await tocar('Adicionar tarja');
    expect(tem('tarja 2 editável')).toBe(true);
    // O "×" tira uma; o "Desfazer" a traz de volta; mais um "Desfazer" tira a última desenhada.
    await tocar('× da tarja 1');
    expect(tem('tarja 2 editável')).toBe(false);
    await tocar('Desfazer a última mudança da tarja');
    expect(tem('tarja 2 editável')).toBe(true);
    await tocar('Desfazer a última mudança da tarja');
    expect(tem('tarja 2 editável')).toBe(false);
    expect(tem('tarja 1 editável')).toBe(true);
    await tocar('Usar foto');
    expect(aoUsar).toHaveBeenCalledWith({ largura: 300, altura: 400 }, expect.objectContaining({ rotacao: 0 }), expect.objectContaining({ tarjas: [expect.objectContaining({ largura: 0.3 })] }));
  });

  it('o texto da tarja fica à vista e as duas ações do rodapé existem', async () => {
    const { arvore, tem, tocar, aoTrocar } = await montar();
    expect(JSON.stringify(arvore.toJSON())).toContain(TEXTO_DA_TARJA);
    expect(tem('Usar foto')).toBe(true);
    await tocar('Trocar foto');
    expect(aoTrocar).toHaveBeenCalled();
  });
});
