import { temFuncionalidade } from './funcionalidadesDoPlano';
import { podeAcessarTela } from './permissoes';
import { caminhoDoItem, ehItemEmbutido } from './rotasDasConfiguracoes';
import { acharNaBusca, caminhoDoHref, semAcento } from './telas';

/**
 * Grupos do hub de Configurações, na ordem em que aparecem (`docs/planos/configuracoes-centralizadas.md`, H5; 10/12, "um
 * lugar só": Configurações guarda só ajustes que quase não mudam). "Mudaram de lugar" nunca aparece na lista: só na busca,
 * com os itens que hoje moram fora daqui (`lugar`).
 */
export const GRUPOS_DE_CONFIGURACAO = ['Sua conta', 'Consultoria', 'Equipe', 'Acompanhamento', 'Inscrição', 'Financeiro', 'Dados', 'Privacidade', 'Mudaram de lugar'] as const;
export type GrupoDeConfiguracao = (typeof GRUPOS_DE_CONFIGURACAO)[number];

/**
 * Booleanos do `GET /eu` (já na sessão) que ligam ou desligam um cartão. Ausente ou `false` = o cartão some. A aba Recebimento do
 * Financeiro vale sempre (Pix, link próprio e Manual não dependem da InfinitePay): só o cartão da InfinitePay dentro dela
 * usa `recebimentoOnlineHabilitado`, e isso é da tela, não do cartão do hub. Usam chave: "Regras de atenção" (`regrasAtencaoHabilitada`) e "Assistente de IA" (`agenteHabilitado`).
 * `pagamentosHabilitados` não entra: já vive dentro de `podeAcessarTela`.
 */
export type ChaveDeConfiguracao = 'recebimentoOnlineHabilitado' | 'overtrainingPayHabilitado' | 'whatsappHabilitado' | 'googleAgendaHabilitado' | 'emailDominioProprioHabilitado' | 'contratosHabilitados' | 'regrasAtencaoHabilitada' | 'agenteHabilitado';

export interface CartaoDeConfiguracao {
  id: string;
  grupo: GrupoDeConfiguracao;
  titulo: string;
  /** Uma linha, mostrada sob o título. */
  descricao: string;
  /** Rota que já existe; `?aba=`/`?tipo=` só com valor que a tela de destino já lê. */
  href: string;
  /** Sinônimos sem acento, só para a busca. */
  palavras: string[];
  /** Permissão extra além da que `podeAcessarTela` já pede para o destino. */
  permissao?: string;
  /** Funcionalidade do plano de que o cartão depende; desligada, o cartão some. */
  funcionalidade?: string;
  chave?: ChaveDeConfiguracao;
  /**
   * Item que mudou de casa (10/12): onde ele mora agora ("Planejamento › Treino"). Fica fora da lista, aparece só na busca
   * (no grupo "Mudaram de lugar") e leva direto ao `href`; o endereço antigo dentro de Configurações redireciona para lá.
   */
  lugar?: string;
}

/** O que a sessão do treinador já sabe; o hub é só apresentação (a API autoriza cada operação). */
export interface ContextoDeConfiguracoes {
  pode: (codigo: string) => boolean;
  administrador: boolean;
  pagamentosHabilitados: boolean;
  /** Funcionalidades ligadas no plano (`undefined` = todas, como em `temFuncionalidade`). */
  liberadas?: readonly string[];
  chaves: Readonly<Partial<Record<ChaveDeConfiguracao, boolean>>>;
  /** Perfil com a trava "Só os próprios alunos": as telas que a API fecha a ele somem (`telaForaDaTrava`). */
  soAlunosProprios?: boolean;
}

/** Catálogo na ordem de exibição dentro de cada grupo. Só destinos que existem hoje. */
export const CARTOES_DE_CONFIGURACAO: readonly CartaoDeConfiguracao[] = [
  { id: 'meus-dados', grupo: 'Sua conta', titulo: 'Meus dados', descricao: 'Seu nome, e-mail e telefone.', href: '/treinador/meus-dados', palavras: ['nome', 'email', 'telefone', 'perfil', 'trocar senha'] },
  { id: 'seguranca', grupo: 'Sua conta', titulo: 'Segurança', descricao: 'Senha e verificação em duas etapas.', href: '/treinador/seguranca', palavras: ['senha', 'duas etapas', '2fa', 'mfa', 'autenticador', 'codigos de recuperacao'] },
  { id: 'ajustes', grupo: 'Sua conta', titulo: 'Aparência e preferências', descricao: 'Tema, tamanho do texto e outras preferências deste aparelho.', href: '/treinador/ajustes', palavras: ['ajustes', 'tema', 'escuro', 'claro', 'contraste', 'fonte', 'animacoes', 'vibracao', 'unidade de carga', 'libras'] },
  // Cada membro liga a própria conta: guarda AGENDA_LER (`podeAcessarTela`); a chave nasce desligada.
  { id: 'google-agenda', grupo: 'Sua conta', titulo: 'Google Agenda', descricao: 'A sua agenda daqui e a do Google, juntas.', href: '/treinador/google-agenda', palavras: ['google', 'agenda', 'calendario', 'calendar', 'sincronizar', 'compromissos'], chave: 'googleAgendaHabilitado' },
  // Cada membro configura a própria: guarda AGENDA_LER (`podeAcessarTela`); alterar pede AGENDA_ALTERAR.
  { id: 'reserva-online', grupo: 'Sua conta', titulo: 'Reserva online', descricao: 'Horários de atendimento e links para marcar com você.', href: '/treinador/reserva-online', palavras: ['reserva', 'agendamento', 'agendar', 'horarios', 'link', 'agenda publica', 'marcar horario'] },
  // MARCA_ALTERAR além da guarda da tela (administrador): decisão do Gustavo em 16/11 (H10), o administrador tem as duas.
  { id: 'marca', grupo: 'Consultoria', titulo: 'Marca', descricao: 'Nome, logo, cor, fonte e tema que o aluno vê.', href: '/treinador/marca', palavras: ['logo', 'cor', 'cores', 'paleta', 'tema', 'tema padrao', 'fonte', 'identidade', 'visual', 'nome', 'previa'], permissao: 'MARCA_ALTERAR' },
  // Tela própria só de Configurações (27/11, saiu da Marca): a guarda da Marca (`rotasDasConfiguracoes`) e MARCA_ALTERAR.
  { id: 'contato', grupo: 'Consultoria', titulo: 'Contato', descricao: 'WhatsApp e redes sociais que o aluno vê, e o remetente dos e-mails.', href: '/treinador/configuracoes/contato', palavras: ['whatsapp', 'telefone', 'remetente', 'nome nos emails', 'responder para', 'email', 'e-mail', 'falar com o treinador', 'redes sociais', 'instagram', 'tiktok', 'youtube', 'x', 'twitter', 'site', 'facebook', 'linkedin', 'telegram'], permissao: 'MARCA_ALTERAR' },
  // Domínio próprio (C8): a guarda da Marca e MARCA_ALTERAR; a chave nasce desligada.
  { id: 'dominio-de-email', grupo: 'Consultoria', titulo: 'Domínio de e-mail', descricao: 'E-mails de cobrança saindo do seu próprio domínio.', href: '/treinador/marca/dominio-de-email', palavras: ['dominio', 'email', 'e-mail', 'dns', 'dkim', 'spf', 'cobranca'], permissao: 'MARCA_ALTERAR', chave: 'emailDominioProprioHabilitado' },
  { id: 'whatsapp-oficial', grupo: 'Consultoria', titulo: 'WhatsApp oficial', descricao: 'Conexão com a Meta e modelos de avisos automáticos.', href: '/treinador/whatsapp', palavras: ['whatsapp', 'meta', 'cloud api', 'modelos', 'avisos', 'lembretes', 'waba'], permissao: 'WHATSAPP_ALTERAR', chave: 'whatsappHabilitado' },
  // Layouts (10/12) = modelos de mensagem de todos os assuntos (não só contrato): mora aqui, ao lado do Contato e do WhatsApp.
  { id: 'layouts', grupo: 'Consultoria', titulo: 'Layouts', descricao: 'Modelos de e-mail, WhatsApp e impressão com tags automáticas.', href: '/treinador/layouts', palavras: ['layout', 'layouts', 'modelos', 'mensagens', 'email', 'e-mail', 'whatsapp', 'impressao', 'tags', 'comunicacao', 'respostas prontas'] },
  // A mesma regra da Marca e, além dela, o PDF no plano (como os botões de PDF).
  { id: 'documentos-pdf', grupo: 'Consultoria', titulo: 'Documentos (PDF)', descricao: 'Modelo dos PDFs de treino, dieta e demais documentos, com miniaturas de exemplo.', href: '/treinador/documentos', palavras: ['pdf', 'documentos', 'tema', 'modelo', 'tema do pdf', 'impressao'], permissao: 'MARCA_ALTERAR', funcionalidade: 'PDF' },
  // Padrão do editor de treino (3.3 de `docs/planos/modo-simples-padrao-e-conta.md`): tela própria só de Configurações, com a
  // guarda da Marca e MARCA_ALTERAR (o PUT da marca também exige administrador); os demais têm a preferência pessoal em Aparência.
  { id: 'editor-de-treino', grupo: 'Consultoria', titulo: 'Editor de treino', descricao: 'Como o editor de treino abre para quem ainda não escolheu o próprio modo.', href: '/treinador/configuracoes/editor-de-treino', palavras: ['simples', 'avancado', 'modo', 'editor', 'treino', 'padrao'], permissao: 'MARCA_ALTERAR' },
  // Assistente de IA (21/12): tela própria só de Configurações; a chave nasce desligada e a guarda (AGENTE_USAR) vem de `podeAcessarTela`.
  { id: 'assistente-de-ia', grupo: 'Consultoria', titulo: 'Assistente de IA', descricao: 'Fontes, como você trabalha, sugestões, força e jeito de responder do assistente da equipe.', href: '/treinador/configuracoes/assistente-de-ia', palavras: ['assistente', 'ia', 'inteligencia artificial', 'agente', 'over', 'tom', 'forca e jeito do over', 'forca', 'preferencias', 'como eu trabalho', 'combinados', 'o que o over percebeu', 'sugestoes', 'fontes', 'materiais', 'arquivos', 'creditos'], chave: 'agenteHabilitado' },
  // A assinatura é da consultoria (10/12): a guarda continua CONTA_LER, como no menu da conta.
  { id: 'minha-conta', grupo: 'Consultoria', titulo: 'Assinatura e faturas', descricao: 'Plano da consultoria, consumo e faturas.', href: '/treinador/minha-conta', palavras: ['minha conta', 'plano', 'assinatura', 'faturas', 'boleto', 'contrato', 'consumo', 'limites'] },
  { id: 'equipe-membros', grupo: 'Equipe', titulo: 'Membros e convites', descricao: 'Quem trabalha com você e os convites pendentes.', href: '/treinador/equipe?aba=membros', palavras: ['equipe', 'usuarios', 'convidar', 'novo membro', 'desativar'] },
  { id: 'equipe-perfis', grupo: 'Equipe', titulo: 'Perfis e permissões', descricao: 'O que cada perfil pode ver e fazer no app.', href: '/treinador/equipe?aba=perfis', palavras: ['equipe', 'permissoes', 'acesso', 'administrador', 'nutricionista', 'assistente'] },
  { id: 'auditoria', grupo: 'Equipe', titulo: 'Auditoria', descricao: 'Histórico das ações feitas na consultoria.', href: '/treinador/auditoria', palavras: ['historico', 'registro de acoes', 'log', 'eventos'] },
  // ATUALIZACAO_LER vem da guarda da rota; ALUNO_SENSIVEL_LER porque o GET da API hoje também a exige (rever se o C2 prevalecer). A chave nasce desligada.
  { id: 'regras-de-atencao', grupo: 'Acompanhamento', titulo: 'Regras de atenção', descricao: 'Quando a atualização, o treino ou o pagamento de um aluno deve chamar a sua atenção.', href: '/treinador/regras-de-atencao', palavras: ['atencao', 'alerta', 'avisar', 'me avise', 'nota baixa', 'peso', 'treinos por semana', 'check-in', 'regra', 'pagamento atrasado', 'atraso'], permissao: 'ALUNO_SENSIVEL_LER', chave: 'regrasAtencaoHabilitada' },
  // Reengajamento automático (05/12): tela só de Configurações, com a guarda da Marca (`rotasDasConfiguracoes`) e MARCA_ALTERAR, como a API.
  { id: 'reengajamento', grupo: 'Acompanhamento', titulo: 'Aviso para quem sumiu', descricao: 'Notificação automática para o aluno que parou de registrar treinos.', href: '/treinador/configuracoes/reengajamento', palavras: ['reengajamento', 'sumiu', 'sumico', 'sem registro', 'parou de treinar', 'voltar a treinar', 'notificacao', 'push', 'lembrete', 'aviso automatico'], permissao: 'MARCA_ALTERAR' },
  // Gamificação (22/12): tela só de Configurações; liga e desliga com COMUNIDADE_MODERAR, como a API.
  { id: 'gamificacao', grupo: 'Acompanhamento', titulo: 'Gamificação', descricao: 'Elos, emblemas e o ranking dos alunos.', href: '/treinador/configuracoes/gamificacao', palavras: ['gamificacao', 'elo', 'patente', 'emblema', 'conquista', 'ranking', 'rank', 'xp', 'nivel', 'sequencia'], permissao: 'COMUNIDADE_MODERAR' },
  // Tela própria só de Configurações (27/11, saiu da Marca): grava o mesmo PUT da Marca, com a mesma guarda.
  { id: 'padroes-do-acompanhamento', grupo: 'Acompanhamento', titulo: 'Padrões do acompanhamento', descricao: 'Prazo da nova atualização, meta do peso e textos do ciclo.', href: '/treinador/configuracoes/padroes-do-acompanhamento', palavras: ['acompanhamento', 'nova atualizacao', 'dias de atualizacao', 'prazo da atualizacao', 'ciclo de atualizacao', 'pasta nova', 'meta do peso', 'peso', 'variacao do peso', 'fases do ciclo', 'ciclo menstrual'], permissao: 'MARCA_ALTERAR' },
  // Tela própria em /treinador/alunos/tags: a guarda da lista de alunos (ALUNO_LER); gerir pede ALUNO_ALTERAR, conferido na tela.
  { id: 'tags-dos-alunos', grupo: 'Acompanhamento', titulo: 'Tags dos alunos', descricao: 'Rótulos da equipe para achar e filtrar os alunos.', href: '/treinador/alunos/tags', palavras: ['tags', 'etiquetas', 'rotulos', 'marcadores', 'categorias de alunos', 'filtrar alunos'] },
  { id: 'interessados', grupo: 'Inscrição', titulo: 'Link de inscrição e respostas prontas', descricao: 'O link que você divulga e as mensagens prontas para os interessados.', href: '/treinador/interessados', palavras: ['inscricao', 'link de inscricao', 'respostas prontas', 'mensagens', 'whatsapp', 'captacao', 'crm'] },
  { id: 'financeiro-planos', grupo: 'Financeiro', titulo: 'Planos comerciais', descricao: 'Os planos que você cobra dos alunos.', href: '/treinador/financeiro?aba=planos', palavras: ['pagamentos', 'mensalidade', 'valores', 'cobranca', 'planos'] },
  { id: 'financeiro-lembretes', grupo: 'Financeiro', titulo: 'Lembretes de cobrança', descricao: 'Quando avisar o aluno por e-mail sobre uma cobrança.', href: '/treinador/financeiro?aba=lembretes', palavras: ['lembrete', 'avisos', 'email', 'vencimento', 'atraso', 'inadimplencia'] },
  { id: 'financeiro-recebimento', grupo: 'Financeiro', titulo: 'Recebimento online', descricao: 'Como o aluno paga: Pix, link próprio, InfinitePay e manual.', href: '/treinador/financeiro?aba=recebimento', palavras: ['formas de recebimento', 'infinitepay', 'pix', 'copia e cola', 'chave pix', 'cartao', 'link de pagamento', 'link proprio', 'manual', 'parcelamento', 'juros'] },
  { id: 'financeiro-homologacao', grupo: 'Financeiro', titulo: 'Homologação e Conta de Repasse', descricao: 'Cadastro do titular e validação do Overtraining Pay.', href: '/treinador/financeiro?aba=recebimento', palavras: ['overtraining pay', 'homologacao', 'conta de repasse', 'repasse', 'banco', 'titular', 'documentos', 'cobranca teste', 'pix', 'cartao'], chave: 'overtrainingPayHabilitado' },
  // Uma página com abas (10/12): importar, planilha completa e dicionário; cada aba com a permissão dela.
  { id: 'importacao', grupo: 'Dados', titulo: 'Importação', descricao: 'Trazer alunos, pesos, alimentos e exercícios de planilhas, a planilha completa e o dicionário.', href: '/treinador/importacao', palavras: ['planilha', 'xlsx', 'csv', 'importar', 'alunos', 'pesos', 'alimentos', 'exercicios', 'planilha completa', 'migrar', 'migracao', 'outra plataforma', 'treinos', 'dietas', 'dicionario', 'apelidos', 'abreviacoes', 'termos', 'importacao assistida', 'sinonimos'] },
  { id: 'termos', grupo: 'Privacidade', titulo: 'Termos e privacidade', descricao: 'Termo de uso e aviso de privacidade.', href: '/treinador/termos', palavras: ['termo de uso', 'aviso de privacidade', 'lgpd', 'dados pessoais', 'politica'] },
  // Mudaram de lugar (10/12): só na busca, com o caminho novo. O id é o de antes: o endereço antigo dentro de Configurações
  // (`/treinador/configuracoes/<id>`) acha o cartão e redireciona para o `href`, com a mesma visibilidade de antes.
  { id: 'metodologias', grupo: 'Mudaram de lugar', lugar: 'Planejamento › Treino', titulo: 'Metodologias', descricao: 'Regras de séries e preparação usadas nos treinos.', href: '/treinador/planejamento?aba=treino&tipo=metodologia', palavras: ['metodologia', 'series', 'preparacao', 'receitas', 'treino'], permissao: 'MODELO_LER' },
  { id: 'anamneses', grupo: 'Mudaram de lugar', lugar: 'Planejamento › Formulários', titulo: 'Anamneses', descricao: 'Perguntas do questionário inicial do aluno.', href: '/treinador/planejamento?aba=anamnese', palavras: ['anamnese', 'questionario inicial', 'avaliacao inicial', 'formulario inicial', 'formularios'], permissao: 'QUESTIONARIO_LER' },
  { id: 'questionarios', grupo: 'Mudaram de lugar', lugar: 'Planejamento › Formulários', titulo: 'Questionários de atualização', descricao: 'Perguntas que o aluno responde a cada atualização.', href: '/treinador/planejamento?aba=atualizacao', palavras: ['check-in', 'checkin', 'atualizacao', 'formulario', 'formularios', 'questionario padrao'], permissao: 'QUESTIONARIO_LER' },
  { id: 'perguntas-inscricao', grupo: 'Mudaram de lugar', lugar: 'Planejamento › Formulários', titulo: 'Perguntas da inscrição', descricao: 'Perguntas da página pública "Quero ser aluno".', href: '/treinador/planejamento?aba=inscricao', palavras: ['quero ser aluno', 'inscricao', 'formulario de inscricao', 'formularios', 'campos ocultos', 'interessados'], permissao: 'QUESTIONARIO_LER' },
  // CONTRATO_LER vem da guarda da rota (`podeAcessarTela`); a chave da plataforma esconde o cartão com o contrato digital desligado.
  { id: 'contratos', grupo: 'Mudaram de lugar', lugar: 'Gestão › Contratos', titulo: 'Contratos', descricao: 'Modelos de contrato que o aluno assina no app.', href: '/treinador/contratos', palavras: ['contrato', 'assinatura', 'assinar', 'aceite', 'modelo de contrato', 'prestacao de servico', 'termo'], chave: 'contratosHabilitados' },
  { id: 'ajuda', grupo: 'Mudaram de lugar', lugar: 'Menu da conta › Ajuda (no celular, Perfil)', titulo: 'Ajuda', descricao: 'Guias e respostas sobre o uso do app.', href: '/treinador/ajuda', palavras: ['guia', 'tutorial', 'suporte', 'duvidas', 'como fazer'] },
];

/**
 * Cartões que o perfil pode ver, na ordem do catálogo. A mesma regra do menu e da guarda (`podeAcessarTela` do destino) e,
 * além dela, a permissão extra, a funcionalidade do plano e a chave da plataforma do cartão.
 */
export function cartoesVisiveis(contexto: ContextoDeConfiguracoes, cartoes: readonly CartaoDeConfiguracao[] = CARTOES_DE_CONFIGURACAO): CartaoDeConfiguracao[] {
  return cartoes.filter(
    (c) =>
      podeAcessarTela(caminhoDoHref(c.href), contexto.pode, contexto.pagamentosHabilitados, contexto.administrador, false, contexto.soAlunosProprios === true) &&
      (c.permissao === undefined || contexto.pode(c.permissao)) &&
      (c.funcionalidade === undefined || temFuncionalidade(contexto.liberadas, c.funcionalidade)) &&
      (c.chave === undefined || contexto.chaves[c.chave] === true),
  );
}

/**
 * Busca sem acento nem maiúscula no título, na descrição, no lugar e nos sinônimos; cada palavra digitada precisa aparecer.
 * Texto vazio devolve os que moram aqui (sem os que mudaram de lugar). Não reordena: os grupos e os cartões ficam onde estão.
 */
export function buscarCartoes(texto: string, cartoes: readonly CartaoDeConfiguracao[]): CartaoDeConfiguracao[] {
  const consulta = semAcento(texto);
  if (!consulta) return cartoes.filter((c) => !c.lugar);
  const palavras = consulta.split(/\s+/);
  return cartoes.filter((c) => {
    const todo = [c.titulo, c.descricao, c.lugar ?? '', ...c.palavras].map(semAcento).join(' ');
    return palavras.every((p) => acharNaBusca(todo, p));
  });
}

/** Agrupa na ordem de `GRUPOS_DE_CONFIGURACAO`, mantendo a ordem dos cartões; grupo sem cartão não aparece. */
export function gruposDeCartoes(cartoes: readonly CartaoDeConfiguracao[]): { grupo: GrupoDeConfiguracao; cartoes: CartaoDeConfiguracao[] }[] {
  return GRUPOS_DE_CONFIGURACAO.map((grupo) => ({ grupo, cartoes: cartoes.filter((c) => c.grupo === grupo) })).filter((g) => g.cartoes.length > 0);
}

/**
 * O cartão abre dentro de Configurações (coluna da direita, a partir de 1024 px de janela)? Desde 28/11, todos os do
 * catálogo (teste em `configuracoes.test.ts`); o cartão que um dia nascer sem tela embutida abre a tela inteira dele.
 */
/** O que a lista diz do cartão: quem mudou de lugar mostra o caminho novo no lugar da descrição. */
export const descricaoDoCartao = (c: Pick<CartaoDeConfiguracao, 'descricao' | 'lugar'>): string => (c.lugar ? `Agora em ${c.lugar}.` : c.descricao);

export const abreDentro = (c: Pick<CartaoDeConfiguracao, 'id' | 'lugar'>): boolean => !c.lugar && ehItemEmbutido(c.id);

/** Destino do item na coluna da esquerda: o endereço dentro de Configurações ou, nos que abrem fora (e os que mudaram de lugar), a tela deles. */
export function destinoNaColuna(c: Pick<CartaoDeConfiguracao, 'id' | 'href' | 'lugar'>): string {
  return !c.lugar && ehItemEmbutido(c.id) ? caminhoDoItem(c.id) : c.href;
}

/** O que abre em `/treinador/configuracoes` sem item, na tela larga: o primeiro que abre dentro (Meus dados). */
export function primeiroItemDentro(visiveis: readonly CartaoDeConfiguracao[]): CartaoDeConfiguracao | null {
  return visiveis.find(abreDentro) ?? null;
}
