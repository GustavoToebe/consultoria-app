/**
 * Itens de Configurações que abrem dentro da própria tela, na coluna da direita (`/treinador/configuracoes/<id>`, a partir
 * de 1024 px de janela), e a rota inteira de cada um, que continua valendo sozinha (celular, menu principal, links antigos,
 * specs). Desde 28/11 são TODOS os cartões do catálogo (pedido do Gustavo: o que abre pelas Configurações abre sempre ao
 * lado); os das telas do menu principal (Equipe, Planejamento, Financeiro...) mostram ali só a parte do item. O id é o do
 * cartão em `dominio/configuracoes` e é o slug do endereço: não muda. Sem import de propósito: `permissoes`, `telas` e
 * `ajudaDaTela` traduzem o caminho embutido para a rota inteira por aqui, e `configuracoes` importa os dois.
 */
export const BASE_DAS_CONFIGURACOES = '/treinador/configuracoes';

export const ROTA_INTEIRA_DO_ITEM = {
  'meus-dados': '/treinador/meus-dados',
  seguranca: '/treinador/seguranca',
  ajustes: '/treinador/ajustes',
  'minha-conta': '/treinador/minha-conta',
  // Google Agenda (23/12): a rota inteira é também o retorno da autorização do Google (`?code=&state=`).
  'google-agenda': '/treinador/google-agenda',
  'reserva-online': '/treinador/reserva-online',
  marca: '/treinador/marca',
  // Contato e Padrões do acompanhamento (27/11) são telas só de Configurações, sem rota inteira: o caminho aqui é a da Marca,
  // de quem herdam a guarda (gravam o mesmo `PUT /consultoria/marca`) e o "Saiba mais"; no celular abrem no próprio endereço.
  contato: '/treinador/marca',
  'padroes-do-acompanhamento': '/treinador/marca',
  // Editor de treino (02/12): o padrão do modo do editor, gravado no mesmo `PUT /consultoria/marca`; a mesma herança.
  'editor-de-treino': '/treinador/marca',
  // Aviso para quem sumiu (05/12): tela só de Configurações, sem rota inteira (o celular abre no próprio endereço). Herda a guarda
  // da Marca (administrador + MARCA_ALTERAR, como a API; decisão do Gustavo: o texto vai a todos os alunos, não é do Financeiro).
  reengajamento: '/treinador/marca',
  // Gamificação (22/12): tela só de Configurações; herda a guarda da Comunidade (o cartão ainda pede COMUNIDADE_MODERAR).
  gamificacao: '/treinador/comunidade',
  // Assistente de IA (21/12): tela só de Configurações, sem rota inteira; este caminho só dá a guarda (`podeAcessarTela`).
  'assistente-de-ia': '/treinador/assistente-de-ia',
  'whatsapp-oficial': '/treinador/whatsapp',
  'dominio-de-email': '/treinador/marca/dominio-de-email',
  'documentos-pdf': '/treinador/documentos',
  'tags-dos-alunos': '/treinador/alunos/tags',
  // Regras de atenção (28/11): abre à direita; no celular e em links antigos, a rota inteira (que no PC devolve para cá).
  'regras-de-atencao': '/treinador/regras-de-atencao',
  contratos: '/treinador/contratos',
  layouts: '/treinador/layouts',
  termos: '/treinador/termos',
  // Telas do menu principal (28/11): a rota inteira dá a guarda, o "Saiba mais" e o destino no celular (o `href` do cartão,
  // com o `?aba=` ou `?tipo=` dele); à direita abre só a parte do item (uma aba da Equipe, do Financeiro ou do Planejamento).
  'equipe-membros': '/treinador/equipe',
  'equipe-perfis': '/treinador/equipe',
  auditoria: '/treinador/auditoria',
  questionarios: '/treinador/planejamento',
  anamneses: '/treinador/planejamento',
  'perguntas-inscricao': '/treinador/planejamento',
  interessados: '/treinador/interessados',
  metodologias: '/treinador/planejamento',
  'financeiro-planos': '/treinador/financeiro',
  'financeiro-lembretes': '/treinador/financeiro',
  'financeiro-recebimento': '/treinador/financeiro',
  'financeiro-homologacao': '/treinador/financeiro',
  importacao: '/treinador/importacao',
  'planilha-completa': '/treinador/importacao/planilha-completa',
  'dicionario-da-importacao': '/treinador/importacao/dicionario',
  ajuda: '/treinador/ajuda',
} as const satisfies Readonly<Record<string, string>>;

export type ItemEmbutido = keyof typeof ROTA_INTEIRA_DO_ITEM;

export function ehItemEmbutido(id: string): id is ItemEmbutido {
  return Object.prototype.hasOwnProperty.call(ROTA_INTEIRA_DO_ITEM, id);
}

/** Endereço do item dentro de Configurações. */
export const caminhoDoItem = (id: ItemEmbutido) => `${BASE_DAS_CONFIGURACOES}/${id}`;

/** O id depois de `/treinador/configuracoes/` (um segmento só), embutido ou não; fora disso, `null`. */
export function itemDoCaminho(caminho: string): string | null {
  if (!caminho.startsWith(`${BASE_DAS_CONFIGURACOES}/`)) return null;
  const id = caminho.slice(BASE_DAS_CONFIGURACOES.length + 1).split('?')[0];
  return id && !id.includes('/') ? id : null;
}

/** `/treinador/configuracoes/marca` → `/treinador/marca`; caminho que não é de item embutido → `null`. */
export function rotaInteiraDoCaminho(caminho: string): string | null {
  const id = itemDoCaminho(caminho);
  return id && ehItemEmbutido(id) ? ROTA_INTEIRA_DO_ITEM[id] : null;
}
