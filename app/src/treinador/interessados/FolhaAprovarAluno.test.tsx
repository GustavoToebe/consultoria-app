/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { LayoutDeEnvio } from '../../api/layouts';
import type { AprovacaoResponse, InscricaoDetalhe } from '../../api/inscricoesTipos';
import { layoutPadraoDaFabrica } from '../../dominio/layoutsPadrao.exemplo';
import { LINK_DE_ENTRADA_DO_ALUNO } from '../../dominio/otpAluno';
import { tagsDesconhecidas } from '../../dominio/tagsDeLayout';
import { textoDasBoasVindas, useAlunoAprovado } from './FolhaAprovarAluno';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: () => false, marca: { nome: 'Consultoria Exemplo' }, contratosHabilitados: false }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, disabled: desabilitado, motivo: desabilitado ? motivo : undefined,
      onPress: desabilitado ? undefined : aoTocar }),
}));
jest.mock('../layouts/useLayoutsAtivos', () => ({ useLayoutsAtivos: () => ({ layouts: [], padrao: mockPadrao, carregando: mockCarregando }) }));
jest.mock('uniwind', () => ({ withUniwind: (c: unknown) => c, Uniwind: {} }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());

// Só a mensagem (função pura usada pela folha), não a folha montada. Dados fictícios.
const LAYOUT = layoutPadraoDaFabrica('BOAS_VINDAS_ACESSO');
const DADOS = { nome: 'Bruna Fictícia Souza', email: 'bruna@exemplo.com', consultoria: 'Consultoria Exemplo' };
const ANAMNESE = 'https://overtraining.app/anamnese#codigo=abcDEF123_-xyz';

// Instrução de entrada com o código de 6 dígitos: sem ela o aluno novo não sabe entrar (mesmo sentido da mensagem fixa antiga).
const BOAS_VINDAS_RENDERIZADA = `Oi, Bruna! Seu acesso ao app da Consultoria Exemplo está liberado. Para entrar: abra ${LINK_DE_ENTRADA_DO_ALUNO}, digite o e-mail bruna@exemplo.com e toque em receber o código. Enviamos um código de 6 dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.`;

describe('textoDasBoasVindas', () => {
  it('acesso liberado e layout padrão de fábrica: nenhuma tag sobra, com o link do app, o e-mail e o link da anamnese no fim', () => {
    const texto = textoDasBoasVindas({ acessoLiberado: true, emailDeAcesso: 'bruna@exemplo.com', anamneseLink: ANAMNESE }, LAYOUT, DADOS);
    expect(tagsDesconhecidas(texto, [])).toEqual([]);
    expect(texto).toBe(BOAS_VINDAS_RENDERIZADA
      + `\n\nAntes de começar, responda a anamnese por este link (ele vale uma vez): ${ANAMNESE}`);
  });

  it('o layout de fábrica ensina a entrar: link do app, e-mail, receber o código de 6 dígitos e sem senha', () => {
    const texto = textoDasBoasVindas({ acessoLiberado: true, emailDeAcesso: 'bruna@exemplo.com', anamneseLink: null }, LAYOUT, DADOS);
    expect(texto).toContain(`abra ${LINK_DE_ENTRADA_DO_ALUNO}`);
    expect(texto).toContain('digite o e-mail bruna@exemplo.com e toque em receber o código');
    expect(texto).toContain('código de 6 dígitos');
    expect(texto).toContain('Não precisa criar senha');
  });

  it('acesso liberado sem anamnese: só o layout', () => {
    const texto = textoDasBoasVindas({ acessoLiberado: true, emailDeAcesso: 'bruna@exemplo.com', anamneseLink: null }, LAYOUT, DADOS);
    expect(texto).not.toContain('anamnese');
    expect(tagsDesconhecidas(texto, [])).toEqual([]);
  });

  it('layout com a tag da anamnese: o link vai no lugar dela, uma vez só', () => {
    const comTag = { ...LAYOUT, conteudo: `${LAYOUT.conteudo} Anamnese: #LINK.ANAMNESE#` };
    const texto = textoDasBoasVindas({ acessoLiberado: true, emailDeAcesso: 'bruna@exemplo.com', anamneseLink: ANAMNESE }, comTag, DADOS);
    expect(texto.split(ANAMNESE)).toHaveLength(2);
    expect(texto.endsWith(`Anamnese: ${ANAMNESE}`)).toBe(true);
  });

  it.each([[ANAMNESE], [null]])('sem acesso liberado (anamnese %s): nunca diz "liberado", usa a mensagem fixa e mantém o link', (anamneseLink) => {
    const texto = textoDasBoasVindas({ acessoLiberado: false, emailDeAcesso: null, anamneseLink }, LAYOUT, { ...DADOS, email: null });
    expect(texto).not.toMatch(/liberado/);
    expect(texto).toContain('Em seguida enviamos o seu acesso ao app.');
    expect(tagsDesconhecidas(texto, [])).toEqual([]);
    if (anamneseLink) expect(texto).toContain(anamneseLink);
  });
});

let mockPadrao: LayoutDeEnvio | null = null;
let mockCarregando = false;
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

describe('useAlunoAprovado: boas-vindas no WhatsApp', () => {
  const RESULTADO = {
    inscricaoId: 'insc-1', alunoId: 'aluno-1', whatsapp: '(11) 91234-5678', emailDeAcesso: 'bruna@exemplo.com', acessoLiberado: true, emailEmUso: false,
    contratacaoId: null, anamneseId: null, anamneseLink: null, conviteContingencia: null,
  } as unknown as AprovacaoResponse;
  const INSCRICAO = { id: 'insc-1', nome: DADOS.nome, email: DADOS.email, whatsapp: '(11) 91234-5678', instagram: null } as unknown as InscricaoDetalhe;
  function Painel() {
    const p = useAlunoAprovado({ dados: INSCRICAO, resultado: RESULTADO, aoAbrirFicha: () => undefined });
    return <>{p?.rodape}{p?.conteudo}</>;
  }
  afterEach(() => { mockPadrao = null; mockCarregando = false; });

  it('enquanto o layout carrega, WhatsApp e Copiar ficam desabilitados com o motivo; depois de carregar, usa o layout', () => {
    const abrir = jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
    try {
      mockCarregando = true;
      let r!: ReactTestRenderer;
      Renderer.act(() => { r = Renderer.create(<Painel />); });
      const botao = (rotulo: string) => r.root.findByProps({ accessibilityLabel: rotulo });
      for (const rotulo of ['Enviar boas-vindas no WhatsApp', 'Copiar mensagem']) {
        expect(botao(rotulo).props.disabled).toBe(true);
        expect(botao(rotulo).props.motivo).toBe('Carregando a mensagem…');
      }
      // Nem a mensagem fixa aparece enquanto carrega.
      expect(r.root.findAll((no) => no.props.children === 'Carregando a mensagem…')).not.toHaveLength(0);
      expect(r.root.findAll((no) => typeof no.props.children === 'string' && no.props.children.includes('foi aprovado'))).toHaveLength(0);
      mockCarregando = false;
      mockPadrao = LAYOUT;
      Renderer.act(() => r.update(<Painel />));
      Renderer.act(() => botao('Enviar boas-vindas no WhatsApp').props.onPress());
      const texto = decodeURIComponent(String(abrir.mock.calls[0][0]).split('?text=')[1]);
      expect(texto).toBe(BOAS_VINDAS_RENDERIZADA);
    } finally {
      abrir.mockRestore();
    }
  });
});
