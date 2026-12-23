import type { AlteracaoDoAgente, CategoriaDaPreferencia, ConversaDoAgente, IdentidadeDoAgente, PreferenciaDoAgente, PublicacaoDoAgente, RespostaDoAgente, SaldoDoAgente, TipoPlano, TomDoAgente } from '../api/tipos';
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

/** Abaixo disto (fração do total) o número vira atenção. */
const FRACAO_DE_ATENCAO = 0.1;

export interface TextosDosCreditos {
  tom: 'neutro' | 'atencao' | 'perigo';
  /** Só o que resta, no chip: "999". */
  numero: string;
  /** Quanto isso é do total: "99% disponível". */
  resumo: string;
  detalhe: string;
}

export function creditosParaTela(s: SaldoDoAgente, hoje: string): TextosDosCreditos {
  const base = s.franquiaMensal + s.saldoAvulso;
  const resta = Math.max(0, s.disponivelTotal);
  // A conta é daqui, para baixo: o percentual da API arredonda, e 999 de 1.000 virava "100% disponível".
  const percentual = base > 0 ? Math.min(100, Math.floor((resta / base) * 100)) : 0;
  const renova = `Renova em ${dataSemAnoCorrente(s.renovaEm, hoje)}`;
  return {
    tom: resta === 0 ? 'perigo' : resta < base * FRACAO_DE_ATENCAO ? 'atencao' : 'neutro',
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
 * O aluno que vai com o pedido: o da tela aberta e, sem ele, o da conversa (o servidor continua nele). Quem a pessoa tirou do
 * contexto não volta até ela abrir outro aluno.
 */
export const contextoDoPedido = (daTela: AlunoDoContexto | null, daConversa: AlunoDoContexto | null, dispensado: string | null): AlunoDoContexto | null =>
  [daTela, daConversa].find((a) => a && a.id !== dispensado) ?? null;

/** O servidor guarda o aluno na conversa e não o esquece: tirar esse aluno do contexto só com uma conversa nova. */
export const tirarPedeConversaNova = (alunoId: string, daConversa: AlunoDoContexto | null): boolean => daConversa?.id === alunoId;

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
  preferencia: { id: string; texto: string; desfeita: boolean } | null;
  /** O aluno que ia com o pedido: o nome dele na resposta vira o caminho da ficha. */
  aluno?: AlunoDoContexto | null;
}

export const TEXTO_MAXIMO_DO_PEDIDO = 2000;
/** O que se mostra quando o servidor guardou o turno mas o assistente não chegou a responder. */
export const SEM_RESPOSTA = 'O assistente não chegou a responder este pedido.';

/** O par pedido e resposta que entra na conversa depois de um envio. */
export function trocaDaResposta(texto: string, r: RespostaDoAgente, aluno: AlunoDoContexto | null = null): MensagemNaTela[] {
  return [
    { id: `pedido:${r.mensagemId}`, papel: 'USUARIO', texto, etapas: [], alteracoes: [], publicacoes: [], preferencia: null },
    { id: r.mensagemId, papel: 'ASSISTENTE', texto: r.resposta, etapas: r.etapas, alteracoes: r.alteracoes, publicacoes: r.publicacoes, preferencia: r.preferenciaSalva ? { ...r.preferenciaSalva, desfeita: false } : null, aluno },
  ];
}

/**
 * A conversa lida do servidor (a rede caiu no meio do envio, ou ela foi reaberta em Conversas): ela não traz as etapas nem a
 * preferência, então mantém as que já estavam. `aluno`: o da conversa reaberta.
 */
export function conversaRelida(c: ConversaDoAgente, antes: readonly MensagemNaTela[], aluno: AlunoDoContexto | null = null): MensagemNaTela[] {
  return c.mensagens.map((m) => {
    const tinha = antes.find((a) => a.id === m.id);
    return { id: m.id, papel: m.papel, texto: m.papel === 'ASSISTENTE' && !m.texto.trim() ? SEM_RESPOSTA : m.texto, etapas: tinha?.etapas ?? [], alteracoes: m.alteracoes, publicacoes: m.publicacoes, publicados: tinha?.publicados, preferencia: tinha?.preferencia ?? null, aluno: tinha?.aluno ?? aluno };
  });
}

/** O pedido que ficou sem confirmação chegou ao servidor? (o último pedido da conversa é ele) */
export const pedidoChegou = (c: ConversaDoAgente, texto: string): boolean =>
  c.mensagens.filter((m) => m.papel === 'USUARIO').at(-1)?.texto.trim() === texto.trim();

/** O servidor responde ou desiste em até 90 s; antes disso, resposta em branco é resposta em andamento. */
export const PRAZO_DO_SERVIDOR = 100_000;
/** A última resposta ainda está em branco e o prazo não passou: recarregar a página e reabrir a conversa cai aqui. */
export function respostaPendente(c: ConversaDoAgente, agora = Date.now()): boolean {
  const ultima = c.mensagens.at(-1);
  return ultima?.papel === 'ASSISTENTE' && !ultima.texto.trim() && agora - Date.parse(ultima.criadoEm) < PRAZO_DO_SERVIDOR;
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

export const MOTIVO_NAO_DESFAZ = 'O plano mudou depois desta alteração.';

/** Só a última alteração de cada plano dá para desfazer: depois de outra (mesmo desfeita) a versão do plano já não é a dela. */
export function podeDesfazer(mensagens: readonly Pick<MensagemNaTela, 'alteracoes'>[], a: AlteracaoDoAgente): boolean {
  if (a.desfeita) return false;
  return mensagens.flatMap((m) => m.alteracoes).filter((x) => x.planoId === a.planoId && x.tipo === a.tipo).at(-1)?.id === a.id;
}

export const tipoDoPlano = (a: Pick<AlteracaoDoAgente, 'tipo'>): 'treino' | 'dieta' => (a.tipo === 'TREINO' ? 'treino' : 'dieta');

export interface Sugestao {
  rotulo: string;
  /** O que vai para o campo; o que termina em espaço espera a pessoa completar. */
  pedido: string;
}

/**
 * Pedidos prontos da conversa vazia, pela tela aberta: só o que as ferramentas dele fazem hoje e o perfil pode. Ele acha o
 * aluno pelo nome e lê o rascunho dos planos; não sabe quem está sem treino publicado, então isso não se sugere.
 */
export function sugestoes(aluno: AlunoDoContexto | null, plano: TipoPlano | null, pode: (codigo: string) => boolean): Sugestao[] {
  const se = (codigo: string, rotulo: string, pedido: string) => (pode(codigo) ? [{ rotulo, pedido }] : []);
  if (!aluno) {
    return [
      ...(pode('ALUNO_LER') ? [
        ...se('TREINO_LER', 'Resumir o treino de um aluno', 'Resuma o treino de '),
        ...se('DIETA_LER', 'Resumir a dieta de um aluno', 'Resuma a dieta de '),
      ] : []),
      ...se('BIBLIOTECA_LER', 'Procurar um exercício na biblioteca', 'Quais exercícios da biblioteca têm no nome '),
      ...se('BIBLIOTECA_LER', 'Ver os macros de um alimento', 'Quais são os macros de '),
    ];
  }
  const treino = [
    ...se('TREINO_LER', 'Revisar o rascunho do treino', 'Revise o rascunho do treino e aponte o que falta ou se repete'),
    ...se('TREINO_ALTERAR', 'Trocar um exercício por outro parecido', 'Troque um exercício do treino por outro parecido: '),
    ...se('TREINO_ALTERAR', 'Ajustar as séries de um exercício', 'Ajuste as séries do exercício '),
  ];
  const dieta = [
    ...se('DIETA_LER', 'Revisar o rascunho da dieta', 'Revise o rascunho da dieta e aponte o que falta ou se repete'),
    ...se('DIETA_ALTERAR', 'Trocar um alimento por outro equivalente', 'Troque por um alimento equivalente: '),
    ...se('DIETA_ALTERAR', 'Ajustar a quantidade de um alimento', 'Ajuste a quantidade de '),
  ];
  if (plano === 'treino') return treino;
  if (plano === 'dieta') return dieta;
  return [...treino.slice(0, 2), ...dieta.slice(0, 2)];
}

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

export const IDENTIDADE_PADRAO: IdentidadeDoAgente = { nome: 'Over', estiloAvatar: 'ORBE', tom: 'DIRETO', temAvatarProprio: false, versao: null };

/** "o Over", mas "Ana": o artigo só no nome de fábrica (o que a consultoria deu não tem gênero conhecido). */
export const comArtigo = (nome: string): string => (nome === IDENTIDADE_PADRAO.nome ? `o ${nome}` : nome);

export const NOME_MAXIMO_DO_AGENTE = 30;
/** O mesmo da API (`IdentidadeDoAgente`). */
export function erroDoNomeDoAgente(nome: string): string | null {
  const n = nome.trim();
  if (!n) return 'Dê um nome ao assistente.';
  if (n.length > NOME_MAXIMO_DO_AGENTE) return `Use até ${NOME_MAXIMO_DO_AGENTE} caracteres.`;
  return /^[\p{L}\p{N} .'-]+$/u.test(n) ? null : 'Use só letras, números, espaço, ponto, apóstrofo ou hífen.';
}

export const TONS_DO_AGENTE: readonly { valor: TomDoAgente; rotulo: string; descricao: string }[] = [
  { valor: 'DIRETO', rotulo: 'Direto', descricao: 'Respostas curtas e objetivas.' },
  { valor: 'DETALHISTA', rotulo: 'Detalhista', descricao: 'Explica com mais detalhe, passo a passo.' },
  { valor: 'PARCEIRO', rotulo: 'Parceiro', descricao: 'Próximo e amigável, como um colega de equipe.' },
];

export const CATEGORIAS_DA_PREFERENCIA: readonly { valor: CategoriaDaPreferencia; rotulo: string }[] = [
  { valor: 'TREINO', rotulo: 'Treino' },
  { valor: 'DIETA', rotulo: 'Dieta' },
  { valor: 'APELIDO', rotulo: 'Apelido' },
  { valor: 'ESTILO', rotulo: 'Estilo de resposta' },
];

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
  return { tipo: 'erro', mensagem, repetir: e.status >= 500 || e.status === 429 };
}
