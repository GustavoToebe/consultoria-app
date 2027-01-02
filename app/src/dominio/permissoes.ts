import type { TipoPlano } from '../api/tipos';
import { rotaInteiraDoCaminho } from './rotasDasConfiguracoes';

/** Permissão de cada ação por tipo de plano. Mobilidade usa as do treino (decisão do produto). Mapa exaustivo: tipo novo não compila sem entrada. */
export const PERMISSOES_DO_PLANO: Record<TipoPlano, { ler: string; alterar: string; publicar: string }> = {
  treino: { ler: 'TREINO_LER', alterar: 'TREINO_ALTERAR', publicar: 'TREINO_PUBLICAR' },
  dieta: { ler: 'DIETA_LER', alterar: 'DIETA_ALTERAR', publicar: 'DIETA_PUBLICAR' },
  mobilidade: { ler: 'TREINO_LER', alterar: 'TREINO_ALTERAR', publicar: 'TREINO_PUBLICAR' },
};

/**
 * Cada item com editor tem dois endereços (Frente 4, D5 de `docs/planos/modo-somente-leitura.md`): `/:id` é a visualização,
 * que abre com o `*_LER`, e `/:id/editar` é o editor, que pede o `*_ALTERAR` (modelo: `MODELO_ALTERAR`, em qualquer tipo).
 */
const BASE_DO_PLANO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
export const rotaDaVisualizacao = (tipo: TipoPlano, id: string) => `${BASE_DO_PLANO[tipo]}/${id}` as const;
export const rotaDoEditor = (tipo: TipoPlano, id: string) => `${rotaDaVisualizacao(tipo, id)}/editar` as const;
export const rotaDoModelo = (id: string) => `/treinador/planejamento/modelo/${id}` as const;
export const rotaDoEditorDoModelo = (id: string) => `${rotaDoModelo(id)}/editar` as const;

/** Para onde vai cada toque na linha da lista (D6): o nome abre a visualização; "Editar" (`null` = não aparece) só com o alterar. */
export function alvosDoItem(ver: string, editar: string, podeEditar: boolean): { ver: string; editar: string | null } {
  return { ver, editar: podeEditar ? editar : null };
}

/**
 * Atalho que leva a quem edita direto ao editor ("Abrir no editor" da atualização, "corrigir" do Publicar tudo): quem só
 * vê vai à visualização, com o rótulo curto (3.1 do plano).
 */
export function abrirPlano(tipo: TipoPlano, id: string, pode: (codigo: string) => boolean): { rotulo: string; href: string } {
  return pode(PERMISSOES_DO_PLANO[tipo].alterar) ? { rotulo: 'Abrir no editor', href: rotaDoEditor(tipo, id) } : { rotulo: 'Abrir', href: rotaDaVisualizacao(tipo, id) };
}

const EDITORES: readonly [RegExp, string][] = [
  [/^(\/treinador\/treinos\/[^/]+)\/editar\/?$/, PERMISSOES_DO_PLANO.treino.alterar],
  [/^(\/treinador\/dietas\/[^/]+)\/editar\/?$/, PERMISSOES_DO_PLANO.dieta.alterar],
  [/^(\/treinador\/mobilidades\/[^/]+)\/editar\/?$/, PERMISSOES_DO_PLANO.mobilidade.alterar],
  [/^(\/treinador\/planejamento\/modelo\/[^/]+)\/editar\/?$/, 'MODELO_ALTERAR'],
];
const editorDoCaminho = (caminho: string) => {
  for (const [regra, alterar] of EDITORES) { const m = regra.exec(caminho); if (m) return { visualizacao: m[1], alterar }; }
  return null;
};
/** A visualização de um caminho de editor (`…/:id/editar` → `…/:id`); `null` quando o caminho não é de editor. */
export const visualizacaoDoEditor = (caminho: string): string | null => editorDoCaminho(caminho)?.visualizacao ?? null;

/** Preferências de apresentação; a API autoriza cada operação pelo banco. */
export function pode(permissoes:readonly string[]|undefined,codigo:string):boolean {
  return permissoes?.includes(codigo)??false;
}
/** Permissões das Mensagens (conversas do WhatsApp): só existem com a chave da plataforma ligada. */
export const PERMISSOES_DAS_CONVERSAS: readonly string[] = ['WHATSAPP_CONVERSAS_VER', 'WHATSAPP_CONVERSAS_RESPONDER'];
/**
 * O `pode` da sessão. Com a chave das conversas desligada, ou na sessão de suporte da Central (a API recusa), ninguém tem as
 * permissões delas: menu, busca, guarda, atalhos e contador somem pela mesma regra, sem cada tela conferir a chave.
 */
export function podeNaSessao(perfil:{permissoes?:readonly string[];whatsappConversasHabilitado?:boolean;suporte?:unknown}|null|undefined,codigo:string):boolean {
  if(PERMISSOES_DAS_CONVERSAS.includes(codigo)&&(perfil?.whatsappConversasHabilitado!==true||perfil.suporte)) return false;
  return pode(perfil?.permissoes,codigo);
}
/** O catálogo do editor de perfis sem as permissões das conversas com a chave desligada. As já marcadas continuam no que é salvo. */
export const catalogoDaInstalacao=<T extends {codigo:string}>(catalogo:readonly T[],conversasHabilitadas:boolean):T[]=>
  catalogo.filter(p=>conversasHabilitadas||!PERMISSOES_DAS_CONVERSAS.includes(p.codigo));
/**
 * Tela de um módulo desligado nesta instalação (hoje só o Financeiro, pela chave `TREINOS_PAGAMENTOS_HABILITADO` do
 * servidor): o aviso diz isso em vez de culpar a permissão, e não manda ninguém pedir, porque o administrador da
 * consultoria também não liga o módulo (C4 da auditoria de 03/11). `null` = a tela não depende de módulo desligado.
 */
export function moduloDesligadoDaTela(caminho:string,pagamentosHabilitados:boolean=false,vitrineHabilitada:boolean=false,conversasHabilitadas:boolean=false):{titulo:string;texto:string}|null {
  if(caminho==='/treinador/financeiro'&&!pagamentosHabilitados) return {titulo:'Recurso desativado',texto:'Os pagamentos não estão ativos nesta instalação do app.'};
  if(caminho.startsWith('/treinador/vitrine')&&!vitrineHabilitada) return {titulo:'Recurso desativado',texto:'A vitrine não está ativa nesta instalação do app.'};
  if(caminho==='/treinador/mensagens'&&!conversasHabilitadas) return {titulo:'Recurso desativado',texto:'As mensagens não estão ativas nesta instalação do app.'};
  return null;
}

/**
 * Telas da consultoria inteira que a API fecha (403) para o perfil "Só os próprios alunos", porque contam ou nomeiam alunos
 * de todos (D7 de `docs/planos/permissoes-da-equipe-01-12.md`, `TravaDosAlunosProprios.NEGADAS`): com a trava, somem do menu,
 * da busca e de Configurações, e a rota mostra o aviso de sem acesso (decisão do Gustavo, 01/12). Subrotas entram juntas.
 */
const TELAS_FORA_DA_TRAVA=['/treinador/numeros','/treinador/auditoria','/treinador/importacao'];
export const telaForaDaTrava=(caminho:string)=>TELAS_FORA_DA_TRAVA.some((t)=>caminho===t||caminho.startsWith(`${t}/`));

/**
 * Espelho de `TravaDosAlunosProprios.NEGADAS` (API) e do que os controllers de Movimentações (lançamentos, contas, transferências
 * e categorias) fecham com `ESCOPO_SO_ALUNOS_PROPRIOS`: rotas que respondem 403 ao perfil com a trava, subrotas juntas. Com a
 * trava, o app esconde o que as chama (cartão de Conferências, "Exportar CSV", "Exportar selecionadas") em vez de pedir e falhar.
 */
const API_FORA_DA_TRAVA=['/numeros','/financeiro/numeros','/financeiro/alunos-em-atraso','/financeiro/conferencias','/financeiro/exportacao','/financeiro/lancamentos','/financeiro/contas','/financeiro/transferencias','/financeiro/categorias','/financeiro/extrato','/financeiro/a-pagar','/financeiro/resultado','/financeiro/repasse','/inscricoes/indicadores','/importacoes','/auditoria','/satisfacao/pedir'];
export const podeChamarApi=(caminho:string,soAlunosProprios:boolean)=>!soAlunosProprios||!API_FORA_DA_TRAVA.some((r)=>caminho===r||caminho.startsWith(`${r}/`));

/**
 * `pagamentosHabilitados`: módulo de pagamentos ligado para a consultoria (vem de `GET /eu`). Ausente = desligado: o
 * Financeiro some do menu mesmo para quem tem a permissão. `vitrineHabilitada`, idem para a Vitrine (`GET /eu`).
 * `soAlunosProprios`: perfil com a trava "Só os próprios alunos" (`GET /eu`, `perfil.soAlunosProprios`); fecha `telaForaDaTrava`.
 */
export function podeAcessarTela(caminho:string,tem:(codigo:string)=>boolean,pagamentosHabilitados:boolean=false,administrador:boolean=false,vitrineHabilitada:boolean=false,soAlunosProprios:boolean=false):boolean {
  // Item aberto dentro de Configurações (`/treinador/configuracoes/<id>`): a mesma regra da rota inteira dele; id desconhecido falha fechado.
  if(caminho.startsWith('/treinador/configuracoes/')){const inteira=rotaInteiraDoCaminho(caminho);return inteira!==null&&podeAcessarTela(inteira,tem,pagamentosHabilitados,administrador,vitrineHabilitada,soAlunosProprios);}
  if(soAlunosProprios&&telaForaDaTrava(caminho)) return false;
  // Editor do item (`…/:id/editar`): a regra da visualização mais o *_ALTERAR. Antes dos prefixos, que só pedem o *_LER.
  const editor=editorDoCaminho(caminho);
  if(editor) return tem(editor.alterar)&&podeAcessarTela(editor.visualizacao,tem,pagamentosHabilitados,administrador,vitrineHabilitada,soAlunosProprios);
  if(['/treinador/perfil','/treinador/meus-dados','/treinador/seguranca','/treinador/ajustes','/treinador/ajuda','/treinador/novidades','/treinador/termos','/treinador/configuracoes','/treinador/tarefas','/treinador/foco'].includes(caminho)) return true;
  if(caminho==='/treinador/comunidade') return tem('TREINO_LER');
  if(caminho==='/treinador/minha-conta') return tem('CONTA_LER');
  if(caminho==='/treinador') return tem('PAINEL_VER');
  // A Agenda junta as atualizações dos próximos dias (mesma permissão das Atualizações) e os compromissos presenciais
  // (AGENDA_LER): abre com qualquer uma das duas, e cada parte aparece só para quem pode vê-la.
  if(caminho==='/treinador/agenda') return (tem('ATUALIZACAO_LER')&&tem('ALUNO_SENSIVEL_LER'))||tem('AGENDA_LER');
  if(caminho.startsWith('/treinador/atualizacoes')) return tem('ATUALIZACAO_LER')&&tem('ALUNO_SENSIVEL_LER');
  // Números é o relatório da consultoria (só contagens): a permissão de quem vê o painel.
  if(caminho==='/treinador/numeros') return tem('PAINEL_VER');
  // Financeiro: planos comerciais, cobranças e painel de recebimentos. Precisa da permissão E do módulo ligado.
  if(caminho==='/treinador/financeiro') return pagamentosHabilitados&&tem('FINANCEIRO_LER');
  // Vitrine: itens que o treinador mostra aos alunos. Precisa da permissão E da chave ligada.
  if(caminho.startsWith('/treinador/vitrine')) return vitrineHabilitada&&tem('VITRINE_LER');
  // Posts (E7): uma permissão só, ver é editar; a escrita com IA pede ainda AGENTE_USAR (a tela e a API conferem).
  if(caminho==='/treinador/posts'||caminho.startsWith('/treinador/posts/')) return tem('POST_ALTERAR');
  if(caminho==='/treinador/alunos/novo') return tem('ALUNO_ALTERAR');
  // A lista e o link direto de uma inscrição (`/treinador/interessados/:id`, 14/12).
  if(caminho==='/treinador/interessados'||caminho.startsWith('/treinador/interessados/')) return tem('INSCRICAO_LER');
  // Mensagens (WhatsApp): uma rota só, a conversa aberta nunca vai no endereço. A chave entra no `podeNaSessao`.
  if(caminho==='/treinador/mensagens') return tem('WHATSAPP_CONVERSAS_VER');
  // Satisfação (NPS): a tela abre com SATISFACAO_LER; ligar, áreas e pedir avaliação pedem SATISFACAO_ALTERAR (a tela e a API conferem).
  if(caminho==='/treinador/satisfacao') return tem('SATISFACAO_LER');
  // Automações: a caixa da equipe (avisos e respostas) pede o mesmo que a API; as regras, a tela confere.
  if(caminho==='/treinador/automacoes') return tem('ALUNO_LER')&&tem('ALUNO_SENSIVEL_LER')&&tem('REGISTRO_LER');
  // Relatório da ficha (23/12): feito com os registros do aluno; a API pede `REGISTRO_LER`.
  if(/^\/treinador\/alunos\/[^/]+\/relatorio$/.test(caminho)) return tem('ALUNO_LER')&&tem('REGISTRO_LER');
  if(caminho.startsWith('/treinador/alunos')) return tem('ALUNO_LER');
  // Treinos concluídos do Início (Frente 5): a guarda do bloco Treinos e da API (`REGISTRO_LER` + `ALUNO_LER`); antes do prefixo dos planos.
  if(caminho==='/treinador/treinos-concluidos') return tem('REGISTRO_LER')&&tem('ALUNO_LER');
  // Sem registro (14/12): a guarda do cartão do Início e da API (`PAINEL_VER` + `REGISTRO_LER` + `ALUNO_LER`).
  if(caminho==='/treinador/sem-registro') return tem('PAINEL_VER')&&tem('REGISTRO_LER')&&tem('ALUNO_LER');
  // Visualização dos planos do aluno: abre com ler (R1130-C26); o `…/editar` já foi tratado acima.
  if(caminho.startsWith('/treinador/treinos')) return tem('TREINO_LER');
  if(caminho.startsWith('/treinador/dietas')) return tem('DIETA_LER');
  if(caminho.startsWith('/treinador/mobilidades')) return tem('TREINO_LER');
  if(caminho==='/treinador/biblioteca') return tem('BIBLIOTECA_LER');
  // Exercícios sem ligação (item 52): a API pede `TREINO_PUBLICAR`, e a escolha sai da biblioteca.
  if(caminho==='/treinador/biblioteca/sem-ligacao') return tem('TREINO_PUBLICAR')&&tem('BIBLIOTECA_LER');
  // Visualização do modelo: abre com ler (R1130-C26), em qualquer tipo; o `…/editar` já foi tratado acima.
  if(caminho.startsWith('/treinador/planejamento/modelo')) return tem('MODELO_LER');
  if(caminho.startsWith('/treinador/planejamento/questionario')) return tem('QUESTIONARIO_LER');
  // O Planejamento abre para quem lê modelos ou questionários; a tela esconde a aba que a pessoa não pode ver.
  // Qualquer outra subrota segue falhando fechado, com a permissão de modelos.
  if(caminho==='/treinador/planejamento'||caminho==='/treinador/receitas') return tem('MODELO_LER')||tem('QUESTIONARIO_LER');
  if(caminho.startsWith('/treinador/planejamento')) return tem('MODELO_LER');
  // A tela da marca fica no menu da conta e só o perfil Administrador (acesso total) abre.
  if(caminho==='/treinador/marca') return administrador;
  // Domínio de e-mail próprio: a mesma regra de quem grava a marca (administrador com MARCA_ALTERAR).
  if(caminho==='/treinador/marca/dominio-de-email') return administrador&&tem('MARCA_ALTERAR');
  // Documentos (PDF): a mesma regra de quem grava a marca (administrador com MARCA_ALTERAR); o plano sem PDF a tela confere.
  if(caminho==='/treinador/documentos') return administrador&&tem('MARCA_ALTERAR');
  // O editor dos PDFs (fora da busca: só se chega pela galeria) segue a mesma regra; caminho exato, outra subrota falha fechado.
  if(caminho==='/treinador/documentos/personalizar') return administrador&&tem('MARCA_ALTERAR');
  if(caminho==='/treinador/whatsapp') return tem('WHATSAPP_ALTERAR');
  // Google Agenda do próprio membro: quem vê a Agenda; a chave da plataforma esconde o cartão e a tela.
  if(caminho==='/treinador/google-agenda') return tem('AGENDA_LER');
  // Reserva online do próprio membro: quem vê a Agenda.
  if(caminho==='/treinador/reserva-online') return tem('AGENDA_LER');
  // Contratos (modelos): a chave da plataforma esconde o item no hub; a guarda da rota é a permissão de ler.
  if(caminho==='/treinador/contratos') return tem('CONTRATO_LER');
  if(caminho==='/treinador/layouts') return tem('LAYOUT_LER');
  // Regras de atenção: ler pede as atualizações e os dados sensíveis (a API também); editar (REGRA_ATENCAO_ALTERAR) a tela confere. A chave esconde o item no hub.
  if(caminho==='/treinador/regras-de-atencao') return tem('ATUALIZACAO_LER')&&tem('ALUNO_SENSIVEL_LER');
  // Assistente de IA (tela só de Configurações): usar o assistente; mudar a identidade ou as preferências a tela confere.
  if(caminho==='/treinador/assistente-de-ia') return tem('AGENTE_USAR');
  if(caminho==='/treinador/equipe') return tem('EQUIPE_LER');
  // Página do perfil de acesso (11/12): editar e criar (`/perfis/novo`), a mesma permissão dos botões Editar e Novo perfil.
  if(caminho.startsWith('/treinador/equipe/perfis/')) return tem('PERFIL_ALTERAR');
  if(caminho==='/treinador/auditoria') return tem('AUDITORIA_LER');
  // A planilha completa cria alunos (e o resto por parte, conferido na API): a rota pede ALUNO_ALTERAR.
  if(caminho==='/treinador/importacao/planilha-completa') return tem('ALUNO_ALTERAR');
  // A importação assistida cria alunos e planos: a API exige ALUNO_ALTERAR em toda rota dela.
  if(caminho==='/treinador/importacao/assistida') return tem('ALUNO_ALTERAR');
  if(caminho==='/treinador/importacao/dicionario') return tem('ALUNO_ALTERAR');
  if(caminho==='/treinador/importacao'||caminho==='/treinador/importacao/nova') return tem('ALUNO_ALTERAR')||tem('ALUNO_SENSIVEL_ALTERAR')||tem('BIBLIOTECA_ALTERAR')||tem('ERGOGENICO_ALTERAR');
  return false;
}
