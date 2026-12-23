/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import { aniversariantesDosProximosDias } from '../../dominio/aniversariosDosAlunos';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import { layoutPadraoDaFabrica } from '../../dominio/layoutsPadrao.exemplo';
import { corDaAgenda } from '../../tema/tokens';
import { BlocoAniversarios } from './BlocoAniversarios';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto, tipo, categoria, Icone, corDoIcone }: { texto: string; tipo?: string; categoria?: object; Icone?: unknown; corDoIcone?: string }) =>
    require('react').createElement(require('react-native').Text, { testID: `selo-${categoria ? 'categoria' : tipo}`, comIcone: !!Icone, corDoIcone }, texto),
}));
jest.mock('../../ui/FotoDePerfil', () => ({
  IniciaisDePerfil: ({ nome }: { nome: string }) => require('react').createElement(require('react-native').View, { testID: `iniciais-de-${nome}` }),
}));
jest.mock('../agenda/itemDaAgenda', () => ({
  useCorDaAgenda: () => (cor: string) => require('../../tema/tokens').corDaAgenda(cor, 'escuro'),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar, desabilitado, motivo }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { accessibilityRole: 'button', accessibilityLabel: rotuloAcessivel ?? rotulo, accessibilityHint: desabilitado ? motivo : undefined,
      accessibilityState: { disabled: !!desabilitado }, disabled: desabilitado, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/IconeWhatsApp', () => ({ iconeWhatsApp: () => () => null }));
jest.mock('../layouts/useLayoutsAtivos', () => ({
  useLayoutsAtivos: () => ({ layouts: mockPadrao ? [mockPadrao] : [], padrao: mockPadrao, carregando: mockCarregando }),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel, titulo, children }: { visivel: boolean; titulo: string; children?: ReactNode }) =>
    visivel ? require('react').createElement(require('react-native').View, { testID: 'folha', accessibilityLabel: titulo }, children) : null,
}));

const mockAvisar = jest.fn();
let mockPadrao: import('../../api/layouts').LayoutDeEnvio | null = null;
let mockCarregando = false;
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const HOJE = '2026-11-25';
// Nomes e ids fictícios e sem dígitos: o teste do ano procura 4 dígitos no que aparece.
const NOMES = ['Ana', 'Bia', 'Caio', 'Dani', 'Edu', 'Fê', 'Gil', 'Hugo', 'Iara', 'Juca', 'Kátia'];
/** `n` aniversariantes a partir de hoje, um por dia (o primeiro faz hoje, o segundo amanhã), passados pela regra que ordena. */
const lista = (n: number) => aniversariantesDosProximosDias(
  NOMES.slice(0, n).map((nome, i) => ({ alunoId: `aluno-${nome}`, nome, dia: 25 + i > 30 ? 25 + i - 30 : 25 + i, mes: 25 + i > 30 ? 12 : 11 })),
  HOJE, 15);

function montar(n: number, tamanho: TamanhoDoBloco, dias = 15, aoAbrirFicha: (id: string) => void = () => undefined, telefones: Record<string, string | null> = {}) {
  let r!: ReactTestRenderer;
  const itens = lista(n).map((a) => ({ ...a, telefone: telefones[a.nome] ?? null }));
  Renderer.act(() => { r = Renderer.create(<BlocoAniversarios aniversariantes={itens} tamanho={tamanho} dias={dias} aoAbrirFicha={aoAbrirFicha} hoje={HOJE} />); });
  return r;
}

const linhas = (r: ReactTestRenderer | import('react-test-renderer').ReactTestInstance) => {
  const raiz = 'root' in r ? r.root : r;
  return raiz.findAll((no) => typeof no.type === 'string' && no.props.accessibilityHint === 'Abre a ficha do aluno').map((no) => String(no.props.accessibilityLabel));
};
const verTodos = (r: ReactTestRenderer) =>
  r.root.findAll((no) => typeof no.props.onPress === 'function' && /Ver todos os/.test(String(no.props.accessibilityLabel ?? '')));
/** Tudo o que aparece ou é lido: textos, nomes acessíveis e testIDs (cores do tema ficam de fora). */
const tudoQueSeLe = (r: ReactTestRenderer) => r.root.findAll((no) => typeof no.type === 'string').flatMap((no) => [
  ...(typeof no.props.children === 'string' ? [no.props.children] : []),
  ...(no.props.accessibilityLabel ? [String(no.props.accessibilityLabel)] : []),
  ...(no.props.accessibilityHint ? [String(no.props.accessibilityHint)] : []),
  ...(no.props.testID ? [String(no.props.testID)] : []),
]).join(' | ');

describe('BlocoAniversarios', () => {
  it.each([
    [0, 1, 0], [1, 1, 1], [3, 1, 3], [4, 1, 3], [7, 1, 3], [11, 1, 3],
    [0, 2, 0], [1, 2, 1], [3, 2, 3], [5, 2, 5], [6, 2, 5], [11, 2, 5],
    [0, 3, 0], [1, 3, 1], [3, 3, 3], [4, 3, 4], [7, 3, 7], [11, 3, 10],
  ] as const)('%i aniversariantes no tamanho %i: mostra %i e o "Ver todos (N)" quando sobra', (total, tamanho, mostrados) => {
    const r = montar(total, tamanho);
    expect(linhas(r)).toHaveLength(mostrados);
    expect(verTodos(r).map((b) => b.props.accessibilityLabel)).toEqual(total > mostrados ? [`Ver todos os aniversários (${total})`] : []);
    expect(r.root.findAll((no) => typeof no.type === 'string' && no.props.children === `Ver todos os aniversários (${total})`)).toHaveLength(total > mostrados ? 1 : 0);
  });

  it('na ordem da data, com as iniciais, "Hoje" no selo do bolo na cor dos Aniversários, "Amanhã · dia dd/mm" e "Em N dias · dia dd/mm"', () => {
    const r = montar(4, 3);
    expect(linhas(r)).toEqual(['Ana, hoje', 'Bia, amanhã, quinta-feira, 26/11', 'Caio, em 2 dias, sexta-feira, 27/11', 'Dani, em 3 dias, sábado, 28/11']);
    const textos = r.root.findAll((no) => typeof no.type === 'string' && typeof no.props.children === 'string').map((no) => no.props.children);
    expect(textos).toEqual(expect.arrayContaining(['Amanhã · qui 26/11', 'Em 2 dias · sex 27/11', 'Em 3 dias · sáb 28/11']));
    // Só o de hoje ganha o selo: bolo na cor da categoria Aniversários da Agenda (a mesma do tema em uso).
    const selos = r.root.findAll((no) => typeof no.type === 'string' && String(no.props.testID ?? '').startsWith('selo-'));
    expect(selos.map((no) => [no.props.testID, no.props.children, no.props.comIcone, no.props.corDoIcone]))
      .toEqual([['selo-categoria', 'Hoje', true, corDaAgenda('MAGENTA', 'escuro')]]);
    expect(r.root.findAll((no) => typeof no.type === 'string' && String(no.props.testID ?? '').startsWith('iniciais-de-')).map((no) => no.props.testID))
      .toEqual(['iniciais-de-Ana', 'iniciais-de-Bia', 'iniciais-de-Caio', 'iniciais-de-Dani']);
  });

  it('tocar no nome abre a ficha do aluno', () => {
    const aoAbrir = jest.fn();
    const r = montar(3, 1, 15, aoAbrir);
    const bia = r.root.findAll((no) => typeof no.props.onPress === 'function' && no.props.accessibilityLabel === 'Bia, amanhã, quinta-feira, 26/11')[0];
    Renderer.act(() => bia.props.onPress());
    expect(aoAbrir).toHaveBeenCalledWith('aluno-Bia');
  });

  it('"Ver todos (N)" abre a folha com todos, na mesma apresentação; tocar num nome lá fecha a folha e abre a ficha', () => {
    const aoAbrir = jest.fn();
    const r = montar(11, 1, 15, aoAbrir);
    expect(r.root.findAll((no) => no.props.testID === 'folha')).toHaveLength(0);
    Renderer.act(() => verTodos(r)[0].props.onPress());
    const folha = r.root.findByProps({ testID: 'folha' });
    expect(folha.props.accessibilityLabel).toBe('Aniversários');
    expect(linhas(folha)).toHaveLength(11);
    expect(linhas(folha).slice(0, 3)).toEqual(['Ana, hoje', 'Bia, amanhã, quinta-feira, 26/11', 'Caio, em 2 dias, sexta-feira, 27/11']);
    expect(linhas(r)).toHaveLength(3 + 11);
    const kati = folha.findAll((no) => typeof no.props.onPress === 'function' && no.props.accessibilityLabel === 'Kátia, em 10 dias, sábado, 05/12')[0];
    Renderer.act(() => kati.props.onPress());
    expect(aoAbrir).toHaveBeenCalledWith('aluno-Kátia');
    expect(r.root.findAll((no) => no.props.testID === 'folha')).toHaveLength(0);
  });

  it.each([[0, 'Nenhum aniversário hoje'], [3, 'Nenhum aniversário nos próximos 3 dias'], [7, 'Nenhum aniversário nos próximos 7 dias'], [15, 'Nenhum aniversário nos próximos 15 dias']] as const)(
    'sem aniversariante em %i dias: uma linha diz isso e não há lista', (dias, frase) => {
      const r = montar(0, 2, dias);
      expect(tudoQueSeLe(r)).toBe(frase);
    });

  it('nunca a idade nem o ano: nada de 4 dígitos nem "anos" no que se vê ou se lê, no bloco e na folha', () => {
    const r = montar(11, 3);
    Renderer.act(() => verTodos(r)[0].props.onPress());
    const texto = tudoQueSeLe(r);
    expect(texto).toContain('Kátia');
    expect(texto).not.toMatch(/\b\d{4}\b/);
    expect(texto).not.toMatch(/\banos?\b/i);
  });

  describe('Dar parabéns', () => {
    const parabens = (r: ReactTestRenderer | import('react-test-renderer').ReactTestInstance) =>
      ('root' in r ? r.root : r).findAll((no) => typeof no.props.onPress === 'function' && /^Dar parabéns a .+ pelo WhatsApp$/.test(String(no.props.accessibilityLabel ?? '')));
    let abrir: jest.SpyInstance;
    beforeEach(() => {
      mockAvisar.mockClear();
      abrir = jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
    });
    afterEach(() => abrir.mockRestore());

    it('um botão por linha, com o nome no rótulo acessível, fora do link da ficha', () => {
      const r = montar(3, 1, 15, undefined, { Ana: '(11) 91234-5678' });
      expect(parabens(r).map((b) => b.props.accessibilityLabel)).toEqual(['Dar parabéns a Ana pelo WhatsApp', 'Dar parabéns a Bia pelo WhatsApp', 'Dar parabéns a Caio pelo WhatsApp']);
      expect(linhas(r)).toHaveLength(3);
      // Irmão do link, nunca dentro dele: cada linha (listitem) tem o link e o botão, e o link não contém o botão.
      for (const link of r.root.findAll((no) => typeof no.type === 'string' && no.props.accessibilityHint === 'Abre a ficha do aluno')) {
        expect(parabens(link)).toHaveLength(0);
      }
    });

    it('tocar no botão abre só o WhatsApp, nunca a ficha', () => {
      const aoAbrir = jest.fn();
      const r = montar(1, 1, 15, aoAbrir, { Ana: '(11) 91234-5678' });
      Renderer.act(() => parabens(r)[0].props.onPress());
      expect(abrir).toHaveBeenCalledTimes(1);
      expect(aoAbrir).not.toHaveBeenCalled();
    });

    it('com telefone abre o WhatsApp com a mensagem pronta (a mesma no dia e antes dele)', () => {
      const r = montar(2, 1, 15, undefined, { Ana: '(11) 91234-5678', Bia: '21987654321' });
      Renderer.act(() => parabens(r)[0].props.onPress());
      Renderer.act(() => parabens(r)[1].props.onPress());
      const texto = (nome: string) => encodeURIComponent(`Feliz aniversário, ${nome}! Tudo de bom no seu novo ano. Conta comigo nos treinos!`);
      expect(abrir.mock.calls).toEqual([[`https://wa.me/5511912345678?text=${texto('Ana')}`], [`https://wa.me/5521987654321?text=${texto('Bia')}`]]);
    });

    describe('com o layout padrão da consultoria', () => {
      const textoAberto = () => decodeURIComponent(String(abrir.mock.calls[0][0]).split('?text=')[1]);
      beforeEach(() => { mockPadrao = { ...layoutPadraoDaFabrica('ANIVERSARIO'), conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#! Parabéns pelo #ANIVERSARIO.DIA_MES#. 🎉' }; });
      afterEach(() => { mockPadrao = null; });

      it('troca as tags pelo nome e pelo dia, sem emoji fora do BMP', () => {
        const r = montar(1, 1, 15, undefined, { Ana: '(11) 91234-5678' });
        Renderer.act(() => parabens(r)[0].props.onPress());
        expect(textoAberto()).toBe('Feliz aniversário, Ana! Parabéns pelo 25/11.');
      });

      it('enquanto o layout carrega, o botão fica desabilitado com o motivo e não abre nada; depois de carregar, usa o layout', () => {
        mockCarregando = true;
        const guardado = mockPadrao;
        mockPadrao = null;
        try {
          const r = montar(1, 1, 15, undefined, { Ana: '(11) 91234-5678' });
          const [botao] = parabens(r);
          expect(botao.props.disabled).toBe(true);
          expect(botao.props.accessibilityHint).toBe('Carregando a mensagem…');
          Renderer.act(() => botao.props.onPress());
          expect(abrir).not.toHaveBeenCalled();
          mockCarregando = false;
          mockPadrao = guardado;
          const itens = lista(1).map((a) => ({ ...a, telefone: '(11) 91234-5678' }));
          Renderer.act(() => r.update(<BlocoAniversarios aniversariantes={itens} tamanho={1} dias={15} aoAbrirFicha={() => undefined} hoje={HOJE} />));
          Renderer.act(() => parabens(r)[0].props.onPress());
          expect(textoAberto()).toBe('Feliz aniversário, Ana! Parabéns pelo 25/11.');
        } finally {
          mockCarregando = false;
        }
      });

      it('sem nome, nada de ", !" no texto', () => {
        let r!: ReactTestRenderer;
        const [ana] = lista(1);
        Renderer.act(() => { r = Renderer.create(<BlocoAniversarios aniversariantes={[{ ...ana, nome: ' ', telefone: '11912345678' }]} tamanho={1} dias={15} aoAbrirFicha={() => undefined} hoje={HOJE} />); });
        Renderer.act(() => parabens(r)[0].props.onPress());
        expect(textoAberto()).toBe('Feliz aniversário! Parabéns pelo 25/11.');
      });
    });

    it('sem telefone, ou com telefone inválido: desabilitado com o motivo, nunca some, e não abre nada', () => {
      const r = montar(2, 1, 15, undefined, { Bia: '123' });
      const botoes = parabens(r);
      expect(botoes).toHaveLength(2);
      for (const b of botoes) {
        expect(b.props.disabled).toBe(true);
        expect(b.props.accessibilityHint).toBe('Sem telefone cadastrado.');
      }
      expect(abrir).not.toHaveBeenCalled();
    });

    it('se o WhatsApp não abre, avisa sem alert', async () => {
      abrir.mockRejectedValueOnce(new Error('sem app'));
      const r = montar(1, 1, 15, undefined, { Ana: '(11) 91234-5678' });
      await Renderer.act(async () => { parabens(r)[0].props.onPress(); });
      expect(mockAvisar).toHaveBeenCalledWith('Não foi possível abrir o WhatsApp.', 'perigo');
    });

    it('lista estreita (celular): só o símbolo, com o mesmo rótulo; sem telefone, o motivo escrito uma vez e lido no botão', () => {
      const janela = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
      try {
        const aoAbrir = jest.fn();
        const r = montar(2, 1, 15, aoAbrir, { Ana: '(11) 91234-5678' });
        const [ana, bia] = parabens(r);
        expect([ana.props.accessibilityLabel, bia.props.accessibilityLabel]).toEqual(['Dar parabéns a Ana pelo WhatsApp', 'Dar parabéns a Bia pelo WhatsApp']);
        // Sem o rótulo "Dar parabéns" na tela: o texto do botão largo não aparece.
        expect(r.root.findAll((no) => typeof no.type === 'string' && no.props.children === 'Dar parabéns')).toHaveLength(0);
        expect(bia.props.disabled).toBe(true);
        expect(bia.props.accessibilityHint).toBe('Sem telefone cadastrado.');
        expect(r.root.findAll((no) => typeof no.type === 'string' && no.props.children === 'Sem telefone cadastrado.')).toHaveLength(1);
        Renderer.act(() => ana.props.onPress());
        expect(abrir).toHaveBeenCalledTimes(1);
        expect(aoAbrir).not.toHaveBeenCalled();
      } finally {
        janela.mockRestore();
      }
    });

    it('na folha do "Ver todos" também há um por linha', () => {
      const r = montar(11, 1, 15, undefined, { Kátia: '(11) 91234-5678' });
      Renderer.act(() => verTodos(r)[0].props.onPress());
      const folha = r.root.findByProps({ testID: 'folha' });
      expect(parabens(folha)).toHaveLength(11);
      Renderer.act(() => parabens(folha).find((b) => b.props.accessibilityLabel === 'Dar parabéns a Kátia pelo WhatsApp')!.props.onPress());
      expect(abrir).toHaveBeenCalledTimes(1);
    });
  });
});
