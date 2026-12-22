import type { AlteracaoDoAgente, CategoriaDaPreferencia, ConversaDoAgente, EstiloDoAgente, IdentidadeDoAgente, PreferenciaDoAgente, RespostaDoAgente, SaldoDoAgente, TipoPlano, TomDoAgente } from '../api/tipos';
import { dataSemAnoCorrente } from './periodoCurto';
import { inteiroComMilhar } from './formatos';
import { semAcento } from './telas';

/**
 * Assistente de IA do treinador (`docs/planos/assistente-operacional-ia.md`, passo 4): regras puras do painel, dos créditos,
 * dos cartões de alteração e da identidade. Na tela só se fala em créditos; o assistente apoia o treinador, edita só
 * rascunho e nunca fala com o aluno.
 */

/** Só com a chave da plataforma ligada e a permissão do perfil; fora disso nada dele aparece nem é consultado. */
export const assistenteVisivel = (agenteHabilitado: boolean, pode: (codigo: string) => boolean): boolean => agenteHabilitado && pode('AGENTE_USAR');

// ---- Créditos ----

/** Abaixo ou igual a isto o anel vira atenção. */
const PERCENTUAL_DE_ATENCAO = 25;

export interface TextosDosCreditos {
  tom: 'sucesso' | 'atencao' | 'perigo';
  /** 0 a 1. */
  proporcao: number;
  resumo: string;
  detalhe: string;
  esgotado: boolean;
}

export function creditosParaTela(s: SaldoDoAgente, hoje: string): TextosDosCreditos {
  const base = s.franquiaMensal + s.saldoAvulso;
  const esgotado = s.disponivelTotal <= 0;
  const percentual = esgotado ? 0 : s.percentualDisponivel;
  const renova = `Renova em ${dataSemAnoCorrente(s.renovaEm, hoje)}`;
  return {
    tom: esgotado ? 'perigo' : percentual <= PERCENTUAL_DE_ATENCAO ? 'atencao' : 'sucesso',
    proporcao: percentual / 100,
    // 1 de 1.000 arredonda para 0%: ainda há crédito, então não se diz "0% disponível".
    resumo: esgotado ? 'Sem créditos' : percentual === 0 ? 'Menos de 1% disponível' : `${percentual}% disponível`,
    detalhe: base <= 0
      ? 'A consultoria ainda não tem créditos do assistente'
      : `${inteiroComMilhar(s.disponivelTotal)} de ${inteiroComMilhar(base)} ${base === 1 ? 'crédito' : 'créditos'}${s.franquiaMensal > 0 ? ` · ${renova}` : ''}`,
    esgotado,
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
  preferencia: { id: string; texto: string; desfeita: boolean } | null;
}

export const TEXTO_MAXIMO_DO_PEDIDO = 2000;
/** O que se mostra quando o servidor guardou o turno mas o assistente não chegou a responder. */
export const SEM_RESPOSTA = 'O assistente não chegou a responder este pedido.';

/** O par pedido e resposta que entra na conversa depois de um envio. */
export function trocaDaResposta(texto: string, r: RespostaDoAgente): MensagemNaTela[] {
  return [
    { id: `pedido:${r.mensagemId}`, papel: 'USUARIO', texto, etapas: [], alteracoes: [], preferencia: null },
    { id: r.mensagemId, papel: 'ASSISTENTE', texto: r.resposta, etapas: r.etapas, alteracoes: r.alteracoes, preferencia: r.preferenciaSalva ? { ...r.preferenciaSalva, desfeita: false } : null },
  ];
}

/** A conversa relida do servidor (a rede caiu no meio do envio): ela não traz as etapas nem a preferência, então mantém as que já estavam. */
export function conversaRelida(c: ConversaDoAgente, antes: readonly MensagemNaTela[]): MensagemNaTela[] {
  return c.mensagens.map((m) => {
    const tinha = antes.find((a) => a.id === m.id);
    return { id: m.id, papel: m.papel, texto: m.papel === 'ASSISTENTE' && !m.texto.trim() ? SEM_RESPOSTA : m.texto, etapas: tinha?.etapas ?? [], alteracoes: m.alteracoes, preferencia: tinha?.preferencia ?? null };
  });
}

/** O pedido que ficou sem confirmação chegou ao servidor? (o último pedido da conversa é ele) */
export const pedidoChegou = (c: ConversaDoAgente, texto: string): boolean =>
  c.mensagens.filter((m) => m.papel === 'USUARIO').at(-1)?.texto.trim() === texto.trim();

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
  const etapas = m.etapas.filter((e) => e !== ETAPA_DA_PREFERENCIA);
  return (m.alteracoes.length === 1 && etapas.length === a.descricoes.length ? etapas : a.descricoes).map(lerMudanca);
}

export const MOTIVO_NAO_DESFAZ = 'O plano mudou depois desta alteração.';

/** Só a última alteração de cada plano dá para desfazer: depois de outra (mesmo desfeita) a versão do plano já não é a dela. */
export function podeDesfazer(mensagens: readonly Pick<MensagemNaTela, 'alteracoes'>[], a: AlteracaoDoAgente): boolean {
  if (a.desfeita) return false;
  return mensagens.flatMap((m) => m.alteracoes).filter((x) => x.planoId === a.planoId && x.tipo === a.tipo).at(-1)?.id === a.id;
}

export const tipoDoPlano = (a: AlteracaoDoAgente): TipoPlano => (a.tipo === 'TREINO' ? 'treino' : 'dieta');

/** Pedidos prontos do começo da conversa: só o que as ferramentas dele fazem hoje e o perfil pode ver. */
export function sugestoes(aluno: AlunoDoContexto | null, pode: (codigo: string) => boolean): string[] {
  if (!aluno) return pode('BIBLIOTECA_LER') ? ['Quais exercícios de posterior de coxa há na biblioteca?'] : [];
  const nome = aluno.nome.trim().split(/\s+/)[0];
  return [
    pode('TREINO_LER') ? `Resuma o treino de ${nome}` : null,
    pode('TREINO_ALTERAR') ? 'Troque um exercício do treino por outro parecido' : null,
    pode('DIETA_LER') ? `Resuma a dieta de ${nome}` : null,
  ].filter((s): s is string => s !== null);
}

/** Largura da janela em que o painel fica ao lado do conteúdo; abaixo disso é a folha. */
export const JANELA_DO_PAINEL_AO_LADO = 1280;

// ---- Identidade e preferências ----

export const IDENTIDADE_PADRAO: IdentidadeDoAgente = { nome: 'Over', estiloAvatar: 'ORBE', tom: 'DIRETO', temAvatarProprio: false, versao: null };

export const NOME_MAXIMO_DO_AGENTE = 30;
/** O mesmo da API (`IdentidadeDoAgente`). */
export function erroDoNomeDoAgente(nome: string): string | null {
  const n = nome.trim();
  if (!n) return 'Dê um nome ao assistente.';
  if (n.length > NOME_MAXIMO_DO_AGENTE) return `Use até ${NOME_MAXIMO_DO_AGENTE} caracteres.`;
  return /^[\p{L}\p{N} .'-]+$/u.test(n) ? null : 'Use só letras, números, espaço, ponto, apóstrofo ou hífen.';
}

export const FORMAS_DO_AGENTE: readonly { valor: EstiloDoAgente; rotulo: string }[] = [
  { valor: 'ORBE', rotulo: 'Orbe' },
  { valor: 'PRISMA', rotulo: 'Prisma' },
  { valor: 'PULSO', rotulo: 'Pulso' },
  { valor: 'ESCUDO', rotulo: 'Escudo' },
  { valor: 'LOGO_CONSULTORIA', rotulo: 'Logo da consultoria' },
  { valor: 'AVATAR_PROPRIO', rotulo: 'Imagem própria' },
];

/** As formas que dá para escolher agora: a logo pede logo na Marca e a imagem própria, uma imagem enviada. */
export const formasDisponiveis = (temLogo: boolean, temImagem: boolean) =>
  FORMAS_DO_AGENTE.filter((f) => (f.valor !== 'LOGO_CONSULTORIA' || temLogo) && (f.valor !== 'AVATAR_PROPRIO' || temImagem));

export const TONS_DO_AGENTE: readonly { valor: TomDoAgente; rotulo: string; descricao: string }[] = [
  { valor: 'DIRETO', rotulo: 'Direto', descricao: 'Respostas curtas e objetivas.' },
  { valor: 'DETALHISTA', rotulo: 'Detalhista', descricao: 'Explica com mais detalhe, passo a passo.' },
  { valor: 'PARCEIRO', rotulo: 'Parceiro', descricao: 'Próximo e amigável, como um colega de equipe.' },
];

export const AVATAR_MAXIMO = 256 * 1024;
/** px, na largura e na altura. */
export const AVATAR_LADO_MAXIMO = 512;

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
  | { tipo: 'erro'; mensagem: string };

/** O que fazer com o erro de um envio. `mensagem` é o texto da API, usado quando não há um melhor aqui. */
export function falhaDoEnvio(e: { status: number; codigo?: string | null }, mensagem: string): FalhaDoEnvio {
  if (e.codigo === 'AGENTE_INDISPONIVEL') return { tipo: 'desligado' };
  if (e.codigo === 'AGENTE_PROVEDOR_INDISPONIVEL') return { tipo: 'erro', mensagem: 'O assistente não respondeu agora. Tente de novo em alguns minutos.' };
  if (e.codigo === 'CREDITOS_IA_ESGOTADOS') return { tipo: 'erro', mensagem: 'Os créditos do assistente acabaram.' };
  if (e.status === 0 || (e.status >= 502 && !e.codigo)) return { tipo: 'incerto' };
  if (e.status === 404) return { tipo: 'erro', mensagem: 'Esta conversa ou o aluno não está mais disponível. Comece uma conversa nova.' };
  return { tipo: 'erro', mensagem };
}
