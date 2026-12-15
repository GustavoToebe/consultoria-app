/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import * as DocumentPicker from 'expo-document-picker';

import { GuardaDeSaida, useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { EditorModeloDeContrato } from './EditorModeloDeContrato';

/**
 * Guarda de saída (Voltar e qualquer saída pela guarda), confirmação antes de trocar um texto já alterado ("Usar modelo",
 * "Importar" › Word, PDF e Colar texto) e as três colunas decididas pela área medida do editor, não pela janela.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useNavigation: () => ({ addListener: () => () => undefined }),
  usePathname: () => '/treinador/contratos',
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(() => Promise.resolve({ canceled: true, assets: null })) }));
jest.mock('../../api/contratos', () => ({
  alterarModeloDeContrato: jest.fn(),
  criarModeloDeContrato: jest.fn(),
  importarDocxDeModelo: jest.fn(),
  importarPdfDeModelo: jest.fn(),
  listarModelosDeContrato: jest.fn(),
  LIMITES_DO_CONTRATO: { nomeDoModelo: 120, textoDoModelo: 100000, arquivoImportado: 1024 * 1024 - 16 * 1024 },
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ marca: { nome: 'Consultoria Exemplo' }, pode: () => true }) }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar, desabilitado }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; desabilitado?: boolean }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: () => { if (!desabilitado) aoTocar(); } }),
}));
jest.mock('../../ui/Campo', () => {
  const React = require('react') as typeof import('react');
  const { TextInput } = require('react-native') as typeof import('react-native');
  return {
    Campo: React.forwardRef(function Campo({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }, _ref) {
      return React.createElement(TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar });
    }),
  };
});
jest.mock('../../ui/editor/EditorDocumentoRico', () => {
  const React = require('react') as typeof import('react');
  const { TextInput, View } = require('react-native') as typeof import('react-native');
  return {
    EditorDocumentoRico: React.forwardRef(function EditorDocumentoRico({ rotulo, valor, aoMudar, aoInserirTag }: { rotulo: string; valor: string; aoMudar: (t: string) => void; aoInserirTag?: () => void }, ref) {
      React.useImperativeHandle(ref, () => ({ inserirNoCursor: () => undefined }));
      return React.createElement(TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar, ...({ aoInserirTag } as object) });
    }),
    PreviaFolhaDocumento: () => React.createElement(View, { testID: 'previa' }),
    sanitizarHtmlEditor: (html: string) => html,
  };
});
jest.mock('../../ui/editor/PainelDeTags', () => ({ PainelDeTags: () => require('react').createElement(require('react-native').View, { testID: 'tags' }) }));
jest.mock('../../ui/Cabecalho', () => ({
  Cabecalho: ({ acoes }: { acoes?: ReactNode }) => require('react').createElement(require('react-native').View, null, acoes),
}));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/DicaDeTexto', () => ({ DicaDeTexto: () => null }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: () => null }));
jest.mock('../plano/IndicadorDeSalvamento', () => ({ IndicadorDeSalvamento: () => null }));
jest.mock('../../contratos/VisualizadorPdf', () => ({ VisualizadorPdf: () => require('react').createElement(require('react-native').View, { testID: 'visualizador' }) }));
jest.mock('../../ui/Cartao', () => ({
  Cartao: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/Estados', () => ({ Alerta: () => null, MensagemErro: () => null }));
jest.mock('../../ui/LinhaDaLista', () => ({
  ListaDeLinhas: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children),
  LinhaDaLista: ({ acoes }: { acoes?: ReactNode }) => require('react').createElement(require('react-native').View, null, acoes),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel = true, children, rodape }: { visivel?: boolean; children?: ReactNode; rodape?: ReactNode }) =>
    (visivel ? require('react').createElement(require('react-native').View, null, children, rodape) : null),
  usePortalDaFolha: () => undefined,
}));
jest.mock('../../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: (p: { visivel: boolean; titulo: string; rotuloConfirmar: string; rotuloCancelar?: string; acaoPrincipal?: { rotulo: string; aoTocar: () => void }; aoConfirmar: () => void; aoCancelar: () => void }) => {
    if (!p.visivel) return null;
    const React = require('react') as typeof import('react');
    const { View, Pressable } = require('react-native') as typeof import('react-native');
    return React.createElement(View, { accessibilityLabel: p.titulo },
      React.createElement(Pressable, { accessibilityLabel: p.rotuloConfirmar, onPress: p.aoConfirmar }),
      React.createElement(Pressable, { accessibilityLabel: p.rotuloCancelar ?? 'Cancelar', onPress: p.aoCancelar }),
      p.acaoPrincipal ? React.createElement(Pressable, { accessibilityLabel: p.acaoPrincipal.rotulo, onPress: p.acaoPrincipal.aoTocar }) : null);
  },
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const { Pressable } = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const MODELO = {
  id: 'm1', nome: 'Modelo exemplo', texto: '<p>Texto salvo.</p>', modalidadeSugerida: null, versao: 1,
  arquivadoEm: null, atualizadoEm: '2026-12-01T12:00:00Z',
} as unknown as import('../../api/contratos').ModeloDeContrato;

/** Uma saída pela guarda (menu, trilha): pergunta se há alteração pendente. */
function Menu({ aoSair }: { aoSair: () => void }) {
  const { confirmar } = useSaidaGuardada();
  return <Pressable accessibilityLabel="Ir pelo menu" onPress={() => confirmar(aoSair)} />;
}

function achar(raiz: Raiz, rotulo: string) {
  return raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo).at(-1);
}
function tocar(raiz: Raiz, rotulo: string) {
  const alvo = raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function').at(-1);
  if (!alvo) throw new Error(`Não achei “${rotulo}”.`);
  (alvo.props.onPress as () => void)();
}
function digitar(raiz: Raiz, rotulo: string, texto: string) {
  const campo = raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onChangeText === 'function').at(-1);
  if (!campo) throw new Error(`Não achei o campo “${rotulo}”.`);
  (campo.props.onChangeText as (t: string) => void)(texto);
}
function medir(raiz: Raiz, largura: number) {
  const caixa = raiz.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  (caixa.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: largura, height: 800, x: 0, y: 0 } } });
}

async function montar(aoFechar = jest.fn(), aoSair = jest.fn()) {
  let raiz!: Raiz;
  await Renderer.act(async () => {
    raiz = Renderer.create(
      <GuardaDeSaida>
        <EditorModeloDeContrato modelo={MODELO} podeAlterar aoSalvar={jest.fn()} aoFechar={aoFechar} />
        <Menu aoSair={aoSair} />
      </GuardaDeSaida>,
    );
  });
  return raiz;
}

beforeAll(() => {
  jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'android');
});
beforeEach(() => { (DocumentPicker.getDocumentAsync as jest.Mock).mockClear(); });

describe('EditorModeloDeContrato: guarda de saída', () => {
  it('sem alteração, Voltar fecha na hora', async () => {
    const aoFechar = jest.fn();
    const raiz = await montar(aoFechar);
    await Renderer.act(async () => { tocar(raiz, 'Voltar'); });
    expect(aoFechar).toHaveBeenCalledTimes(1);
    expect(achar(raiz, 'Sair sem salvar?')).toBeUndefined();
  });

  it('com alteração, Voltar e o menu perguntam antes; "Continuar editando" fica', async () => {
    const aoFechar = jest.fn();
    const aoSair = jest.fn();
    const raiz = await montar(aoFechar, aoSair);
    await Renderer.act(async () => { digitar(raiz, 'Nome do modelo', 'Outro nome'); });
    await Renderer.act(async () => { tocar(raiz, 'Voltar'); });
    expect(achar(raiz, 'Sair sem salvar?')).toBeTruthy();
    expect(achar(raiz, 'Salvar e sair')).toBeTruthy();
    await Renderer.act(async () => { tocar(raiz, 'Continuar editando'); });
    expect(aoFechar).not.toHaveBeenCalled();
    await Renderer.act(async () => { tocar(raiz, 'Ir pelo menu'); });
    expect(achar(raiz, 'Sair sem salvar?')).toBeTruthy();
    await Renderer.act(async () => { tocar(raiz, 'Sair sem salvar'); });
    expect(aoSair).toHaveBeenCalledTimes(1);
  });
});

describe('EditorModeloDeContrato: trocar o texto inteiro', () => {
  it('texto intocado: "Usar modelo" aplica sem perguntar', async () => {
    const raiz = await montar();
    await Renderer.act(async () => { tocar(raiz, 'Começar de um modelo pronto'); });
    const usar = raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string'
      && (n.props.accessibilityLabel as string).startsWith('Usar o modelo ') && typeof n.props.onPress === 'function')[0];
    await Renderer.act(async () => { (usar.props.onPress as () => void)(); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeUndefined();
    const editor = raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0];
    expect(editor.props.value).not.toBe('<p>Texto salvo.</p>');
  });

  it('texto alterado: "Usar modelo" pede confirmação; cancelar mantém o texto e confirmar troca', async () => {
    const raiz = await montar();
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato', '<p>Meu texto.</p>'); });
    await Renderer.act(async () => { tocar(raiz, 'Começar de um modelo pronto'); });
    const usar = () => raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string'
      && (n.props.accessibilityLabel as string).startsWith('Usar o modelo ') && typeof n.props.onPress === 'function')[0];
    await Renderer.act(async () => { (usar().props.onPress as () => void)(); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeTruthy();
    await Renderer.act(async () => { tocar(raiz, 'Cancelar'); });
    const valor = () => raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0].props.value;
    expect(valor()).toBe('<p>Meu texto.</p>');
    await Renderer.act(async () => { (usar().props.onPress as () => void)(); });
    await Renderer.act(async () => { tocar(raiz, 'Substituir texto'); });
    expect(valor()).not.toBe('<p>Meu texto.</p>');
  });

  it('"Importar" › Word: abre o seletor na hora (mesmo com texto alterado); a confirmação fica para o "Trazer"', async () => {
    const api = require('../../api/contratos') as { importarDocxDeModelo: jest.Mock };
    api.importarDocxDeModelo.mockResolvedValueOnce({ nomeSugerido: 'Do Word', html: '<p>Do Word.</p>' });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///c.docx', name: 'c.docx' }] });
    const raiz = await montar();
    const valor = () => raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0].props.value;
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato', '<p>Meu texto.</p>'); });
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'Word (.docx)'); });
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledTimes(1);
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeUndefined();
    expect(raiz.root.findAll((n) => n.props.testID === 'previa').length).toBeGreaterThan(0);
    expect(valor()).toBe('<p>Meu texto.</p>');
    await Renderer.act(async () => { tocar(raiz, 'Trazer para o editor'); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeTruthy();
    await Renderer.act(async () => { tocar(raiz, 'Substituir texto'); });
    expect(valor()).toBe('<p>Do Word.</p>');
  });

  it('"Importar" › PDF: prévia do que a API leu; "Trazer para o editor" troca o texto sem perguntar se ele não mudou', async () => {
    const api = require('../../api/contratos') as { importarPdfDeModelo: jest.Mock };
    api.importarPdfDeModelo.mockResolvedValueOnce({ nomeSugerido: 'Contrato do PDF', html: '<h2>Contrato</h2><p>Do PDF.</p>' });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///c.pdf', name: 'c.pdf', mimeType: 'application/pdf' }] });
    const raiz = await montar();
    const valor = () => raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0].props.value;
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'PDF'); });
    expect((DocumentPicker.getDocumentAsync as jest.Mock).mock.calls[0][0].type).toContain('application/pdf');
    expect(api.importarPdfDeModelo).toHaveBeenCalledWith(expect.objectContaining({ nome: 'c.pdf', uri: 'file:///c.pdf' }));
    expect(valor()).toBe('<p>Texto salvo.</p>');
    await Renderer.act(async () => { tocar(raiz, 'Trazer para o editor'); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeUndefined();
    expect(valor()).toBe('<h2>Contrato</h2><p>Do PDF.</p>');
    expect(achar(raiz, 'Nome do modelo')?.props.value).toBe('Modelo exemplo');
    expect(achar(raiz, 'PDF')).toBeUndefined();
  });

  it('arquivo acima de 1 MB: avisa na folha sem enviar (o corte da API viria antes de ler)', async () => {
    const api = require('../../api/contratos') as { importarPdfDeModelo: jest.Mock };
    api.importarPdfDeModelo.mockClear();
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///g.pdf', name: 'g.pdf', size: 2 * 1024 * 1024 }] });
    const raiz = await montar();
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'PDF'); });
    expect(api.importarPdfDeModelo).not.toHaveBeenCalled();
    expect(achar(raiz, 'Trazer para o editor')).toBeUndefined();
  });

  it('fechar a folha durante a leitura descarta a resposta (nem prévia, nem troca)', async () => {
    const api = require('../../api/contratos') as { importarPdfDeModelo: jest.Mock };
    let responder!: (v: unknown) => void;
    api.importarPdfDeModelo.mockReturnValueOnce(new Promise((r) => { responder = r; }));
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///c.pdf', name: 'c.pdf' }] });
    const raiz = await montar();
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'PDF'); });
    const folha = raiz.root.findAll((n) => typeof n.props.aoFechar === 'function' && n.props.titulo === 'Importar texto do contrato')[0];
    await Renderer.act(async () => { (folha.props.aoFechar as () => void)(); });
    await Renderer.act(async () => { responder({ nomeSugerido: 'x', html: '<p>Tarde.</p>' }); });
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    expect(raiz.root.findAll((n) => n.props.testID === 'previa' && n.parent?.props.titulo === 'Importar texto do contrato')).toHaveLength(0);
    expect(achar(raiz, 'Trazer para o editor')).toBeUndefined();
  });

  it('"Importar" › Colar texto: prévia e "Trazer para o editor"; com texto alterado pede confirmação', async () => {
    const raiz = await montar();
    const valor = () => raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0].props.value;
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'Colar texto'); });
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato colado', 'CONTRATO\n- Treino para #ALUNO.NOME#'); });
    expect(raiz.root.findAll((n) => n.props.testID === 'previa').length).toBeGreaterThan(0);
    await Renderer.act(async () => { tocar(raiz, 'Trazer para o editor'); });
    expect(valor()).toBe('<h2>CONTRATO</h2><ul><li>Treino para #ALUNO.NOME#</li></ul>');
    expect(achar(raiz, 'Texto do contrato colado')).toBeUndefined();

    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'Colar texto'); });
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato colado', 'Outro texto.'); });
    await Renderer.act(async () => { tocar(raiz, 'Trazer para o editor'); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeTruthy();
    expect(valor()).toBe('<h2>CONTRATO</h2><ul><li>Treino para #ALUNO.NOME#</li></ul>');
    await Renderer.act(async () => { tocar(raiz, 'Substituir texto'); });
    expect(valor()).toBe('<p>Outro texto.</p>');
  });

  it('texto apagado (só a casca do editor rico) não pede confirmação', async () => {
    const raiz = await montar();
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato', '<p></p>'); });
    await Renderer.act(async () => { tocar(raiz, 'Importar'); });
    await Renderer.act(async () => { tocar(raiz, 'Colar texto'); });
    await Renderer.act(async () => { digitar(raiz, 'Texto do contrato colado', 'Novo.'); });
    await Renderer.act(async () => { tocar(raiz, 'Trazer para o editor'); });
    expect(achar(raiz, 'Substituir o texto do contrato?')).toBeUndefined();
  });
});

describe('EditorModeloDeContrato: colunas pela área do editor', () => {
  const editor = (raiz: Raiz) => raiz.root.findAll((n) => n.props.accessibilityLabel === 'Texto do contrato' && typeof n.props.onChangeText === 'function')[0];

  it('área estreita (abaixo de 880): texto e prévia empilhados, sem a coluna de tags; as tags vêm pelo "Inserir tag"', async () => {
    const raiz = await montar();
    await Renderer.act(async () => { medir(raiz, 600); });
    expect(raiz.root.findAll((n) => n.props.testID === 'coluna-das-tags')).toHaveLength(0);
    expect(raiz.root.findAll((n) => n.props.testID === 'tags')).toHaveLength(0);
    expect(raiz.root.findAll((n) => n.props.testID === 'visualizador').length).toBeGreaterThan(0);
    await Renderer.act(async () => { (editor(raiz).props.aoInserirTag as () => void)(); });
    expect(raiz.root.findAll((n) => n.props.testID === 'tags').length).toBeGreaterThan(0);
  });

  it('área larga: três colunas (texto, prévia e tags), sem o "Inserir tag" da barra', async () => {
    const raiz = await montar();
    await Renderer.act(async () => { medir(raiz, 1232); });
    for (const id of ['coluna-do-texto', 'coluna-da-previa', 'coluna-das-tags']) expect(raiz.root.findAll((n) => n.props.testID === id).length).toBeGreaterThan(0);
    expect(raiz.root.findAll((n) => n.props.testID === 'tags').length).toBeGreaterThan(0);
    expect(editor(raiz).props.aoInserirTag).toBeUndefined();
  });
});
