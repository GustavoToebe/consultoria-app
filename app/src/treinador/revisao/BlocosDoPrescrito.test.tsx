/* eslint-disable @typescript-eslint/no-require-imports */
import { Dumbbell } from 'lucide-react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { IconeBotao } from '../../ui/IconeBotao';
import { AtalhosDosBlocos, blocoAVista, useBlocosRecolhiveis, type BlocosRecolhiveis } from './BlocosDoPrescrito';

// Cada ícone com o nome dele, para conferir qual o botão desenha.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, nome) => Object.assign(() => null, { displayName: String(nome) }) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').CLARO, bordas: { bloco: 1 }, fatorTexto: 1 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CHAVES = ['seg', 'ter', 'qua'];
const ATALHOS = CHAVES.map((chave) => ({ chave, rotulo: chave, titulo: chave, recolhivel: true, Icone: Dumbbell, nome: chave }));

function montar() {
  let estado!: BlocosRecolhiveis;
  function Dias() {
    estado = useBlocosRecolhiveis(CHAVES, 'v1');
    return <AtalhosDosBlocos atalhos={ATALHOS} estado={estado} margem={0} rotuloDoGrupo="Ir para o dia" recolher={{ genero: 'o', oQue: 'dias' }} />;
  }
  let r!: ReactTestRenderer;
  act(() => { r = create(<Dias />); });
  const botao = () => r.root.findByType(IconeBotao).props as { rotulo: string; Icone: { displayName: string }; aoTocar: () => void };
  return { botao, estado: () => estado };
}

describe('AtalhosDosBlocos: ícone de expandir/recolher todos', () => {
  it('todos abertos: "Recolher todos" com as setas fechando', () => {
    const { botao } = montar();
    expect(botao().rotulo).toBe('Recolher todos os dias');
    expect(botao().Icone.displayName).toBe('ChevronsDownUp');
  });

  it('estado misto (algum aberto e algum fechado): "Expandir todos" com as setas abrindo, e o toque abre todos', () => {
    const { botao, estado } = montar();
    act(() => estado().alternar('ter'));
    expect(estado().fechados.size).toBe(1);
    expect(botao().rotulo).toBe('Expandir todos os dias');
    expect(botao().Icone.displayName).toBe('ChevronsUpDown');
    act(() => botao().aoTocar());
    expect(estado().fechados.size).toBe(0);
    expect(botao().rotulo).toBe('Recolher todos os dias');
  });

  it('todos abertos, o toque recolhe todos e o botão passa a expandir', () => {
    const { botao, estado } = montar();
    act(() => botao().aoTocar());
    expect([...estado().fechados].sort()).toEqual([...CHAVES].sort());
    expect(botao().rotulo).toBe('Expandir todos os dias');
    expect(botao().Icone.displayName).toBe('ChevronsUpDown');
  });
});

describe('blocoAVista: o chip destacado acompanha a rolagem', () => {
  const topos = [{ chave: 'seg', topo: -300, base: -10 }, { chave: 'ter', topo: 90, base: 400 }, { chave: 'qua', topo: 500, base: 900 }];

  it('o último cujo topo passou da linha; antes de rolar, o primeiro', () => {
    expect(blocoAVista(topos, 100, 800, null).ativo).toBe('ter');
    expect(blocoAVista(topos.map((t) => ({ ...t, topo: t.topo + 1000, base: t.base + 1000 })), 100, 800, null).ativo).toBe('seg');
  });

  it('no fim da rolagem, o último bloco que aparece abaixo da linha (o último não chega a ela)', () => {
    const noFim = [{ chave: 'seg', topo: -300, base: -10 }, { chave: 'ter', topo: 90, base: 400 }, { chave: 'qua', topo: 420, base: 470 }];
    expect(blocoAVista(noFim, 100, 800, null).ativo).toBe('ter');
    expect(blocoAVista(noFim, 100, 800, null, true).ativo).toBe('qua');
  });

  it('o escolhido pelo clique vale enquanto a rolagem o traz e enquanto está à vista; depois volta a regra', () => {
    const indo = blocoAVista(topos.map((t) => ({ ...t, topo: t.topo + 2000, base: t.base + 2000 })), 100, 800, { chave: 'qua', viu: false });
    expect(indo).toEqual({ ativo: 'qua', escolhido: { chave: 'qua', viu: false } });
    const chegou = blocoAVista(topos, 100, 800, indo.escolhido);
    expect(chegou).toEqual({ ativo: 'qua', escolhido: { chave: 'qua', viu: true } });
    const saiu = blocoAVista(topos.map((t) => ({ ...t, topo: t.topo + 900, base: t.base + 900 })), 100, 800, chegou.escolhido);
    expect(saiu).toEqual({ ativo: 'seg', escolhido: null });
  });
});
