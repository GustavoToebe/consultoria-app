/* eslint-disable @typescript-eslint/no-require-imports */
import type { SecaoMobilidade } from '../../dominio/mobilidade';
import { ItensDaSecao } from './ItemDeMobilidade';

/**
 * Itens da seção na receita das séries do treino (30/11): linhas recolhidas com o nome acessível do item; tocar abre só a
 * linha (formulário e prévia); o rodapé tem "Excluir item" e "Fechar edição"; o "Novo item" fica no fim (com o motivo,
 * desabilitado, na seção cheia). A prévia segue a preferência `previaNoEditor`. Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
let mockPrevia = 'SEMPRE_ABERTA';
const mockEscolher = jest.fn();
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { previaNoEditor: mockPrevia }, escolherPreferencia: mockEscolher }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
const toque = ({ rotuloAcessivel, rotulo, aoTocar, desabilitado }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void; desabilitado?: boolean }) =>
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar, disabled: desabilitado });
jest.mock('../../ui/Botao', () => ({ Botao: toque }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: toque }));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotuloAcessivel, rotulo }: { rotuloAcessivel?: string; rotulo: string }) => require('react').createElement(require('react-native').View, { accessibilityLabel: `campo ${rotuloAcessivel ?? rotulo}` }),
}));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  LARGURA_DA_ALCA: 24, useArrasteDaLista: () => ({}), AlcaDeArraste: () => null,
  ItemArrastavel: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/abrirLinkExterno', () => ({ abrirLinkExterno: jest.fn() }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('../biblioteca/VideoDoExercicioEditor', () => ({ miniaturaDoYoutube: (id: string) => `miniatura:${id}` }));
jest.mock('../treino/BotaoDaPreviaDaSerie', () => ({
  BotaoDaPreviaDaSerie: ({ aberta, aoTocar }: { aberta: boolean; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: aberta ? 'Minimizar prévia' : 'Mostrar prévia para o aluno', onPress: aoTocar }),
}));
jest.mock('../treino/LinhaDoFormulario', () => ({
  deveEmpilhar: () => false, LARGURA_DO_NOME_DA_LINHA: 124,
  LinhaDoFormulario: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('./PreviaDaMobilidade', () => ({
  PreviaDoItem: ({ acao }: { acao?: unknown }) => require('react').createElement(require('react-native').View, { accessibilityLabel: 'prévia do item' }, acao),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const SECAO: SecaoMobilidade = {
  uid: 's1', titulo: 'Aquecimento', itens: [
    { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: 'https://youtu.be/exemploFicticio', observacao: 'Sem dor.' },
    { uid: 'i2', nome: 'Lunge', prescricao: '', videoUrl: '', observacao: '' },
  ],
};

const rotulos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.accessibilityLabel === 'string').map((x) => x.props.accessibilityLabel as string);
const tocar = (raiz: Raiz, rotulo: string | RegExp) => {
  const alvo = raiz.root.findAll((x) => typeof x.type !== 'string' && typeof x.props.onPress === 'function'
    && (typeof rotulo === 'string' ? x.props.accessibilityLabel === rotulo : rotulo.test(x.props.accessibilityLabel ?? '')))[0];
  Renderer.act(() => alvo.props.onPress());
};

function montar(props: Partial<Parameters<typeof ItensDaSecao>[0]> = {}) {
  const aoAbrir = jest.fn();
  const aoRemover = jest.fn();
  const aoNovo = jest.fn();
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(<ItensDaSecao secao={SECAO} abertoUid={null} aoAbrir={aoAbrir} focarUid={null} aoMudar={jest.fn()} aoMover={jest.fn()}
      aoRemover={aoRemover} aoNovo={aoNovo} {...props} />);
  });
  return { raiz, aoAbrir, aoRemover, aoNovo };
}

describe('ItensDaSecao', () => {
  beforeEach(() => { mockPrevia = 'SEMPRE_ABERTA'; mockEscolher.mockClear(); });

  it('recolhidas: o nome acessível diz nome, prescrição (ou a falta dela) e o vídeo; nenhum campo à vista', () => {
    const { raiz } = montar();
    const r = rotulos(raiz);
    expect(r).toContain('Item 1 de 2: Gato-vaca, 2 x 10, com vídeo, com observação');
    expect(r).toContain('Item 2 de 2: Lunge, sem prescrição');
    expect(r.some((x) => x.startsWith('campo '))).toBe(false);
    expect(r).toContain('Novo item em Aquecimento');
  });

  it('tocar na linha pede para abrir; tocar na aberta pede para fechar', () => {
    const { raiz, aoAbrir } = montar();
    tocar(raiz, /^Item 2 de 2/);
    expect(aoAbrir).toHaveBeenLastCalledWith('i2');
    const aberta = montar({ abertoUid: 'i2' });
    tocar(aberta.raiz, /^Item 2 de 2/);
    expect(aberta.aoAbrir).toHaveBeenLastCalledWith(null);
  });

  it('aberta: Nome, Prescrição, Vídeo e Observação, a prévia e o rodapé com Excluir item e Fechar edição', () => {
    const { raiz, aoAbrir, aoRemover } = montar({ abertoUid: 'i2' });
    const r = rotulos(raiz);
    expect(r).toEqual(expect.arrayContaining(['campo Nome do item 2', 'campo Prescrição do item 2', 'campo Vídeo do item 2 (link do YouTube, opcional)', 'campo Observação do item 2 (opcional)', 'prévia do item']));
    expect(r).not.toContain('campo Nome do item 1');
    tocar(raiz, 'Excluir item: Lunge');
    expect(aoRemover).toHaveBeenCalled();
    tocar(raiz, 'Fechar edição do item 2');
    expect(aoAbrir).toHaveBeenLastCalledWith(null);
  });

  it('Observação: até 300, com a contagem ligada ao campo; mudar manda só a observação', () => {
    const aoMudar = jest.fn();
    const { raiz } = montar({ abertoUid: 'i1', aoMudar });
    const campo = raiz.root.findAll((x) => x.props.rotuloAcessivel === 'Observação do item 1 (opcional)')[0];
    expect(campo.props.valor).toBe('Sem dor.');
    expect(campo.props.maxLength).toBe(300);
    expect(campo.props.ajudaForaDoCampo.texto).toBe('8 de 300 caracteres');
    expect(campo.props.erro).toBeNull();
    Renderer.act(() => campo.props.aoMudar('Sem pressa.'));
    expect(aoMudar).toHaveBeenLastCalledWith(0, { observacao: 'Sem pressa.' });
  });

  it('a prévia minimizada pela preferência; "Prévia" grava Sempre aberta', () => {
    mockPrevia = 'SEMPRE_MINIMIZADA';
    const { raiz } = montar({ abertoUid: 'i1' });
    expect(rotulos(raiz)).not.toContain('prévia do item');
    tocar(raiz, 'Mostrar prévia para o aluno');
    expect(mockEscolher).toHaveBeenCalledWith({ previaNoEditor: 'SEMPRE_ABERTA' });
  });

  it('"Novo item" adiciona; na seção cheia fica desabilitado com o motivo', () => {
    const { raiz, aoNovo } = montar();
    tocar(raiz, 'Novo item em Aquecimento');
    expect(aoNovo).toHaveBeenCalled();
    const cheia = montar({ motivoSemNovo: 'No máximo 40 itens por seção.' });
    const botao = cheia.raiz.root.findAll((x) => typeof x.type !== 'string' && x.props.accessibilityLabel === 'Novo item')[0];
    expect(botao.props.disabled).toBe(true);
  });
});
