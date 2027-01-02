import type { RespostasApi } from '../api-falsa';
import { ACESSO_TOTAL } from './base';
import { DADOS_DOS_ITENS } from './dados-c';
import { ROTAS_A } from './rotas-a';
import { AUDITORIA_PAINEL, ROTAS_B } from './rotas-b';
import type { RotaDoPainel } from './tipos';

/**
 * Grupo C: Configurações (o hub e cada item que abre ao lado da lista, `/treinador/configuracoes/<id>`), a rota inteira da Marca e
 * as rotas que só redirecionam. Os itens vêm de `dominio/configuracoes` (id e título); o título tem de aparecer como `h1`.
 */
const ITENS: readonly (readonly [id: string, titulo: string])[] = [
  ['meus-dados', 'Meus dados'], ['seguranca', 'Segurança'], ['ajustes', 'Aparência e preferências'], ['minha-conta', 'Assinatura e faturas'],
  ['google-agenda', 'Google Agenda'], ['marca', 'Marca'], ['contato', 'Contato'], ['whatsapp-oficial', 'WhatsApp oficial'], ['editor-de-treino', 'Editor de treino'],
  ['documentos-pdf', 'Documentos (PDF)'], ['regras-de-atencao', 'Regras de atenção'], ['equipe-membros', 'Membros e convites'],
  ['equipe-perfis', 'Perfis e permissões'], ['auditoria', 'Auditoria'], ['reengajamento', 'Aviso para quem sumiu'], ['gamificacao', 'Gamificação'],
  ['padroes-do-acompanhamento', 'Padrões do acompanhamento'], ['questionarios', 'Questionários de atualização'], ['anamneses', 'Anamneses'],
  ['perguntas-inscricao', 'Perguntas da inscrição'], ['interessados', 'Link de inscrição e respostas prontas'], ['metodologias', 'Metodologias'],
  ['tags-dos-alunos', 'Tags dos alunos'], ['layouts', 'Layouts'], ['contratos', 'Contratos'], ['financeiro-planos', 'Planos comerciais'],
  ['financeiro-lembretes', 'Lembretes de cobrança'], ['financeiro-recebimento', 'Recebimento online'],
  ['financeiro-homologacao', 'Homologação e Conta de Repasse'], ['importacao', 'Importação'], ['planilha-completa', 'Importar planilha completa'],
  ['dicionario-da-importacao', 'Dicionário da importação'], ['ajuda', 'Ajuda'], ['termos', 'Termos e privacidade'],
];

const h1 = (titulo: string) => (page: import('@playwright/test').Page) => page.getByRole('heading', { name: titulo, level: 1 });

/** O item que mostra a tela de outro grupo reaproveita os dados fictícios da entrada dela (nome da entrada em A ou B). */
const REAPROVEITA: Record<string, string> = {
  'meus-dados': 'Meus dados', seguranca: 'Segurança', ajustes: 'Aparência e preferências', 'minha-conta': 'Assinatura e faturas',
  'google-agenda': 'Google Agenda', 'whatsapp-oficial': 'WhatsApp', 'documentos-pdf': 'Documentos', 'equipe-membros': 'Equipe · Membros', 'equipe-perfis': 'Equipe · Perfis',
  auditoria: 'Auditoria', questionarios: 'Planejamento · Atualização', anamneses: 'Planejamento · Anamnese',
  'perguntas-inscricao': 'Planejamento · Inscrição', interessados: 'Interessados · Lista', metodologias: 'Planejamento · Treino',
  'tags-dos-alunos': 'Tags dos alunos', layouts: 'Layouts', contratos: 'Contratos', 'financeiro-planos': 'Financeiro · Planos',
  'financeiro-lembretes': 'Financeiro · Lembretes', 'financeiro-recebimento': 'Financeiro · Recebimento',
  'financeiro-homologacao': 'Financeiro · Recebimento', importacao: 'Importação', 'planilha-completa': 'Importação · Planilha completa',
  'dicionario-da-importacao': 'Importação · Dicionário', ajuda: 'Ajuda', termos: 'Termos',
};
const OUTRAS = [...ROTAS_A, ...ROTAS_B];

/** Exceções só da sobra por item de Configurações (texto corrido de leitura, regra 3 do pedido de 07/12). */
/** Faixa interna por decisão, por item (o mesmo motivo da rota própria). */
const FAIXA_ACEITA: Record<string, string> = { auditoria: AUDITORIA_PAINEL };
const SO_A_SOBRA: Record<string, string> = { termos: 'texto corrido de leitura: um documento por vez (abas) numa coluna de até 720 px, com índice e notas ao lado, num bloco de no máximo 1400 px encostado no menu de Configurações (11/12); a sobra fica só à direita' };

/**
 * Itens de Configurações que só redirecionam (exceção de redirecionamento do pedido de 07/12): o hub abre o primeiro item quando
 * há duas colunas, e estes itens levam à tela própria, que tem a entrada dela no guarda.
 */
const REDIRECIONA: Record<string, string> = {
  interessados: 'só redireciona para /treinador/interessados, medido em "Interessados · Lista"',
  // Um lugar só (10/12): os endereços antigos destes itens só levam ao lugar novo, que tem a entrada dele no guarda.
  'planilha-completa': 'só redireciona para a aba Planilha completa da Importação, medida em "Importação · Aba Planilha completa"',
  'dicionario-da-importacao': 'só redireciona para a aba Dicionário da Importação, medida em "Importação · Dicionário"',
  questionarios: 'só redireciona para Planejamento › Formulários › Atualização, medido em "Planejamento · Atualização"',
  anamneses: 'só redireciona para Planejamento › Formulários › Anamnese, medido em "Planejamento · Anamnese"',
  'perguntas-inscricao': 'só redireciona para Planejamento › Formulários › Inscrição, medido em "Planejamento · Inscrição"',
  metodologias: 'só redireciona para Planejamento › Treino › Metodologias, medido em "Planejamento · Treino"',
  contratos: 'só redireciona para Gestão › Contratos (/treinador/contratos), medido em "Contratos"',
  ajuda: 'só redireciona para a Ajuda do rodapé do menu (/treinador/ajuda), medida em "Ajuda"',
};

const daConfiguracao = (id: string, titulo: string): RotaDoPainel => {
  const emprestada = OUTRAS.find((r) => r.nome === REAPROVEITA[id]);
  return {
    arquivo: 'treinador/configuracoes/[item]',
    nome: `Config · ${titulo}`,
    caminho: `/treinador/configuracoes/${id}`,
    api: { ...(emprestada?.api as RespostasApi | undefined), ...(DADOS_DOS_ITENS[id] as RespostasApi | undefined) },
    eu: id === 'gamificacao' ? { permissoes: [...ACESSO_TOTAL, 'COMUNIDADE_MODERAR'] } : emprestada?.eu,
    preparar: emprestada?.preparar,
    pronta: h1(titulo),
    ...(SO_A_SOBRA[id] ? { excecao: SO_A_SOBRA[id], soASobra: true } : {}),
    ...(FAIXA_ACEITA[id] ? { faixaAceita: FAIXA_ACEITA[id] } : {}),
    ...(REDIRECIONA[id] ? { excecao: REDIRECIONA[id], pronta: /./ } : {}),
  };
};

export const ROTAS_C: RotaDoPainel[] = [
  { arquivo: 'treinador/configuracoes/index', nome: 'Configurações (hub)', caminho: '/treinador/configuracoes', pronta: h1('Meus dados'), excecao: 'só redireciona para o primeiro item (Meus dados) quando a área tem duas colunas, medido em "Config · Meus dados"' },
  ...ITENS.map(([id, titulo]) => daConfiguracao(id, titulo)),
  { arquivo: 'treinador/marca', nome: 'Marca (rota inteira)', caminho: '/treinador/marca', api: DADOS_DOS_ITENS.marca as RespostasApi | undefined, pronta: h1('Marca') },
  { arquivo: 'treinador/receitas', nome: 'Receitas (redireciona)', caminho: '/treinador/receitas', pronta: /Planejamento/, excecao: 'só redireciona para o Planejamento, que tem as próprias entradas' },
  { arquivo: 'treinador/tarefas', nome: 'Tarefas (redireciona)', caminho: '/treinador/tarefas', pronta: /Início/, excecao: 'só existe no app de computador; na web redireciona para o Início, que tem a própria entrada' },
  { arquivo: 'treinador/foco', nome: 'Foco (redireciona)', caminho: '/treinador/foco', pronta: /Início/, excecao: 'só existe no app de computador; na web redireciona para o Início, que tem a própria entrada' },
  { arquivo: 'treinador/regras-de-atencao', nome: 'Regras de atenção (rota inteira)', caminho: '/treinador/regras-de-atencao', api: DADOS_DOS_ITENS['regras-de-atencao'] as RespostasApi | undefined, pronta: h1('Regras de atenção') },
];
