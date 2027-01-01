import { useState } from 'react';
import type { ReactTestInstance } from 'react-test-renderer';

import type { ItemDieta, OpcaoRefeicao } from '../../api/tipos';
import { AlimentosDaOpcao } from './AlimentosDaOpcao';
import { larguraDaTabela, largurasDasColunas } from './colunasDoAlimento';

/**
 * Alimentos como linhas expansíveis (30/11, no padrão das séries do treino): a linha recolhida é um botão disclosure com o
 * alimento numa frase; uma aberta por vez (todas nascem recolhidas, 11/12), com o formulário e o rodapé. Peças com
 * primitivos nativos viram falsas que só repassam rótulo e toque. Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1,
    identificacao: {},
  }),
}));
jest.mock('../../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotulo, rotuloAcessivel, aoTocar, tipo }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; tipo?: string }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar, testID: tipo }),
}));
const campoFalso = (campo: { rotulo: string }) =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react').createElement(require('react-native').View, { accessibilityLabel: `campo ${campo.rotulo}`, campo });
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('../../ui/Campo', () => ({ Campo: campoFalso, MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro) }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: campoFalso }));
jest.mock('../../ui/EscolhaSuspensa', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  EscolhaSuspensa: ({ rotulo, valor }: { rotulo: string; valor: string }) => require('react').createElement(require('react-native').View, { accessibilityLabel: `suspensa ${rotulo}: ${valor}` }),
}));
// A folha de substituto (busca da biblioteca) puxa o AsyncStorage pelo Passeio; aqui ela nunca abre.
jest.mock('./FolhaCriarAlimento', () => ({ FolhaCriarAlimento: () => null }));
jest.mock('./FolhaAlimentos', () => ({ FolhaAlimentos: () => null }));
jest.mock('./FolhaMedidaCaseira', () => ({ FolhaMedidaCaseira: () => null }));
jest.mock('../biblioteca/AbaAlimentos', () => ({ UNIDADES: [{ valor: 'g', rotulo: 'g' }, { valor: 'ml', rotulo: 'ml' }, { valor: 'un', rotulo: 'un' }] }));
jest.mock('./CampoDaQuantidade', () => ({ CampoDaQuantidade: () => campoFalso({ rotulo: 'Quantidade' }) }));
jest.mock('../FolhaDeAcoes', () => ({
  FolhaDeAcoes: ({ acoes }: { acoes: { rotulo: string; aoTocar: () => void }[] }) =>
    /* eslint-disable @typescript-eslint/no-require-imports */
    require('react').createElement(require('react-native').View, null, acoes.map((x) => require('react').createElement(require('react-native').Pressable, {
      key: x.rotulo, accessibilityLabel: `menu ${x.rotulo}`, onPress: x.aoTocar,
    }))),
    /* eslint-enable @typescript-eslint/no-require-imports */
}));
// O ✕ do substituto avisa com Desfazer (18/12); aqui o aviso não aparece.
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  LARGURA_DA_ALCA: 24,
  useArrasteDaLista: () => ({}),
  ItemArrastavel: ({ children }: { children: unknown }) => children,
  AlcaDeArraste: () => null,
}));
jest.mock('../../dominio/uid', () => {
  let n = 0;
  return { ...jest.requireActual('../../dominio/uid'), novoUid: () => `novo-${++n}` };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const item = (uid: string, nome: string, extra: Partial<ItemDieta> = {}): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 150, unidade: 'g', kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.3, fibra: null, manual: false, ...extra });
const OPCAO: OpcaoRefeicao = { uid: 'a', rotulo: 'A', itens: [item('arroz', 'Arroz fictício'), item('salada', 'Salada fictícia', { manual: true, quantidade: null })] };

function ComEstado({ inicial, comProblema = new Set<string>(), irPara = null, largura = 0, aoEscolher = () => undefined }: {
  inicial: OpcaoRefeicao; comProblema?: Set<string>; irPara?: { uids: string[]; vez: number } | null; largura?: number;
  /** Recebe o `aoMudarItens`, como a folha que entrega os escolhidos. */
  aoEscolher?: (mudar: (fn: (itens: ItemDieta[]) => ItemDieta[]) => void) => void;
}) {
  const [o, setO] = useState(inicial);
  const mudar = (fn: (itens: ItemDieta[]) => ItemDieta[]) => setO((x) => ({ ...x, itens: fn(x.itens) }));
  return (
    <AlimentosDaOpcao opcao={o} larguraDisponivel={largura} larguras={largurasDasColunas(largura)} varias={false} comProblema={comProblema} irPara={irPara} alimentos={new Map()}
      aoMudarItens={mudar} aoEscolherAlimento={() => aoEscolher(mudar)} aoTrocarAlimento={() => undefined}
    />
  );
}
function montar(props: Parameters<typeof ComEstado>[0]): Arvore {
  let a: Arvore | undefined;
  Renderer.act(() => { a = Renderer.create(<ComEstado {...props} />); });
  return a as Arvore;
}
const nativos = (a: Arvore, f: (n: ReactTestInstance) => boolean) => a.root.findAll((n) => typeof n.type === 'string' && f(n));
const comRotulo = (a: Arvore, rotulo: string) => nativos(a, (n) => n.props.accessibilityLabel === rotulo);
/** Os botões das linhas (o `Pressable`, com o `onPress` e o `aria-expanded`), um por alimento. */
const linhas = (a: Arvore) => {
  const nos = a.root.findAll((n) => typeof n.props.onPress === 'function' && n.props['aria-expanded'] !== undefined && /quantidade/.test(n.props.accessibilityLabel ?? ''));
  return nos.filter((n, i) => nos.findIndex((m) => m.props.accessibilityLabel === n.props.accessibilityLabel) === i);
};
const abertas = (a: Arvore) => linhas(a).filter((n) => n.props['aria-expanded']).map((n) => (n.props.accessibilityLabel as string).split(',')[0]);
const comTestID = (a: Arvore, id: string) => a.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function');
const tocar = (a: Arvore, rotulo: string) => {
  const alvo = a.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === rotulo)[0];
  if (!alvo) throw new Error(`nada para tocar: ${rotulo}`);
  Renderer.act(() => alvo.props.onPress());
};

describe('AlimentosDaOpcao: linhas expansíveis', () => {
  it('a linha recolhida é um botão com o alimento numa frase; todas nascem recolhidas e só a aberta tem o formulário', () => {
    const a = montar({ inicial: OPCAO });
    expect(linhas(a).map((n) => n.props.accessibilityLabel)).toEqual([
      'Arroz fictício, quantidade 150 g, 192 kcal, proteína 3,8 g, carboidrato 42,2 g, gordura 0,3 g, fibra sem dado',
      'Salada fictícia, falta a quantidade, 192 kcal, proteína 3,8 g, carboidrato 42,2 g, gordura 0,3 g, fibra sem dado',
    ]);
    // Nada aberto ao montar (11/12): nenhum formulário.
    expect(abertas(a)).toEqual([]);
    expect(comRotulo(a, 'campo Quantidade')).toHaveLength(0);
    tocar(a, linhas(a)[0].props.accessibilityLabel);
    expect(abertas(a)).toEqual(['Arroz fictício']);
    // A aberta: Trocar (biblioteca), Quantidade e o rodapé com "Excluir alimento" e "Fechar edição".
    expect(comRotulo(a, 'Trocar alimento: Arroz fictício')).toHaveLength(1);
    // Estreita (sem medida ainda), o número e a lista suspensa da unidade, como sempre foi no celular.
    expect(comRotulo(a, 'campo Quantidade')).toHaveLength(1);
    expect(comRotulo(a, 'suspensa Unidade: g')).toHaveLength(1);
    expect(comRotulo(a, 'Remover Arroz fictício')[0].props.testID).toBe('perigoTexto');
    expect(comRotulo(a, 'Fechar edição de Arroz fictício')[0].props.testID).toBe('secundario');
    // O ⋯ fica em toda linha, fora do botão dela (mover e excluir).
    expect(comRotulo(a, 'Mais ações de Arroz fictício')).toHaveLength(1);
    expect(comRotulo(a, 'Mais ações de Salada fictícia')).toHaveLength(1);
  });

  it('tocar abre outra (uma por vez) e tocar na aberta fecha; "Fechar edição" fecha', () => {
    const a = montar({ inicial: OPCAO });
    tocar(a, linhas(a)[1].props.accessibilityLabel);
    expect(abertas(a)).toEqual(['Salada fictícia']);
    // O manual digita o nome e os valores na linha aberta (Kcal, P, C, G e Fibras).
    for (const campo of ['Item', 'Kcal']) expect(comRotulo(a, `campo ${campo}`)).toHaveLength(1);
    expect(nativos(a, (n) => n.props.testID === 'valores-do-item-manual')).toHaveLength(1);
    tocar(a, linhas(a)[1].props.accessibilityLabel);
    expect(abertas(a)).toEqual([]);
    tocar(a, linhas(a)[0].props.accessibilityLabel);
    tocar(a, 'Fechar edição de Arroz fictício');
    expect(abertas(a)).toEqual([]);
  });

  it('reordenar não troca o aberto: o primeiro descido pelo ⋯ continua aberto', () => {
    const a = montar({ inicial: OPCAO });
    tocar(a, linhas(a)[0].props.accessibilityLabel);
    tocar(a, 'Mais ações de Arroz fictício');
    tocar(a, 'menu Mover para baixo');
    expect(linhas(a).map((n) => (n.props.accessibilityLabel as string).split(',')[0])).toEqual(['Salada fictícia', 'Arroz fictício']);
    expect(abertas(a)).toEqual(['Arroz fictício']);
  });

  it('o alimento novo abre sozinho (o "Item manual" e o que volta pelo Desfazer)', () => {
    const a = montar({ inicial: OPCAO });
    tocar(a, 'Item manual');
    expect(linhas(a)).toHaveLength(3);
    expect(abertas(a)).toEqual(['Item sem nome']);
  });

  it('entrando vários de uma vez, abre o primeiro deles', () => {
    const a = montar({ inicial: OPCAO, aoEscolher: (mudar) => mudar((lista) => [...lista, item('feijao', 'Feijão fictício'), item('ovo', 'Ovo fictício')]) });
    tocar(a, 'Novo alimento');
    expect(linhas(a)).toHaveLength(4);
    expect(abertas(a)).toEqual(['Feijão fictício']);
  });

  it('problema da validação não abre nada sozinho; a pendência clicada abre o alimento dela (11/12)', () => {
    expect(abertas(montar({ inicial: OPCAO, comProblema: new Set(['salada']) }))).toEqual([]);
    // Os uids vêm do item à refeição (`uidsDoPrimeiroProblema`); a refeição que monta pelo clique também abre.
    const a = montar({ inicial: OPCAO, comProblema: new Set(['salada']), irPara: { uids: ['salada', 'a', 'almoco'], vez: 1 } });
    expect(abertas(a)).toEqual(['Salada fictícia']);
  });

  it('"Novo alimento" é a linha tracejada no fim da lista e abre a busca; "Item manual" fica secundário', () => {
    const aoEscolher = jest.fn();
    const a = montar({ inicial: OPCAO, aoEscolher });
    tocar(a, 'Novo alimento');
    expect(aoEscolher).toHaveBeenCalledTimes(1);
    expect(comRotulo(a, 'Item manual')[0].props.testID).toBe('secundario');
    // Nenhum `acao` na lista: o "Novo alimento" é neutro, como o "+ Nova série".
    expect(nativos(a, (n) => n.props.testID === 'acao')).toHaveLength(0);
  });

  it('larga, o cabeçalho das colunas aparece uma vez, fora do leitor de tela; um pixel abaixo, a linha empilha sem ele', () => {
    const cabecalho = (a: Arvore) => nativos(a, (n) => n.props.testID === 'cabecalho-dos-alimentos');
    const larga = montar({ inicial: OPCAO, largura: larguraDaTabela() });
    expect(cabecalho(larga)).toHaveLength(1);
    expect(cabecalho(larga)[0].props['aria-hidden']).toBe(true);
    expect(cabecalho(montar({ inicial: OPCAO, largura: larguraDaTabela() - 1 }))).toHaveLength(0);
  });

  it('sem prévia por alimento (D7, 01/12): nem "Prévia" nem a caixa do aluno, em nenhuma largura', () => {
    for (const largura of [0, 1359, 1360, 2400]) {
      const a = montar({ inicial: OPCAO, largura });
      expect(comTestID(a, 'mostrar-previa')).toHaveLength(0);
      expect(comTestID(a, 'minimizar-previa')).toHaveLength(0);
      expect(nativos(a, (n) => n.props['aria-label'] === 'Prévia para o aluno')).toHaveLength(0);
    }
  });

  it('observação do alimento (lote 30/11): campo na linha aberta, apara ao sair e aparece na frase da linha', () => {
    const a = montar({ inicial: OPCAO, largura: 1360 });
    tocar(a, linhas(a)[0].props.accessibilityLabel);
    const campo = () => comRotulo(a, 'campo Observação (opcional)')[0].props.campo;
    expect(campo()).toMatchObject({ rotuloAcessivel: 'Observação de Arroz fictício (opcional)', maxLength: 300, erro: null });
    Renderer.act(() => campo().aoMudar('  Sem sal  '));
    Renderer.act(() => campo().onBlur());
    expect(campo().valor).toBe('Sem sal');
    expect(linhas(a)[0].props.accessibilityLabel).toMatch(/, com observação$/);
    // Só espaços vira nula ao sair: some da frase.
    Renderer.act(() => campo().aoMudar('   '));
    Renderer.act(() => campo().onBlur());
    expect(campo().valor).toBe('');
    expect(linhas(a)[0].props.accessibilityLabel).not.toMatch(/observação/);
  });

  it('observação acima de 300 (texto que veio de fora): erro no campo', () => {
    const a = montar({ inicial: { ...OPCAO, itens: [item('arroz', 'Arroz fictício', { observacao: 'x'.repeat(301) })] } });
    tocar(a, linhas(a)[0].props.accessibilityLabel);
    expect(comRotulo(a, 'campo Observação (opcional)')[0].props.campo.erro).toBe('Passou do limite: use até 300 caracteres.');
  });
});

describe('AlimentosDaOpcao: total da opção (01/12)', () => {
  const textos = (a: Arvore) => a.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => n.props.children as string);

  it('todos com valor: sem selo, com a divisão das calorias para o leitor e na tela', () => {
    const a = montar({ inicial: { uid: 'a', rotulo: 'A', itens: [item('arroz', 'Arroz fictício', { fibra: 1.6 })] } });
    expect(comRotulo(a, 'Parcial: itens sem valor')).toHaveLength(0);
    // 3,8 × 4 = 15,2; 42,2 × 4 = 168,8; 0,3 × 9 = 2,7 → 8%, 90%, 2% (somam 100).
    expect(textos(a)).toContain('Divisão das kcal: proteína 8%, carboidrato 90%, gordura 2%');
  });

  it('parte dos itens sem valor: o selo "parcial" diz quais itens estão sem qual valor', () => {
    const a = montar({ inicial: { uid: 'a', rotulo: 'A', itens: [
      item('arroz', 'Arroz fictício', { fibra: 1.6 }), item('queijo', 'Queijo fictício'), item('fruta', 'Frutas fictícias', { kcal: null, proteina: null, carboidrato: null, gordura: null }),
    ] } });
    const selo = comRotulo(a, 'Parcial: itens sem valor');
    expect(selo).toHaveLength(1);
    // No celular a dica é a descrição do selo (`accessibilityHint`); na web, `aria-describedby`.
    expect(selo[0].props.accessibilityHint).toBe('Queijo fictício sem fibra. Frutas fictícias sem kcal, proteína, carboidrato, gordura e fibra.');
    expect(textos(a)).toContain('Divisão das kcal: proteína 8%, carboidrato 90%, gordura 2%, parcial');
  });

  it('nenhum item com macros: sem divisão das calorias', () => {
    const a = montar({ inicial: { uid: 'a', rotulo: 'A', itens: [item('fruta', 'Frutas fictícias', { kcal: null, proteina: null, carboidrato: null, gordura: null })] } });
    expect(textos(a).some((t) => t.startsWith('Divisão das kcal'))).toBe(false);
    expect(textos(a)).toContain('Total da opção A: kcal sem dado, proteína sem dado, carboidrato sem dado, gordura sem dado, fibra sem dado');
  });
});
