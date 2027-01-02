import { temFuncionalidade } from './funcionalidadesDoPlano';
import { posicaoNoMenu, type GrupoDoMenu, type RodapeDoMenu } from './gruposDoMenu';
import { podeAcessarTela } from './permissoes';
import { NOME_DO_PRODUTO } from './produto';
import { rotaInteiraDoCaminho } from './rotasDasConfiguracoes';

/**
 * Seção de uma tela na busca global: o grupo do menu lateral (D24 de `docs/planos/auditoria-ficha.md`, os mesmos do
 * D6) ou o atalho fora dos grupos (Configurações, Ajuda), tirado de `MENU_DO_TREINADOR`. `null` = o Início, no topo e sem título.
 */
export type SecaoDeTela = GrupoDoMenu | RodapeDoMenu | null;

export interface TelaDoCatalogo {
  id: string;
  rotulo: string;
  /** Calculada do caminho (`secaoDaTela`), nunca escrita no catálogo: o menu é a fonte. */
  secao: SecaoDeTela;
  /** Caminho do app, com query quando a ação abre a tela já filtrada ou com o formulário aberto. */
  href: string;
  /** Sinônimos sem acento, só para a busca. */
  palavras: string[];
  /** Permissão extra além da que a própria tela já pede em `podeAcessarTela`; `null` = nenhuma. */
  permissao: string | null;
  /** Atalho para uma ação (não é uma tela): aparece na busca e não pode ser favorito. */
  acao?: boolean;
  /** Funcionalidade do plano (`MOBILIDADE`, `PDF`, `EQUIPE`) de que o item depende; desligada, o item some. Ausente = sempre. */
  funcionalidade?: string;
  /** Onde o item mora dentro da seção ("Planejamento › Treino"), mostrado na legenda no lugar da seção sozinha e buscável. */
  lugar?: string;
}

/**
 * Catálogo das telas e ações do treinador. Só entra o que existe no app. Quem pode ver cada item segue
 * `podeAcessarTela` (a mesma regra do menu e da guarda) mais a `permissao` do item; a API autoriza de novo.
 */
const CATALOGO: readonly Omit<TelaDoCatalogo, 'secao'>[] = [
  // Telas na ordem do menu; a busca desempata por esta ordem.
  { id: 'inicio', rotulo: 'Início', href: '/treinador', palavras: ['painel', 'resumo', 'home'], permissao: null },
  { id: 'alunos', rotulo: 'Alunos', href: '/treinador/alunos', palavras: ['clientes', 'lista', 'ficha', 'cadastro'], permissao: null },
  { id: 'atualizacoes', rotulo: 'Atualizações', href: '/treinador/atualizacoes', palavras: ['check-in', 'checkin', 'revisar', 'feedback', 'atraso'], permissao: null },
  { id: 'mensagens', rotulo: 'Mensagens', href: '/treinador/mensagens', palavras: ['whatsapp', 'conversas', 'conversa', 'chat', 'responder', 'nao lidas', 'zap'], permissao: null },
  { id: 'sem-registro', rotulo: 'Sem registro', href: '/treinador/sem-registro', palavras: ['parou', 'sumiu', 'sumico', 'parados', 'sem treino', 'faltando', 'lembrete', 'whatsapp', 'voltaram'], permissao: null },
  { id: 'agenda', rotulo: 'Agenda', href: '/treinador/agenda', palavras: ['semana', 'calendario', 'proximas', 'vencem', 'dias', 'prazos', 'compromissos', 'consultas', 'retornos', 'horarios', 'presencial', 'mes', 'ano', 'eventos', 'agendas'], permissao: null },
  { id: 'comunidade', rotulo: 'Comunidade', href: '/treinador/comunidade', palavras: ['mural', 'auloes', 'aulas', 'videos', 'comunidade'], permissao: null },
  { id: 'satisfacao', rotulo: 'Satisfação', href: '/treinador/satisfacao', palavras: ['nps', 'pesquisa', 'avaliacao', 'nota', 'opiniao', 'feedback', 'promotores', 'detratores', 'satisfeito', 'reclamacao'], permissao: null },
  { id: 'automacoes', rotulo: 'Automações', href: '/treinador/automacoes', palavras: ['automatico', 'mensagem', 'aviso', 'boas-vindas', 'aniversario', 'sem treino', 'elogio', 'pergunta semanal', 'revisar', 'caixa'], permissao: null },
  { id: 'planejamento', rotulo: 'Planejamento', href: '/treinador/planejamento', palavras: ['modelos', 'treinos', 'dietas', 'mobilidade', 'pacotes', 'receitas', 'formularios'], permissao: null },
  { id: 'biblioteca', rotulo: 'Biblioteca', href: '/treinador/biblioteca', palavras: ['exercicios', 'alimentos', 'suplementos', 'videos', 'catalogo', 'conteudo'], permissao: null },
  { id: 'interessados', rotulo: 'Interessados', href: '/treinador/interessados', palavras: ['inscricoes', 'inscricao', 'link de inscricao', 'fila', 'candidatos', 'novos alunos', 'whatsapp', 'captacao'], permissao: null },
  { id: 'vitrine', rotulo: 'Vitrine', href: '/treinador/vitrine', palavras: ['loja', 'produtos', 'itens', 'planilhas', 'roupas', 'preco especial', 'promocao', 'black friday', 'cupom', 'venda'], permissao: null },
  { id: 'posts', rotulo: 'Posts', href: '/treinador/posts', palavras: ['carrossel', 'instagram', 'redes sociais', 'stories', 'feed', 'divulgacao', 'legenda', 'arte', 'imagem', 'marketing'], permissao: null },
  { id: 'financeiro', rotulo: 'Financeiro', href: '/treinador/financeiro', palavras: ['pagamentos', 'cobrancas', 'recebimentos', 'planos comerciais', 'mensalidade', 'inadimplencia', 'inadimplentes', 'lancamentos', 'movimentacoes', 'extrato', 'contas', 'saldo', 'despesas', 'lembretes', 'lembrete de cobranca', 'receita', 'caixa', 'baixa', 'pix'], permissao: null },
  { id: 'contratos', rotulo: 'Contratos', href: '/treinador/contratos', palavras: ['contrato', 'assinatura', 'assinar', 'aceite', 'modelo de contrato', 'prestacao de servico'], permissao: null },
  { id: 'numeros', rotulo: 'Números', href: '/treinador/numeros', palavras: ['relatorio', 'contagem', 'alunos ativos', 'meses', 'no prazo', 'atrasadas'], permissao: null },
  // A Ajuda antes de Configurações (o menu da conta mostra o contrário): perfil sem tela de trabalho cai na Ajuda (`primeiraTela`).
  { id: 'ajuda', rotulo: 'Ajuda', href: '/treinador/ajuda', palavras: ['guia', 'tutorial', 'suporte', 'duvidas', 'perguntas', 'conhecer o menu'], permissao: null },
  { id: 'configuracoes', rotulo: 'Configurações', href: '/treinador/configuracoes', palavras: ['ajustes', 'preferencias', 'opcoes', 'configurar'], permissao: null },
  { id: 'novidades', rotulo: 'Novidades', href: '/treinador/novidades', palavras: ['o que mudou', 'atualizacoes do app', 'lancamentos', 'melhorias', 'correcoes', 'versao nova', 'changelog'], permissao: null },
  // Moram em Configurações (10/12): a legenda diz o grupo de lá.
  { id: 'layouts', rotulo: 'Layouts', href: '/treinador/layouts', palavras: ['layout', 'modelos', 'mensagens', 'email', 'e-mail', 'whatsapp', 'impressao', 'tags', 'comunicacao'], permissao: null, lugar: 'Configurações › Consultoria' },
  { id: 'equipe', rotulo: 'Equipe', href: '/treinador/equipe', palavras: ['membros', 'usuarios', 'perfis', 'permissoes', 'convites'], permissao: null, lugar: 'Configurações › Equipe' },
  { id: 'auditoria', rotulo: 'Auditoria', href: '/treinador/auditoria', palavras: ['historico', 'registro de acoes', 'log', 'eventos'], permissao: null, lugar: 'Configurações › Equipe' },
  { id: 'importacao', rotulo: 'Importação', href: '/treinador/importacao', palavras: ['planilha', 'xlsx', 'csv', 'importar alunos', 'importar pesos', 'importar alimentos', 'importar exercicios', 'dicionario'], permissao: null, lugar: 'Configurações › Dados' },
  // "sair" não abre tela (é o último item do menu da conta); "senha" acha as duas telas que tratam dela.
  { id: 'meus-dados', rotulo: 'Meus dados', href: '/treinador/meus-dados', palavras: ['nome', 'email', 'telefone', 'senha', 'trocar senha', 'perfil', 'acesso'], permissao: null },
  { id: 'seguranca', rotulo: 'Segurança', href: '/treinador/seguranca', palavras: ['senha', 'verificacao em duas etapas', 'duas etapas', '2fa', 'mfa', 'autenticador', 'codigo', 'codigos de recuperacao', 'qr'], permissao: null },
  { id: 'minha-conta', rotulo: 'Assinatura e faturas', href: '/treinador/minha-conta', palavras: ['minha conta', 'plano', 'assinatura', 'faturas', 'boleto', 'contrato', 'cadastro da consultoria', 'consumo', 'limites'], permissao: null },
  { id: 'marca', rotulo: 'Marca', href: '/treinador/marca', palavras: ['logo', 'cores', 'tema', 'identidade', 'visual', 'nome'], permissao: null },
  { id: 'documentos-pdf', rotulo: 'Documentos (PDF)', href: '/treinador/documentos', palavras: ['pdf', 'documentos', 'tema', 'modelo', 'tema do pdf', 'impressao'], permissao: 'MARCA_ALTERAR', funcionalidade: 'PDF' },
  { id: 'ajustes', rotulo: 'Aparência e preferências', href: '/treinador/ajustes', palavras: ['ajustes', 'preferencias', 'tema', 'escuro', 'claro', 'contraste', 'tamanho do texto', 'fonte', 'animacoes', 'vibracao'], permissao: null },
  { id: 'termos', rotulo: 'Termos e privacidade', href: '/treinador/termos', palavras: ['termo de uso', 'aviso de privacidade', 'lgpd', 'dados pessoais', 'politica'], permissao: null },

  { id: 'ergogenicos', rotulo: 'Outros (medicação e ergogênicos)', href: '/treinador/biblioteca?aba=ergogenicos', palavras: ['biblioteca', 'outros', 'ergogenicos', 'medicacao', 'categorias'], permissao: 'ERGOGENICO_LER', acao: true },
  { id: 'novo-compromisso', rotulo: 'Novo compromisso', href: '/treinador/agenda?novo=1', palavras: ['marcar consulta', 'marcar retorno', 'agendar', 'horario', 'compromisso', 'agenda presencial'], permissao: 'AGENDA_ALTERAR', acao: true },
  { id: 'novo-evento', rotulo: 'Novo evento', href: '/treinador/agenda?novo=evento', palavras: ['evento', 'criar evento', 'reuniao', 'lembrete pessoal', 'compromisso pessoal', 'agenda pessoal'], permissao: 'AGENDA_ALTERAR', acao: true },
  { id: 'planilha-completa', rotulo: 'Importar planilha completa', href: '/treinador/importacao/planilha-completa', palavras: ['planilha completa', 'migrar', 'migracao', 'trazer alunos', 'importar treinos', 'importar dietas', 'outra plataforma'], permissao: 'ALUNO_ALTERAR', acao: true, lugar: 'Configurações › Importação' },
  { id: 'dicionario-da-importacao', rotulo: 'Dicionário da importação', href: '/treinador/importacao?aba=dicionario', palavras: ['dicionario', 'apelidos', 'abreviacoes', 'termos', 'importacao assistida', 'sinonimos'], permissao: 'ALUNO_ALTERAR', acao: true, lugar: 'Configurações › Importação' },
  { id: 'novo-aluno', rotulo: 'Novo aluno', href: '/treinador/alunos/novo', palavras: ['cadastrar aluno', 'adicionar aluno', 'criar aluno'], permissao: 'ALUNO_ALTERAR', acao: true },
  { id: 'atualizacoes-revisar', rotulo: 'Atualizações para revisar', href: '/treinador/atualizacoes?situacao=PARA_REVISAR', palavras: ['check-in', 'checkin', 'feedback', 'pendentes'], permissao: null, acao: true },
  { id: 'atualizacoes-atrasadas', rotulo: 'Atualizações atrasadas', href: '/treinador/atualizacoes?situacao=ATRASADAS', palavras: ['check-in', 'checkin', 'atraso', 'vencidas'], permissao: null, acao: true },
  { id: 'novo-modelo', rotulo: 'Novo modelo', href: '/treinador/planejamento?novo=1', palavras: ['criar modelo', 'novo treino', 'nova dieta', 'novo pacote', 'adicionar modelo'], permissao: 'MODELO_ALTERAR', acao: true },
  // Casa única das metodologias e dos formulários (10/12): o Planejamento; a legenda diz a aba.
  { id: 'perfil-profissional', rotulo: 'Perfil profissional', href: '/treinador/vitrine/perfil-profissional', palavras: ['profissional', 'cref', 'crn', 'registro profissional', 'busca de profissionais', 'meu perfil publico'], permissao: 'VITRINE_ALTERAR', acao: true, lugar: 'Vitrine' },
  { id: 'metodologias', rotulo: 'Metodologias', href: '/treinador/planejamento?aba=treino&tipo=metodologia', palavras: ['metodologia', 'series', 'preparacao', 'receitas', 'treino'], permissao: 'MODELO_LER', acao: true, lugar: 'Planejamento › Treino' },
  { id: 'questionarios', rotulo: 'Questionários de atualização', href: '/treinador/planejamento?aba=atualizacao', palavras: ['check-in', 'checkin', 'atualizacao', 'perguntas', 'formulario', 'questionario'], permissao: 'QUESTIONARIO_LER', acao: true, lugar: 'Planejamento › Formulários' },
  { id: 'novo-questionario', rotulo: 'Novo questionário', href: '/treinador/planejamento?aba=atualizacao&novo=1', palavras: ['criar questionario', 'novo check-in', 'nova atualizacao', 'adicionar questionario'], permissao: 'QUESTIONARIO_ALTERAR', acao: true, lugar: 'Planejamento › Formulários' },
  { id: 'anamneses', rotulo: 'Anamneses', href: '/treinador/planejamento?aba=anamnese', palavras: ['anamnese', 'questionario inicial', 'formulario inicial', 'avaliacao inicial', 'perguntas'], permissao: 'QUESTIONARIO_LER', acao: true, lugar: 'Planejamento › Formulários' },
  { id: 'perguntas-inscricao', rotulo: 'Perguntas da inscrição', href: '/treinador/planejamento?aba=inscricao', palavras: ['quero ser aluno', 'inscricao', 'formulario de inscricao', 'perguntas da inscricao', 'interessados'], permissao: 'QUESTIONARIO_LER', acao: true, lugar: 'Planejamento › Formulários' },
  { id: 'nova-anamnese', rotulo: 'Nova anamnese', href: '/treinador/planejamento?aba=anamnese&novo=1', palavras: ['criar anamnese', 'nova anamnese', 'adicionar anamnese'], permissao: 'QUESTIONARIO_ALTERAR', acao: true, lugar: 'Planejamento › Formulários' },
  { id: 'orientacoes-de-cuidado', rotulo: 'Orientações de cuidado', href: '/treinador/planejamento/orientacoes', palavras: ['saude', 'alergia', 'intolerancia', 'lesao', 'cuidados', 'restricao'], permissao: 'MODELO_LER', acao: true, lugar: 'Planejamento' },
  { id: 'convidar-membro', rotulo: 'Convidar membro', href: '/treinador/equipe', palavras: ['convidar', 'novo usuario', 'adicionar membro', 'novo membro', 'convite da equipe'], permissao: 'USUARIO_ALTERAR', acao: true, funcionalidade: 'EQUIPE', lugar: 'Configurações › Equipe' },
];

/**
 * Grupo do menu de um caminho do catálogo: o do item do menu, o do item que abre a tela (Equipe, Importação e as outras
 * que moram em Configurações ficam com o item Configurações; Termos com a Ajuda) ou o da tela de que ela é subpágina.
 * Caminho fora do menu (as telas do menu da conta) cai em Configurações (D24).
 */
export function secaoDaTela(href: string): SecaoDeTela {
  const lugar = posicaoNoMenu(caminhoDoHref(href));
  return lugar ? (lugar.grupo ?? lugar.rodape ?? null) : 'Configurações';
}

export const TELAS: readonly TelaDoCatalogo[] = CATALOGO.map((t) => ({ ...t, secao: secaoDaTela(t.href) }));

/** Minúsculas e sem acento: a busca ignora as duas diferenças. */
export function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** O nome antigo (e o que a pessoa chama) do elo: quem busca por eles acha também o "elo". */
const CHAMAM_O_ELO = /^(elos?|patentes?|ranks?|nivel|niveis)$/;

/**
 * Onde a palavra digitada está no alvo (os dois sem acento e em minúsculas); `null` = não está. "elo" só casa como palavra
 * inteira: por trecho acharia "modelo", "pelo" e "elogio".
 */
export function acharNaBusca(alvo: string, palavra: string): { inicio: number; tamanho: number } | null {
  const direta = palavra === 'elo' || palavra === 'elos' ? -1 : alvo.indexOf(palavra);
  if (direta >= 0) return { inicio: direta, tamanho: palavra.length };
  const elo = CHAMAM_O_ELO.test(palavra) ? /\belos?\b/.exec(alvo) : null;
  return elo ? { inicio: elo.index, tamanho: elo[0].length } : null;
}

/** Parte do caminho antes da query: é a que `podeAcessarTela` entende. */
export function caminhoDoHref(href: string): string {
  const fim = href.indexOf('?');
  return fim < 0 ? href : href.slice(0, fim);
}

/**
 * Itens que o usuário pode abrir. `liberadas` são as funcionalidades ligadas no plano da consultoria (`undefined` = todas,
 * como no pacote antigo ou offline): item que depende de uma desligada some.
 */
export function telasPermitidas(
  pode: (codigo: string) => boolean,
  telas: readonly TelaDoCatalogo[] = TELAS,
  liberadas?: readonly string[],
  pagamentosHabilitados = false,
  administrador = false,
  vitrineHabilitada = false,
  soAlunosProprios = false,
  contratosHabilitados = true,
): TelaDoCatalogo[] {
  return telas.filter(
    (t) =>
      (t.id !== 'contratos' || contratosHabilitados) &&
      podeAcessarTela(caminhoDoHref(t.href), pode, pagamentosHabilitados, administrador, vitrineHabilitada, soAlunosProprios) &&
      (t.permissao === null || pode(t.permissao)) &&
      (t.funcionalidade === undefined || temFuncionalidade(liberadas, t.funcionalidade)),
  );
}

/**
 * Busca por palavras: cada palavra digitada precisa aparecer no nome, na seção ou nos sinônimos. Quem começa pelo
 * texto vem primeiro, depois quem o contém no nome, depois o resto; empates seguem a ordem do catálogo.
 * Texto vazio devolve a lista vazia (a interface mostra os favoritos).
 */
export function buscarTelas(texto: string, permitidas: readonly TelaDoCatalogo[]): TelaDoCatalogo[] {
  const consulta = semAcento(texto);
  if (!consulta) return [];
  const palavras = consulta.split(/\s+/);
  const pontuados: { tela: TelaDoCatalogo; ordem: number; peso: number }[] = [];
  permitidas.forEach((tela, ordem) => {
    const nome = semAcento(tela.rotulo);
    const todo = [nome, semAcento(tela.secao ?? ''), semAcento(tela.lugar ?? ''), ...tela.palavras.map(semAcento)].join(' ');
    if (!palavras.every((p) => acharNaBusca(todo, p))) return;
    const peso = nome.startsWith(consulta) ? 0 : nome.includes(consulta) ? 1 : palavras.every((p) => nome.includes(p)) ? 2 : 3;
    pontuados.push({ tela, ordem, peso });
  });
  return pontuados.sort((a, b) => a.peso - b.peso || a.ordem - b.ordem).map((p) => p.tela);
}

/**
 * Legenda da tela na busca: onde ela mora ("Planejamento › Treino") ou o grupo do menu ("Ação · <grupo>" nas ações); o
 * Início, sem grupo, é a "Tela inicial".
 */
export function legendaDaTela(tela: Pick<TelaDoCatalogo, 'secao' | 'acao' | 'lugar'>): string {
  const lugar = tela.lugar ?? tela.secao ?? 'Tela inicial';
  return tela.acao ? `Ação · ${lugar}` : lugar;
}

/** Chave do AsyncStorage dos favoritos; por usuário, apagada ao sair da conta. */
export const chaveDosFavoritos = (usuarioId: string) => `treinos:${usuarioId}:favoritos`;

/** Favoritos na ordem em que foram marcados; ignora ids que não existem mais ou que o usuário não pode abrir. */
export function favoritosVisiveis(ids: readonly string[], permitidas: readonly TelaDoCatalogo[]): TelaDoCatalogo[] {
  const porId = new Map(permitidas.filter((t) => !t.acao).map((t) => [t.id, t]));
  const vistos = new Set<string>();
  const saida: TelaDoCatalogo[] = [];
  for (const id of ids) {
    const tela = porId.get(id);
    if (tela && !vistos.has(id)) {
      vistos.add(id);
      saida.push(tela);
    }
  }
  return saida;
}

/** Marca ou desmarca; quem entra vai para o fim, os demais mantêm a ordem. */
export function alternarFavorito(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
}

/** Lê o JSON salvo; qualquer coisa que não seja uma lista de textos vira lista vazia. */
export function lerFavoritos(bruto: string | null): string[] {
  if (!bruto) return [];
  try {
    const dado: unknown = JSON.parse(bruto);
    return Array.isArray(dado) ? dado.filter((i): i is string => typeof i === 'string') : [];
  } catch {
    return [];
  }
}

/** Nomes das telas que não estão no catálogo (editores e detalhes), do mais específico para o mais geral. */
const TITULOS_DE_SUBTELAS: readonly [string, string][] = [
  // Telas só de Configurações (27/11): a guarda delas é a da Marca (`rotasDasConfiguracoes`), mas o nome é o delas.
  ['/treinador/configuracoes/contato', 'Contato'],
  ['/treinador/vitrine/perfil-profissional', 'Perfil profissional'],
  ['/treinador/vitrine/pagina-da-consultoria', 'Página da consultoria'],
  ['/treinador/configuracoes/padroes-do-acompanhamento', 'Padrões do acompanhamento'],
  ['/treinador/configuracoes/editor-de-treino', 'Editor de treino'],
  ['/treinador/configuracoes/reengajamento', 'Aviso para quem sumiu'],
  ['/treinador/configuracoes/gamificacao', 'Gamificação'],
  ['/treinador/configuracoes/assistente-de-ia', 'Assistente de IA'],
  // Itens que abrem só uma parte de uma tela do menu principal (28/11): o nome é o do item, que é o h1 à direita.
  ['/treinador/configuracoes/equipe-membros', 'Membros e convites'],
  ['/treinador/configuracoes/equipe-perfis', 'Perfis e permissões'],
  ['/treinador/configuracoes/financeiro-planos', 'Planos comerciais'],
  ['/treinador/configuracoes/financeiro-lembretes', 'Lembretes de cobrança'],
  ['/treinador/configuracoes/financeiro-recebimento', 'Recebimento online'],
  ['/treinador/configuracoes/financeiro-homologacao', 'Homologação e Conta de Repasse'],
  ['/treinador/documentos/personalizar', 'Personalizar documentos'],
  ['/treinador/planejamento/modelo', 'Modelo'],
  ['/treinador/planejamento/orientacoes', 'Orientações de cuidado'],
  ['/treinador/planejamento/questionario', 'Questionário'],
  ['/treinador/treinos', 'Plano de treino'],
  ['/treinador/dietas', 'Plano de dieta'],
  ['/treinador/mobilidades', 'Plano de mobilidade'],
  ['/treinador/receitas', 'Planejamento'],
  // Fora do CATALOGO de propósito: a tela só existe no app de computador, e o catálogo é o da web também.
  ['/treinador/tarefas', 'Tarefas'],
  ['/treinador/foco', 'Foco'],
  ['/treinador/perfil', 'Perfil'],
  ['/treinador/meus-dados', 'Meus dados'],
  ['/treinador/seguranca', 'Segurança'],
  ['/treinador/ajustes', 'Aparência e preferências'],
  ['/treinador/minha-conta', 'Assinatura e faturas'],
  ['/treinador/termos', 'Termos e privacidade'],
  // Fora do CATALOGO (busca global) de propósito: `telasPermitidas` não conhece a chave da plataforma, e com ela desligada
  // (o padrão) o item apareceria. A entrada é o cartão de Configurações, que confere a chave.
  ['/treinador/regras-de-atencao', 'Regras de atenção'],
];

/** Nome da tela do caminho atual para o título da aba do navegador; `null` quando não se sabe (fica só a consultoria). */
export function nomeDaTela(caminhoPedido: string, telas: readonly TelaDoCatalogo[] = TELAS): string | null {
  // Item aberto dentro de Configurações: o nome da tela inteira dele (o h1 que está à direita).
  const caminho = rotaInteiraDoCaminho(caminhoPedido) ?? caminhoPedido;
  for (const [prefixo, nome] of TITULOS_DE_SUBTELAS) {
    if (caminhoPedido === prefixo || caminho === prefixo || caminho.startsWith(`${prefixo}/`)) return nome;
  }
  const doCatalogo = telas.filter((t) => !t.acao)
    .filter((t) => {
      const base = caminhoDoHref(t.href);
      return caminho === base || (base !== '/treinador' && caminho.startsWith(`${base}/`));
    })
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (doCatalogo) return doCatalogo.rotulo;
  return null;
}

/** Atalhos da busca vazia quando a pessoa ainda não marcou favoritos: o que mais se abre no dia a dia. */
const ATALHOS_PADRAO = ['atualizacoes-revisar', 'alunos', 'novo-aluno', 'planejamento', 'ajuda'];

/** Até cinco atalhos padrão que o perfil pode abrir, na ordem de `ATALHOS_PADRAO`. */
export function atalhosPadrao(permitidas: readonly TelaDoCatalogo[]): TelaDoCatalogo[] {
  const porId = new Map(permitidas.map((t) => [t.id, t]));
  return ATALHOS_PADRAO.map((id) => porId.get(id)).filter((t): t is TelaDoCatalogo => t !== undefined);
}

/**
 * Telas abertas fora da barra inferior e a tela de onde se chega a elas. Com a barra inferior (treinador no celular,
 * aluno sempre) o `Cabecalho` mostra a seta de voltar para a origem, e o item da origem fica aceso no menu.
 */
const ORIGEM_NO_CELULAR: readonly [string, string][] = [
  ['/treinador/atualizacoes', '/treinador'],
  ['/treinador/mensagens', '/treinador'],
  ['/treinador/sem-registro', '/treinador'],
  ['/treinador/agenda', '/treinador'],
  ['/treinador/tarefas', '/treinador'],
  ['/treinador/foco', '/treinador'],
  ['/treinador/numeros', '/treinador'],
  ['/treinador/financeiro', '/treinador/perfil'],
  ['/treinador/interessados', '/treinador/perfil'],
  ['/treinador/posts', '/treinador/perfil'],
  ['/treinador/comunidade', '/treinador/perfil'],
  ['/treinador/vitrine', '/treinador/perfil'],
  ['/treinador/contratos', '/treinador/perfil'],
  ['/treinador/satisfacao', '/treinador/perfil'],
  ['/treinador/automacoes', '/treinador/perfil'],
  ['/treinador/marca', '/treinador/perfil'],
  ['/treinador/documentos', '/treinador/perfil'],
  ['/treinador/ajuda', '/treinador/perfil'],
  ['/treinador/novidades', '/treinador/perfil'],
  ['/treinador/configuracoes', '/treinador/perfil'],
  // Moram em Configurações (10/12): no celular abrem pela lista de lá, e a seta volta para ela.
  ['/treinador/layouts', '/treinador/configuracoes'],
  ['/treinador/equipe', '/treinador/configuracoes'],
  ['/treinador/auditoria', '/treinador/configuracoes'],
  ['/treinador/importacao', '/treinador/configuracoes'],
  ['/treinador/termos', '/treinador/configuracoes'],
  // Telas só de Configurações: no celular não há rota inteira para onde ir; a seta volta à lista de Configurações.
  ['/treinador/configuracoes/contato', '/treinador/configuracoes'],
  ['/treinador/configuracoes/padroes-do-acompanhamento', '/treinador/configuracoes'],
  ['/treinador/configuracoes/editor-de-treino', '/treinador/configuracoes'],
  ['/treinador/configuracoes/reengajamento', '/treinador/configuracoes'],
  ['/treinador/configuracoes/gamificacao', '/treinador/configuracoes'],
  ['/treinador/configuracoes/assistente-de-ia', '/treinador/configuracoes'],
  ['/treinador/meus-dados', '/treinador/perfil'],
  ['/treinador/seguranca', '/treinador/perfil'],
  ['/treinador/ajustes', '/treinador/perfil'],
  ['/treinador/minha-conta', '/treinador/perfil'],
  ['/aluno/ciclo', '/aluno/conta'],
  // O histórico do sino abre pelo Início (N5, 21/12).
  ['/aluno/notificacoes', '/aluno'],
  // As conquistas abrem pelo cartão do elo do Início.
  ['/aluno/conquistas', '/aluno'],
  ['/aluno/exames', '/aluno/conta'],
  ['/aluno/mensagens', '/aluno/conta'],
  ['/aluno/ajuda', '/aluno/conta'],
  ['/aluno/avaliacao', '/aluno/conta'],
  ['/aluno/termos', '/aluno/conta'],
];

/** Caminhos (só a tela em si, sem as subpáginas) que acendem o item `origem` na barra inferior. */
export function telasDaOrigem(origem: string): string[] {
  return ORIGEM_NO_CELULAR.filter(([, o]) => o === origem).map(([tela]) => tela);
}

/**
 * Seta de voltar automática: só com a barra inferior à vista e só nas telas de `ORIGEM_NO_CELULAR` (exatas; o
 * detalhe de uma atualização tem a própria seta). No PC o item da tela está no menu lateral e a seta sobraria.
 */
export function voltarAutomatico(caminho: string, comBarraInferior: boolean): string | undefined {
  if (!comBarraInferior) return undefined;
  return ORIGEM_NO_CELULAR.find(([tela]) => tela === caminho)?.[1];
}

/** Nomes das telas do aluno e das públicas, para o título da aba do navegador. */
const TITULOS_FORA_DO_CATALOGO: readonly [string, string][] = [
  ['/aluno/entrar', 'Entrar'],
  ['/contrato', 'Contrato'],
  ['/anamnese', 'Anamnese'],
  ['/coleta-de-avaliacao', 'Coleta de avaliação'],
  ['/treinador/entrar', 'Entrar'],
  ['/aluno/satisfacao', 'Avaliação'],
  ['/aluno/avaliacao', 'Página da consultoria'],
  ['/aluno/treino', 'Treino'],
  ['/aluno/sessao', 'Treino do dia'],
  ['/aluno/dieta', 'Dieta'],
  ['/aluno/lista-de-compras', 'Lista de compras'],
  ['/aluno/mobilidade', 'Mobilidade'],
  ['/aluno/cardio/imagem', 'Imagem do cardio'],
  ['/aluno/cardio/registrar', 'Outro cardio'],
  ['/aluno/cardio', 'Cardio'],
  ['/aluno/historico', 'Histórico'],
  ['/aluno/atualizacao', 'Atualização'],
  ['/aluno/anamnese', 'Anamnese'],
  ['/aluno/ciclo', 'Ciclo menstrual'],
  ['/aluno/exames', 'Meus exames'],
  ['/aluno/mensagens', 'Mensagens'],
  ['/aluno/conta', 'Conta'],
  ['/aluno/notificacoes', 'Notificações'],
  ['/aluno/conquistas/imagem', 'Imagem da conquista'],
  ['/aluno/conquistas', 'Conquistas'],
  ['/aluno/ajuda', 'Ajuda'],
  ['/aluno/termos', 'Termos e privacidade'],
  ['/entrar', 'Entrar'],
  ['/cadastro', 'Criar conta'],
  ['/cadastro-confirmar', 'Confirmar cadastro'],
  ['/convite-equipe', 'Convite da equipe'],
  ['/convite', 'Convite de aluno'],
  ['/esqueci-senha', 'Esqueci a senha'],
  ['/redefinir-senha', 'Nova senha'],
  ['/inscricao', 'Inscrição'],
  ['/reservar', 'Agendamento'],
  ['/pagamento-conferindo', 'Conferindo o pagamento'],
  ['/retirar-avaliacao', 'Retirar avaliação ou fotos'],
  ['/loja', 'Loja'],
  ['/consultorias', 'Consultorias'],
  ['/profissionais', 'Profissionais'],
  ['/privacidade', 'Privacidade'],
  ['/termos-de-uso', 'Termos de uso'],
  ['/excluir-conta', 'Excluir conta'],
];

/**
 * Título da aba do navegador: "Tela · Consultoria" (ou "· Overtraining" sem consultoria conhecida). Sem nome de tela, só a
 * consultoria. Nunca leva nome de aluno nem dado da tela.
 */
export function tituloDaPagina(caminho: string, nomeDaConsultoria: string | null | undefined): string {
  const sufixo = nomeDaConsultoria?.trim() || NOME_DO_PRODUTO;
  const fora = caminho === '/aluno' ? 'Início' : TITULOS_FORA_DO_CATALOGO.find(([p]) => caminho === p || caminho.startsWith(`${p}/`))?.[1];
  const tela = fora ?? (caminho.startsWith('/treinador') ? nomeDaTela(caminho) : null);
  return tela ? `${tela} · ${sufixo}` : sufixo;
}
