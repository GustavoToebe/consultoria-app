import type { AcaoDoAgente, AcaoSensivel, AlteracaoDoAgente, CategoriaDaPreferencia, ConversaDoAgente, PreferenciaDoAgente, PublicacaoDoAgente, RespostaDoAgente, ResumoDaConversa, SaldoDoAgente, SituacaoDaAcao, TipoPlano, TomDoAgente } from '../api/tipos';
import { BOTOES_DO_OVER, GRUPOS_DO_OVER } from '../ajuda/conteudo';
import { dataSemAnoCorrente } from './periodoCurto';
import { inteiroComMilhar } from './formatos';
import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { diaEmBrasilia, horaEmBrasilia, tituloDoDia } from './resumoDeAuditoria';
import { semAcento } from './telas';

/**
 * Assistente de IA do treinador (`docs/planos/assistente-operacional-ia.md`, passo 4): regras puras do painel, dos créditos,
 * dos cartões de alteração e da identidade. Na tela só se fala em créditos; o assistente apoia o treinador, edita só
 * rascunho e nunca fala com o aluno.
 */

/** Só com a chave da plataforma ligada e a permissão do perfil; fora disso nada dele aparece nem é consultado. */
export const assistenteVisivel = (agenteHabilitado: boolean, pode: (codigo: string) => boolean): boolean => agenteHabilitado && pode('AGENTE_USAR');

// ---- Créditos ----

/** Do que resta (fração do total): verde da metade para cima, vermelho abaixo de um quinto, amarelo no meio. */
const FRACAO_DE_SUCESSO = 0.5;
const FRACAO_DE_ATENCAO = 0.2;

export interface TextosDosCreditos {
  tom: 'sucesso' | 'atencao' | 'perigo';
  /** Quanto resta do total, de 0 a 1: o arco do anel e a barra do detalhe. */
  fracao: number;
  /** Só o que resta, no nome do anel: "999". */
  numero: string;
  /** Quanto isso é do total: "99% disponível". */
  resumo: string;
  detalhe: string;
}

export function creditosParaTela(s: SaldoDoAgente, hoje: string): TextosDosCreditos {
  const base = s.franquiaMensal + s.saldoAvulso;
  const resta = Math.max(0, s.disponivelTotal);
  // A conta é daqui, para baixo: o percentual da API arredonda, e 999 de 1.000 virava "100% disponível".
  const fracao = base > 0 ? Math.min(1, resta / base) : 0;
  const percentual = base > 0 ? Math.min(100, Math.floor((resta * 100) / base)) : 0;
  const renova = `Renova em ${dataSemAnoCorrente(s.renovaEm, hoje)}`;
  return {
    tom: fracao >= FRACAO_DE_SUCESSO ? 'sucesso' : fracao >= FRACAO_DE_ATENCAO ? 'atencao' : 'perigo',
    fracao,
    numero: inteiroComMilhar(resta),
    resumo: resta === 0 ? 'Sem créditos' : percentual === 0 ? 'Menos de 1% disponível' : `${percentual}% disponível`,
    detalhe: base <= 0
      ? 'A consultoria ainda não tem créditos do assistente'
      : `${inteiroComMilhar(resta)} de ${inteiroComMilhar(base)}${s.franquiaMensal > 0 ? ` · ${renova}` : ''}`,
  };
}

/** O saldo depois de uma resposta: ela traz o que sobrou, não a franquia nem a renovação. */
export const saldoDepoisDaResposta = (s: SaldoDoAgente, c: RespostaDoAgente['creditos']): SaldoDoAgente => ({
  ...s, disponivelMensal: c.disponivelMensal, saldoAvulso: c.saldoAvulso, disponivelTotal: c.disponivelTotal, percentualDisponivel: c.percentualDisponivel,
  usadosNoCiclo: Math.max(0, s.franquiaMensal - c.disponivelMensal),
});

// ---- Contexto (o aluno de quem se fala) ----

const TIPO_DA_ROTA: Readonly<Record<string, TipoPlano>> = { treinos: 'treino', dietas: 'dieta', mobilidades: 'mobilidade' };
/** Rotas de `/treinador/alunos/...` que não são a ficha de um aluno. */
const SEM_FICHA = ['novo', 'tags'];

/** De quem é a tela aberta: a ficha dá o aluno; a visualização e o editor de um plano dão o plano (o aluno sai dele). */
export function contextoDaRota(caminho: string): { alunoId: string } | { tipo: TipoPlano; planoId: string } | null {
  const ficha = /^\/treinador\/alunos\/([^/?]+)/.exec(caminho);
  if (ficha) return SEM_FICHA.includes(ficha[1]) ? null : { alunoId: ficha[1] };
  const plano = /^\/treinador\/(treinos|dietas|mobilidades)\/([^/?]+)/.exec(caminho);
  return plano ? { tipo: TIPO_DA_ROTA[plano[1]], planoId: plano[2] } : null;
}

export interface AlunoDoContexto {
  id: string;
  nome: string;
}

/**
 * O aluno de quem se fala. A conversa começada é a do aluno dela (nulo = geral), em qualquer tela: o servidor a fixou ao
 * criar, e outro aluno pede outra conversa. Antes dela, o da tela aberta e, sem ele, o escolhido na busca; quem a pessoa tirou
 * do contexto não volta até ela abrir outro aluno.
 */
export function alunoEmFoco(conversa: { aluno: AlunoDoContexto | null } | null, daTela: AlunoDoContexto | null, escolhido: AlunoDoContexto | null,
  dispensado: string | null): AlunoDoContexto | null {
  if (!conversa) return [daTela, escolhido].find((a) => a && a.id !== dispensado) ?? null;
  const dela = conversa.aluno;
  // Começada antes de o nome chegar: a tela dele, quando aberta, o completa.
  return dela?.nome === ALUNO_DA_CONVERSA && daTela?.id === dela.id ? daTela : dela;
}

/** O aluno como a conversa o guarda: "desta tela" deixa de valer quando a pessoa sai dela. */
export const alunoFixado = (a: AlunoDoContexto | null): AlunoDoContexto | null =>
  a?.nome === ALUNO_DESTA_TELA ? { id: a.id, nome: ALUNO_DA_CONVERSA } : a;

// ---- Conversa ----

export interface MensagemNaTela {
  id: string;
  papel: 'USUARIO' | 'ASSISTENTE';
  texto: string;
  etapas: string[];
  alteracoes: AlteracaoDoAgente[];
  publicacoes: PublicacaoDoAgente[];
  /** Planos desta mensagem que a pessoa publicou pelo clique num cartão. */
  publicados?: readonly string[];
  acoes: AcaoNaTela[];
  preferencia: { id: string; texto: string; desfeita: boolean } | null;
  /** O aluno que ia com o pedido: o nome dele na resposta vira o caminho da ficha. */
  aluno?: AlunoDoContexto | null;
}

export const TEXTO_MAXIMO_DO_PEDIDO = 2000;
/** O que se mostra quando o servidor guardou o turno mas o assistente não chegou a responder. */
export const SEM_RESPOSTA = 'O assistente não chegou a responder este pedido.';
/** O servidor esconde (`oculta`) o que o acesso de agora não permite mais: vem sem texto e sem título. */
export const RESPOSTA_OCULTA = 'Esta resposta não está mais disponível para o seu acesso.';
export const PEDIDO_OCULTO = 'Este pedido não está mais disponível para o seu acesso.';
export const CONVERSA_INDISPONIVEL = 'Conversa indisponível';
export const tituloDaConversa = (c: Pick<ResumoDaConversa, 'titulo' | 'oculta'>): string => (c.oculta || !c.titulo ? CONVERSA_INDISPONIVEL : c.titulo);

type MensagemGuardada = ConversaDoAgente['mensagens'][number];
/** Resposta que o servidor ainda não escreveu; a oculta também vem em branco e não conta. */
export const respostaEmBranco = (m: MensagemGuardada | undefined): boolean => m?.papel === 'ASSISTENTE' && !m.oculta && !m.texto?.trim();
function textoDaMensagem(m: MensagemGuardada): string {
  if (m.oculta) return m.papel === 'ASSISTENTE' ? RESPOSTA_OCULTA : PEDIDO_OCULTO;
  return respostaEmBranco(m) ? SEM_RESPOSTA : m.texto ?? '';
}

/** O par pedido e resposta que entra na conversa depois de um envio. */
export function trocaDaResposta(texto: string, r: RespostaDoAgente, aluno: AlunoDoContexto | null = null): MensagemNaTela[] {
  return [
    { id: `pedido:${r.mensagemId}`, papel: 'USUARIO', texto, etapas: [], alteracoes: [], publicacoes: [], acoes: [], preferencia: null },
    { id: r.mensagemId, papel: 'ASSISTENTE', texto: r.resposta, etapas: r.etapas, alteracoes: r.alteracoes, publicacoes: r.publicacoes, acoes: r.acoes, preferencia: r.preferenciaSalva ? { ...r.preferenciaSalva, desfeita: false } : null, aluno },
  ];
}

/**
 * A conversa lida do servidor (a rede caiu no meio do envio, ou ela foi reaberta em Conversas): ela não traz as etapas nem a
 * preferência, então mantém as que já estavam. `aluno`: o da conversa reaberta.
 */
export function conversaRelida(c: ConversaDoAgente, antes: readonly MensagemNaTela[], aluno: AlunoDoContexto | null = null): MensagemNaTela[] {
  return c.mensagens.map((m) => {
    // O que já estava na tela de uma mensagem agora oculta (etapas, preferência) sai junto.
    const tinha = m.oculta ? undefined : antes.find((a) => a.id === m.id);
    return { id: m.id, papel: m.papel, texto: textoDaMensagem(m), etapas: tinha?.etapas ?? [],
      alteracoes: m.alteracoes, publicacoes: m.publicacoes, publicados: tinha?.publicados,
      acoes: m.acoes.map((a) => ({ ...a, cobrancaId: tinha?.acoes.find((x) => x.id === a.id)?.cobrancaId })), preferencia: tinha?.preferencia ?? null, aluno: tinha?.aluno ?? aluno };
  });
}

/** O pedido que ficou sem confirmação chegou ao servidor? (o último pedido da conversa é ele) */
export const pedidoChegou = (c: ConversaDoAgente, texto: string): boolean =>
  c.mensagens.filter((m) => m.papel === 'USUARIO').at(-1)?.texto?.trim() === texto.trim();

/** O servidor responde ou desiste em até 90 s; antes disso, resposta em branco é resposta em andamento. */
export const PRAZO_DO_SERVIDOR = 100_000;
/** A última resposta ainda está em branco e o prazo não passou: recarregar a página e reabrir a conversa cai aqui. */
export function respostaPendente(c: ConversaDoAgente, agora = Date.now()): boolean {
  const ultima = c.mensagens.at(-1);
  return respostaEmBranco(ultima) && agora - Date.parse(ultima!.criadoEm) < PRAZO_DO_SERVIDOR;
}

/** "Hoje, 14:05" ou "21/12/2026, 09:10", de Brasília. */
export function quandoDaConversa(instante: string, hoje: string): string {
  const dia = diaEmBrasilia(instante);
  return dia ? `${tituloDoDia(dia, hoje)}, ${horaEmBrasilia(instante)}` : '—';
}

const ETAPA_DA_PREFERENCIA = 'Guardou uma preferência da consultoria';

export type LinhaDaMudanca = { antes: string; depois: string } | { texto: string };

/** "Trocou Supino reto por Supino inclinado" vira antes e depois; o que não der para partir sem dúvida fica como frase. */
export function lerMudanca(frase: string): LinhaDaMudanca {
  const m = /^Trocou (.+) por (.+)$/.exec(frase);
  // "Trocou Desenvolvimento por trás por Arnold": com mais de um " por " não dá para saber onde o nome acaba.
  return m && frase.split(' por ').length === 2 ? { antes: m[1], depois: m[2] } : { texto: frase };
}

/**
 * As linhas do cartão de cada alteração. As etapas têm os nomes ("Trocou X por Y") e as descrições não, mas a API não diz de
 * qual plano é cada etapa: só com uma alteração na mensagem e a mesma contagem elas são dela com certeza.
 */
export function linhasDaAlteracao(m: Pick<MensagemNaTela, 'etapas' | 'alteracoes'>, a: AlteracaoDoAgente): LinhaDaMudanca[] {
  return (etapasSaoDoCartao(m) ? etapasSemPreferencia(m) : a.descricoes).map(lerMudanca);
}
const etapasSemPreferencia = (m: Pick<MensagemNaTela, 'etapas'>) => m.etapas.filter((e) => e !== ETAPA_DA_PREFERENCIA);
const etapasSaoDoCartao = (m: Pick<MensagemNaTela, 'etapas' | 'alteracoes'>) =>
  m.alteracoes.length === 1 && etapasSemPreferencia(m).length === m.alteracoes[0].descricoes.length;

/** O que ele fez e nenhum cartão mostra (pasta criada, tags, observação, ou mudanças em mais de um plano): vira lista na resposta. */
export const passosForaDosCartoes = (m: Pick<MensagemNaTela, 'etapas' | 'alteracoes'>): string[] => (etapasSaoDoCartao(m) ? [] : m.etapas);

// ---- Publicar ----

/** `nada`: o plano não tem mais rascunho para publicar (já publicado noutro lugar, arquivado ou removido). */
export type SituacaoDaPublicacao = 'publicado' | 'aPublicar' | 'nada';
export const situacaoDaPublicacao = (m: Pick<MensagemNaTela, 'publicados'>, p: { planoId: string; aPublicar: boolean }): SituacaoDaPublicacao =>
  m.publicados?.includes(p.planoId) ? 'publicado' : p.aPublicar ? 'aPublicar' : 'nada';

/** A pessoa publicou o plano por um cartão: todos os cartões dele até aqui mostram "Publicado"; os que vierem depois, não. */
export const comPlanoPublicado = (mensagens: readonly MensagemNaTela[], planoId: string): MensagemNaTela[] =>
  mensagens.map((m) => ([...m.alteracoes, ...m.publicacoes].some((x) => x.planoId === planoId) ? { ...m, publicados: [...(m.publicados ?? []), planoId] } : m));

/** O plano foi excluído por uma ação confirmada: os cartões dele ficam como na conversa reaberta, sem nada a publicar. */
export const semOPlano = (mensagens: readonly MensagemNaTela[], planoId: string): MensagemNaTela[] => {
  const encerrar = <T extends { planoId: string; aPublicar: boolean }>(x: T): T => (x.planoId === planoId ? { ...x, aPublicar: false } : x);
  return mensagens.map((m) => ({ ...m, alteracoes: m.alteracoes.map(encerrar), publicacoes: m.publicacoes.map(encerrar) }));
};

export const MOTIVO_NAO_DESFAZ = 'O plano mudou depois desta alteração.';

/** Só a última alteração de cada plano dá para desfazer: depois de outra (mesmo desfeita) a versão do plano já não é a dela. */
export function podeDesfazer(mensagens: readonly Pick<MensagemNaTela, 'alteracoes'>[], a: AlteracaoDoAgente): boolean {
  if (a.desfeita) return false;
  return mensagens.flatMap((m) => m.alteracoes).filter((x) => x.planoId === a.planoId && x.tipo === a.tipo).at(-1)?.id === a.id;
}

export const tipoDoPlano = (a: Pick<AlteracaoDoAgente, 'tipo'>): 'treino' | 'dieta' => (a.tipo === 'TREINO' ? 'treino' : 'dieta');

// ---- Tela inicial: grupos de pedidos prontos ----

/** Enquanto o nome não chega, o aluno do contexto se chama assim; no pedido vira "deste aluno". */
export const ALUNO_DESTA_TELA = 'Aluno desta tela';
export const ALUNO_DA_CONVERSA = 'Aluno da conversa';
/** "de Ana Souza", para o fim dos pedidos. */
const deQuem = (nome: string): string => ([ALUNO_DESTA_TELA, ALUNO_DA_CONVERSA].includes(nome) ? 'deste aluno' : `de ${nome}`);

export type ChaveDoGrupo = keyof typeof GRUPOS_DO_OVER;

export interface PedidoPronto {
  rotulo: string;
  /** O perfil precisa de todas; pedido de aluno exige também `ALUNO_LER`. */
  exige: readonly string[];
  /** `false`: não fala de aluno nenhum, e vai para o campo sem escolher um. */
  deAluno: boolean;
  /** A frase inteira que vai para o campo. */
  texto: (nomeDoAluno: string) => string;
}

export interface GrupoDePedidos {
  chave: ChaveDoGrupo;
  titulo: string;
  frase: string;
  pedidos: PedidoPronto[];
}

const doAluno = (rotulo: string, exige: readonly string[], frase: (de: string) => string): PedidoPronto =>
  ({ rotulo, exige, deAluno: true, texto: (nome) => frase(deQuem(nome)) });
const semAluno = (rotulo: string, exige: readonly string[], frase: string): PedidoPronto => ({ rotulo, exige, deAluno: false, texto: () => frase });

/**
 * O que o Over sabe fazer hoje, e ele só consulta: nenhum pedido daqui pede alteração (as ferramentas do pacote `agente` da API), com a permissão que cada uma confere. Ferramenta
 * nova dele = uma linha aqui; o título e a frase do grupo moram em `ajuda/conteudo.ts`, porque a Ajuda diz o mesmo. Na
 * ordem de importância: a tela mostra os `PEDIDOS_POR_GRUPO` primeiros que o perfil pode.
 */
const PEDIDOS: Readonly<Record<ChaveDoGrupo, readonly PedidoPronto[]>> = {
  treino: [
    doAluno('Resumir o treino', ['TREINO_LER'], (de) => `Resuma o treino ${de}`),
    doAluno('Revisar o rascunho', ['TREINO_LER'], (de) => `Revise o rascunho do treino ${de} e aponte o que falta ou se repete`),
  ],
  dieta: [
    doAluno('Resumir a dieta', ['DIETA_LER'], (de) => `Resuma a dieta ${de}`),
    doAluno('Revisar o rascunho', ['DIETA_LER'], (de) => `Revise o rascunho da dieta ${de} e aponte o que falta ou se repete`),
  ],
  biblioteca: [
    semAluno('Procurar um exercício', ['BIBLIOTECA_LER'], 'Quais exercícios da biblioteca têm remada no nome?'),
    semAluno('Ver os macros de um alimento', ['BIBLIOTECA_LER'], 'Quais são os macros do arroz branco cozido?'),
  ],
  duvidas: [
    semAluno('Saber como fazer', [], 'Como eu publico um treino?'),
    semAluno('Achar onde fica', [], 'Onde eu cadastro um exercício na biblioteca?'),
    semAluno('Saber o que o aluno vê', [], 'O que o aluno vê quando eu publico um treino?'),
  ],
};
const PEDIDOS_POR_GRUPO = 3;

/**
 * Os grupos da conversa vazia: só o que o perfil pode (grupo sem pedido some) e, no editor de um treino ou de uma dieta, o
 * grupo daquele plano primeiro. O aluno não muda a lista: sem um no contexto, a tela pergunta de quem é antes de escrever.
 */
export function gruposDePedidos(plano: TipoPlano | null, pode: (codigo: string) => boolean): GrupoDePedidos[] {
  const grupos = (Object.keys(PEDIDOS) as ChaveDoGrupo[]).map((chave) => ({
    chave, ...GRUPOS_DO_OVER[chave],
    pedidos: PEDIDOS[chave].filter((p) => p.exige.every(pode) && (!p.deAluno || pode('ALUNO_LER'))).slice(0, PEDIDOS_POR_GRUPO),
  })).filter((g) => g.pedidos.length > 0);
  return [...grupos.filter((g) => g.chave === plano), ...grupos.filter((g) => g.chave !== plano)];
}

// ---- Guia "Como usar" ----

export type BotaoDoGuia = keyof typeof BOTOES_DO_OVER;
/** Só o que existe na conversa deste tamanho: no celular não há Expandir, e quem fecha é o X da folha. */
export const botoesDoGuia = (modo: ModoDaConversa, temTamanho: boolean, expandida: boolean): BotaoDoGuia[] => [
  'creditos', 'novaConversa', 'mais',
  ...(temTamanho ? [expandida ? 'recolher' as const : 'expandir' as const] : []),
  modo === 'folha' ? 'fechar' : 'minimizar',
  'contexto', 'enviar',
];

// ---- Onde a conversa abre ----

/** Largura da janela a partir da qual a conversa expandida fica ao lado do conteúdo; abaixo disso é a folha lateral. */
export const JANELA_DO_PAINEL_AO_LADO = 1280;
/** Mais baixa que isto, a janela flutuante não deixa espaço para ler. */
const ALTURA_DA_FLUTUANTE = 500;

/** `folha` cobre a tela (celular inteiro, lateral no tablet); `flutuante` abre junto do balão; `coluna` fica presa à direita. */
export type ModoDaConversa = 'folha' | 'flutuante' | 'coluna';
export function modoDaConversa(janela: { largura: number; altura: number }, expandida: boolean): ModoDaConversa {
  if (janela.largura < LARGURA_MENU_LATERAL) return 'folha';
  if (expandida) return janela.largura >= JANELA_DO_PAINEL_AO_LADO ? 'coluna' : 'folha';
  return janela.altura < ALTURA_DA_FLUTUANTE ? 'folha' : 'flutuante';
}

// ---- Identidade e preferências ----

/** O nome dele, igual para todas as consultorias. */
export const NOME_DO_AGENTE = 'Over';

export const TONS_DO_AGENTE: readonly { valor: TomDoAgente; rotulo: string; descricao: string }[] = [
  { valor: 'DIRETO', rotulo: 'Direto', descricao: 'Respostas curtas e objetivas.' },
  { valor: 'DETALHISTA', rotulo: 'Detalhista', descricao: 'Explica com mais detalhe, passo a passo.' },
  { valor: 'PARCEIRO', rotulo: 'Parceiro', descricao: 'Próximo e amigável, como um colega de equipe.' },
];

/** A mesma resposta em cada jeito, para a prévia das Configurações. Nada aqui é de aluno de verdade. */
export const EXEMPLO_DO_JEITO: Readonly<{ pedido: string; respostas: Readonly<Record<TomDoAgente, string>> }> = {
  pedido: 'Revise o treino A da Ana Exemplo',
  respostas: {
    DIRETO: 'Falta o descanso no supino reto. O resto está completo.',
    DETALHISTA: 'São 5 exercícios e 18 séries. No supino reto falta o descanso; os outros compostos usam 90 segundos. Nenhum exercício se repete no dia.',
    PARCEIRO: 'O treino está quase pronto! Só faltou o descanso do supino reto. Quer que eu olhe a dieta dela também?',
  },
};

export const CATEGORIAS_DA_PREFERENCIA: readonly { valor: CategoriaDaPreferencia; rotulo: string }[] = [
  { valor: 'TREINO', rotulo: 'Treino' },
  { valor: 'DIETA', rotulo: 'Dieta' },
  { valor: 'APELIDO', rotulo: 'Apelido' },
  { valor: 'ESTILO', rotulo: 'Estilo de resposta' },
];

/** Na lista vazia: o toque enche o formulário, e a pessoa ajusta e salva. */
export const EXEMPLOS_DE_PREFERENCIA: readonly { categoria: CategoriaDaPreferencia; texto: string }[] = [
  { categoria: 'TREINO', texto: '3 séries nos isolados' },
  { categoria: 'TREINO', texto: 'Descanso de 90 segundos nos compostos' },
  { categoria: 'DIETA', texto: 'Troque alimento só por outro do mesmo grupo' },
];

/** As regras da API: vê quem altera treino, dieta ou a marca; criar, editar e apagar é só de quem altera a marca e usa o assistente. */
export const podeVerPreferencias = (pode: (codigo: string) => boolean): boolean => ['TREINO_ALTERAR', 'DIETA_ALTERAR', 'MARCA_ALTERAR'].some((c) => pode(c));
export const podeAlterarPreferencias = (pode: (codigo: string) => boolean): boolean => pode('MARCA_ALTERAR') && pode('AGENTE_USAR');

export const PREFERENCIAS_MAXIMAS = 50;
/** Com mais que isto a lista ganha a busca. */
export const PREFERENCIAS_PARA_BUSCAR = 8;
/** Pelo texto ou pelo assunto, sem acento nem maiúscula. */
export const buscarPreferencias = (lista: readonly PreferenciaDoAgente[], busca: string): PreferenciaDoAgente[] =>
  lista.filter((p) => semAcento(`${p.texto} ${CATEGORIAS_DA_PREFERENCIA.find((c) => c.valor === p.categoria)?.rotulo ?? ''}`).includes(semAcento(busca)));
export const TEXTO_MAXIMO_DA_PREFERENCIA = 240;
export function erroDaPreferencia(texto: string): string | null {
  if (!texto.trim()) return 'Escreva a preferência.';
  return texto.trim().length > TEXTO_MAXIMO_DA_PREFERENCIA ? `Use até ${TEXTO_MAXIMO_DA_PREFERENCIA} caracteres (o texto tem ${texto.trim().length}).` : null;
}

// ---- Falhas do envio ----

export type FalhaDoEnvio =
  /** A chave foi desligada no meio do uso: o painel fecha e some, sem erro. */
  | { tipo: 'desligado' }
  /** A rede caiu depois de o pedido sair: ele pode ter sido atendido, então não se repete; relê a conversa. */
  | { tipo: 'incerto' }
  /** `repetir`: o mesmo pedido pode dar certo daqui a pouco. */
  | { tipo: 'erro'; mensagem: string; repetir: boolean };

/** O que fazer com o erro de um envio. `mensagem` é o texto da API, usado quando não há um melhor aqui. */
export function falhaDoEnvio(e: { status: number; codigo?: string | null }, mensagem: string): FalhaDoEnvio {
  if (e.codigo === 'AGENTE_INDISPONIVEL') return { tipo: 'desligado' };
  if (e.codigo === 'AGENTE_PROVEDOR_INDISPONIVEL') return { tipo: 'erro', mensagem: 'O serviço de IA está fora do ar agora. Espere alguns minutos.', repetir: true };
  if (e.codigo === 'CREDITOS_IA_ESGOTADOS') return { tipo: 'erro', mensagem: 'Os créditos do assistente acabaram.', repetir: false };
  if (e.status === 0 || (e.status >= 502 && !e.codigo)) return { tipo: 'incerto' };
  if (e.status === 404) return { tipo: 'erro', mensagem: 'Esta conversa ou o aluno não está mais disponível. Comece uma conversa nova.', repetir: false };
  // `AGENTE_EM_ANDAMENTO` (outro turno rodando): fica a frase do servidor, e dá para repetir daqui a pouco.
  return { tipo: 'erro', mensagem, repetir: e.status >= 500 || e.status === 429 || e.codigo === 'AGENTE_EM_ANDAMENTO' };
}

// ---- Ações sensíveis (dinheiro, exclusão, acesso): duas confirmações, uma requisição ----

/** `cobrancaId`: a cobrança que a ação mudou por aqui, para reler e mostrar o que ficou gravado. */
export interface AcaoNaTela extends AcaoDoAgente {
  cobrancaId?: string;
}

/** `INCERTA`: o prazo acabou e o servidor ainda não sabe o fim (o processo pode ter caído no meio). */
export type SituacaoNaTela = SituacaoDaAcao | 'INCERTA';
const ABERTAS: readonly SituacaoDaAcao[] = ['PROPOSTA', 'CONFIRMADA', 'LIBERADA'];

/** A situação de agora: a que veio do servidor envelhece na tela. Quem decide continua sendo ele, a cada confirmação. */
export function situacaoNaTela(a: Pick<AcaoDoAgente, 'situacao' | 'expiraEm'>, agora: number): SituacaoNaTela {
  if (agora < Date.parse(a.expiraEm)) return a.situacao;
  if (a.situacao === 'EXECUTANDO') return 'INCERTA';
  return ABERTAS.includes(a.situacao) ? 'EXPIRADA' : a.situacao;
}

export const TEXTOS_DA_SITUACAO: Readonly<Record<SituacaoNaTela, { selo: string; tom: 'neutro' | 'atencao' | 'perigo' | 'sucesso'; texto: string | null }>> = {
  PROPOSTA: { selo: 'Falta confirmar', tom: 'atencao', texto: null },
  CONFIRMADA: { selo: 'Falta confirmar', tom: 'atencao', texto: null },
  LIBERADA: { selo: 'Não saiu', tom: 'atencao', texto: 'Você confirmou, mas o pedido não saiu e nada mudou. Recuse este cartão e peça de novo ao assistente.' },
  EXECUTANDO: { selo: 'Sem resposta', tom: 'atencao', texto: 'O pedido saiu e o resultado ainda não chegou. Não faça de novo: confira a situação.' },
  INCERTA: { selo: 'Confira', tom: 'atencao', texto: 'Não sabemos se foi feito. Confira antes de pedir de novo.' },
  EXECUTADA: { selo: 'Feito', tom: 'sucesso', texto: null },
  FALHOU: { selo: 'Não foi feito', tom: 'perigo', texto: 'Se ainda precisar, peça de novo ao assistente.' },
  RECUSADA: { selo: 'Recusada', tom: 'neutro', texto: 'Nada mudou.' },
  EXPIRADA: { selo: 'Venceu', tom: 'neutro', texto: 'O prazo para confirmar acabou e nada mudou. Se ainda precisar, peça de novo ao assistente.' },
};

export const TEXTOS_DA_ACAO: Readonly<Record<AcaoSensivel, { pergunta: string; confirmar: string; feito: string; perigo: boolean }>> = {
  COBRANCA_VENCIMENTO: { pergunta: 'Mudar o vencimento?', confirmar: 'Mudar vencimento', feito: 'Vencimento alterado.', perigo: false },
  COBRANCA_PAGAMENTO: { pergunta: 'Registrar o pagamento?', confirmar: 'Registrar pagamento', feito: 'Pagamento registrado.', perigo: false },
  TREINO_EXCLUIR: { pergunta: 'Excluir o treino?', confirmar: 'Excluir treino', feito: 'Treino excluído.', perigo: true },
  DIETA_EXCLUIR: { pergunta: 'Excluir a dieta?', confirmar: 'Excluir dieta', feito: 'Dieta excluída.', perigo: true },
  ACESSO_DESATIVAR: { pergunta: 'Desativar o acesso do aluno?', confirmar: 'Desativar acesso', feito: 'Acesso desativado.', perigo: true },
  ACESSO_REATIVAR: { pergunta: 'Reativar o acesso do aluno?', confirmar: 'Reativar acesso', feito: 'Acesso reativado.', perigo: false },
};

/** O nome do aluno abre o alvo ("Ana Souza · treino "Ciclo 1""). */
export const nomeNoAlvo = (alvo: string): string => alvo.split(' · ')[0];
/** Sem acento nem maiúscula, como o servidor, que confere de novo. */
export const nomeDigitadoConfere = (alvo: string, digitado: string): boolean =>
  digitado.trim() !== '' && semAcento(alvo).startsWith(`${semAcento(digitado)} · `);

/** A cobrança ou o plano da rota comum ("/cobrancas/{id}/vencimento", "/planos-treino/{id}?versao=3"). */
export const alvoDoCaminho = (caminho: string): string | null => /^\/(?:cobrancas|planos-treino|planos-dieta)\/([^/?]+)/.exec(caminho)?.[1] ?? null;

/**
 * A requisição da ação falhou: foi recusada (nada mudou) ou não dá para saber? Queda da rede, prazo e 5xx podem ter vindo
 * depois de o servidor fazer; confirmação já usada quer dizer que outro pedido passou. Na dúvida, nunca "não foi feito".
 */
export const acaoFoiRecusada = (e: { status: number; codigo?: string | null }): boolean =>
  e.codigo === 'AGENTE_INDISPONIVEL' || (e.status >= 400 && e.status < 500 && e.codigo !== 'PROPOSTA_JA_USADA');
