/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { IconeBotao } from '../../ui/IconeBotao';
import { AtalhosDosBlocos, useBlocosRecolhiveis, type BlocosRecolhiveis } from './BlocosDoPrescrito';

// Cada ícone com o nome dele, para conferir qual o botão desenha.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, nome) => Object.assign(() => null, { displayName: String(nome) }) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').CLARO, bordas: { bloco: 1 }, fatorTexto: 1 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CHAVES = ['seg', 'ter', 'qua'];
const ATALHOS = CHAVES.map((chave) => ({ chave, rotulo: chave, titulo: chave, recolhivel: true }));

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
