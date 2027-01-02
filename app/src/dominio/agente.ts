import type { AlunoResumo, AlunoSugerido, CitacaoDoAgente, CombinadoDoAgente, ConversaDoAgente, DestinoDoAgente, ForcaDoOver, MotivoDaAvaliacao, PropostaDoPlano, RespostaDoAgente, ResumoDaConversa, SaldoDoAgente, SituacaoDaProposta, TipoPlano, TomDoAgente } from '../api/tipos';
import { BOTOES_DO_OVER, GRUPOS_DO_OVER } from '../ajuda/conteudo';
import { dataSemAnoCorrente } from './periodoCurto';
import { semAcento } from './telas';
import { inteiroComMilhar } from './formatos';
import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { diaEmBrasilia, horaEmBrasilia, tituloDoDia } from './resumoDeAuditoria';

/**
 * Assistente de IA do treinador (`docs/planos/assistente-operacional-ia.md`, passo 4): regras puras do painel, dos créditos,
 * dos cartões de alteração e de proposta e da identidade. Na tela só se fala em créditos; o assistente apoia o treinador, só
 * propõe mudança no rascunho (quem aplica é a pessoa) e nunca fala com o aluno.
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
  /** "Restam 1.240 de 1.500 créditos". */
  restam: string;
  /** "Renovam em 01/01"; nulo sem franquia mensal. */
  renovam: string | null;
}

export function creditosParaTela(s: SaldoDoAgente): TextosDosCreditos {
  const base = s.franquiaMensal + s.saldoAvulso;
  const resta = Math.max(0, s.disponivelTotal);
  // A conta é daqui, para baixo: o percentual da API arredonda, e 999 de 1.000 virava "100% disponível".
  const fracao = base > 0 ? Math.min(1, resta / base) : 0;
  const percentual = base > 0 ? Math.min(100, Math.floor((resta * 100) / base)) : 0;
  const [, mes, dia] = s.renovaEm.split('-');
  return {
    tom: fracao >= FRACAO_DE_SUCESSO ? 'sucesso' : fracao >= FRACAO_DE_ATENCAO ? 'atencao' : 'perigo',
    fracao,
    numero: inteiroComMilhar(resta),
    resumo: resta === 0 ? 'Sem créditos' : percentual === 0 ? 'Menos de 1% disponível' : `${percentual}% disponível`,
    restam: base <= 0 ? 'A consultoria ainda não tem créditos do assistente' : `Restam ${inteiroComMilhar(resta)} de ${inteiroComMilhar(base)} créditos`,
    renovam: s.franquiaMensal > 0 ? `Renovam em ${dia}/${mes}` : null,
  };
}

/** "38 créditos", no balão da resposta. */
export const creditosDaResposta = (n: number): string => (n === 1 ? '1 crédito' : `${inteiroComMilhar(n)} créditos`);

/** O saldo depois de uma resposta: ela traz o que sobrou, não a franquia nem a renovação. */
export const saldoDepoisDaResposta = (s: SaldoDoAgente, c: RespostaDoAgente['creditos']): SaldoDoAgente => ({
  ...s, disponivelMensal: c.disponivelMensal, saldoAvulso: c.saldoAvulso, disponivelTotal: c.disponivelTotal, percentualDisponivel: c.percentualDisponivel,
  usadosNoCiclo: Math.max(0, s.franquiaMensal - c.disponivelMensal),
});

// ---- Força do Over ----

export const FORCAS_DO_OVER: readonly { valor: ForcaDoOver; rotulo: string; descricao: string; gasto: string }[] = [
  { valor: 'RAPIDO', rotulo: 'Rápido', descricao: 'Dúvidas, consultas e textos curtos', gasto: 'Gasta menos créditos' },
  { valor: 'EQUILIBRADO', rotulo: 'Equilibrado', descricao: 'Escolhe sozinho: leve na conversa, forte ao montar treino, dieta e post', gasto: 'Recomendado' },
  { valor: 'FORTE', rotulo: 'Forte', descricao: 'Casos difíceis: revisão completa e carrossel grande', gasto: 'Gasta bem mais créditos' },
];

export const rotuloDaForca = (forca: ForcaDoOver): string => FORCAS_DO_OVER.find((f) => f.valor === forca)!.rotulo;

/** O que dizer quando os créditos não dão: só quem não está no Rápido tem uma força menor para oferecer. A troca é sempre da pessoa. */
export const semCreditoNaForca = (forca: ForcaDoOver, saida = 'Escolha uma força menor ou peça menos páginas.'): string | null =>
  (forca === 'RAPIDO' ? null : `Os créditos não dão para o ${rotuloDaForca(forca)}. ${saida}`);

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
  /** As fontes dos números "[1]" do texto. */
  citacoes?: readonly CitacaoDoAgente[];
  proposta: PropostaDoPlano | null;
  /** O aluno que ia com o pedido: o nome dele na resposta vira o caminho da ficha. */
  aluno?: AlunoDoContexto | null;
  /** Continuar na conversa do aluno citado, levando o pedido (mais de um = a pessoa escolhe); só na resposta que acabou de chegar. */
  oferta?: { alunos: readonly AlunoSugerido[]; pedido: string };
  /** O botão da tela que faz o que ele não faz; também só na que acabou de chegar. */
  destino?: DestinoDoAgente;
  /** O que a resposta gastou. */
  creditos?: number;
  /** "Ajudou" ou "Não ajudou", quando a pessoa já avaliou. */
  ajudou?: boolean;
  /** O cartão "Guardar isso?", também só na resposta que acabou de chegar. Sem `situacao`, falta a pessoa decidir. */
  combinado?: CombinadoDoAgente & { situacao?: SituacaoDoCombinado };
}
export type SituacaoDoCombinado = 'GUARDADO' | 'DISPENSADO';

export const TEXTO_MAXIMO_DO_PEDIDO = 2000;
/** O que se mostra quando o servidor guardou o turno mas o assistente não chegou a responder. */
export const SEM_RESPOSTA = 'O assistente não chegou a responder este pedido.';
/** O servidor esconde (`oculta`) o que o acesso de agora não permite mais: vem sem texto e sem título. */
export const RESPOSTA_OCULTA = 'Esta resposta não está mais disponível para o seu acesso.';
export const PEDIDO_OCULTO = 'Este pedido não está mais disponível para o seu acesso.';
export const CONVERSA_INDISPONIVEL = 'Conversa indisponível';
/** Espelho do texto que a API grava quando a pessoa toca em Parar. */
export const TEXTO_PARADA = 'Você parou.';

// ---- Avaliação da resposta e envio repetido ----

export const MOTIVOS_DA_AVALIACAO: readonly { valor: MotivoDaAvaliacao; rotulo: string }[] = [
  { valor: 'ERROU_O_DADO', rotulo: 'Errou o dado' },
  { valor: 'NAO_ENTENDEU', rotulo: 'Não entendeu' },
  { valor: 'DEMOROU', rotulo: 'Demorou' },
  { valor: 'NAO_ERA_ISSO', rotulo: 'Não era isso' },
];
export const COMENTARIO_MAXIMO_DA_AVALIACAO = 500;
/** Só o que o assistente chegou a dizer se avalia. */
export const podeAvaliar = (m: Pick<MensagemNaTela, 'papel' | 'texto'>): boolean =>
  m.papel === 'ASSISTENTE' && ![SEM_RESPOSTA, RESPOSTA_OCULTA, TEXTO_PARADA].includes(m.texto);

export interface PedidoDoEnvio { conversaId: string; texto: string; pedidoId: string }
/** O mesmo texto na mesma conversa, ainda sem resposta, repete o id: a API devolve o que já fez, sem cobrar de novo. */
export const pedidoDoEnvio = (anterior: PedidoDoEnvio | null, conversaId: string, texto: string, novoId: () => string): PedidoDoEnvio =>
  anterior?.conversaId === conversaId && anterior.texto === texto ? anterior : { conversaId, texto, pedidoId: novoId() };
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
    { id: `pedido:${r.mensagemId}`, papel: 'USUARIO', texto, proposta: null },
    { id: r.mensagemId, papel: 'ASSISTENTE', texto: r.resposta, citacoes: r.citacoes, proposta: r.proposta, aluno, ...(r.alunosSugeridos?.length ? { oferta: { alunos: r.alunosSugeridos, pedido: texto } } : null),
      ...(r.destino ? { destino: r.destino } : null), ...(r.creditos.consumidos > 0 ? { creditos: r.creditos.consumidos } : null), ...(r.combinado ? { combinado: r.combinado } : null) },
  ];
}

/**
 * A conversa lida do servidor (a rede caiu no meio do envio, ou ela foi reaberta em Conversas): ela não traz o aluno de cada
 * mensagem, então mantém o que já estava. `aluno`: o da conversa reaberta.
 */
export function conversaRelida(c: ConversaDoAgente, antes: readonly MensagemNaTela[], aluno: AlunoDoContexto | null = null): MensagemNaTela[] {
  return c.mensagens.map((m) => {
    const vista = antes.find((a) => a.id === m.id);
    return { id: m.id, papel: m.papel, texto: textoDaMensagem(m), citacoes: m.citacoes, proposta: m.proposta, aluno: vista?.aluno ?? aluno, ...(vista?.oferta ? { oferta: vista.oferta } : null),
      ...(vista?.destino ? { destino: vista.destino } : null), ...(m.creditos ? { creditos: m.creditos } : null), ...(vista?.combinado ? { combinado: vista.combinado } : null), ...(m.ajudou != null ? { ajudou: m.ajudou } : null) };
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

// ---- Alunos com o mesmo nome ----

/** O que separa um do outro: o plano em uso, o último registro e o fim do telefone. */
export function distincaoDoAluno(a: Omit<AlunoSugerido, 'id' | 'nome'>, hoje: string): string {
  const telefone = a.telefone?.replace(/\D/g, '').slice(-4);
  return [
    a.planoAtivo && `Em uso: ${a.planoAtivo}`,
    a.ultimoRegistro && `Último registro em ${dataSemAnoCorrente(a.ultimoRegistro, hoje)}`,
    telefone && `Telefone com final ${telefone}`,
  ].filter(Boolean).join(' · ') || 'Sem treino em uso, registro ou telefone para mostrar';
}

/** Na lista da busca, só quem divide o nome com outro ganha a linha que o separa. shortcut: compara só os 30 da página; digitar o nome junta os iguais. */
export function distincoesDaLista(alunos: readonly Pick<AlunoResumo, 'id' | 'nome' | 'planoAtivo' | 'ultimoRegistro' | 'telefone'>[], hoje: string): ReadonlyMap<string, string> {
  const nome = (n: string) => semAcento(n).replace(/\s+/g, ' ');
  return new Map(alunos.filter((a) => alunos.some((b) => b.id !== a.id && nome(b.nome) === nome(a.nome)))
    .map((a) => [a.id, distincaoDoAluno({ planoAtivo: a.planoAtivo?.titulo ?? null, ultimoRegistro: a.ultimoRegistro, telefone: a.telefone ?? null }, hoje)]));
}

export const tipoDoPlano = (a: Pick<PropostaDoPlano, 'tipo'>): 'treino' | 'dieta' => (a.tipo === 'TREINO' ? 'treino' : 'dieta');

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
 * Os pedidos prontos, com a permissão que cada ferramenta do pacote `agente` da API confere. Nos grupos de mudar, o pedido vira proposta: nada muda sem a pessoa aplicar. Ferramenta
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
  mudarTreino: [
    doAluno('Trocar um exercício', ['TREINO_LER', 'TREINO_ALTERAR', 'BIBLIOTECA_LER'], (de) => `Quero trocar um exercício do treino ${de}. Mostre os exercícios e pergunte qual sai`),
    doAluno('Ajustar séries e repetições', ['TREINO_LER', 'TREINO_ALTERAR'], (de) => `Quero ajustar séries e repetições do treino ${de}. Pergunte o que mudar antes de propor`),
    doAluno('Montar um treino novo', ['TREINO_LER', 'TREINO_ALTERAR', 'BIBLIOTECA_LER'], (de) => `Monte um treino novo a partir do objetivo ${de} e pergunte o que faltar`),
  ],
  mudarDieta: [
    doAluno('Trocar um alimento', ['DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER'], (de) => `Quero trocar um alimento da dieta ${de}. Mostre as refeições e pergunte qual sai`),
    doAluno('Ajustar quantidades', ['DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER'], (de) => `Quero ajustar quantidades da dieta ${de}. Pergunte o que mudar antes de propor`),
    doAluno('Montar uma dieta nova', ['DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER'], (de) => `Monte uma dieta nova a partir do objetivo ${de} e pergunte o que faltar`),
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
const GRUPOS_DO_PLANO: Readonly<Record<TipoPlano, readonly ChaveDoGrupo[]>> = { treino: ['treino', 'mudarTreino'], dieta: ['dieta', 'mudarDieta'], mobilidade: [] };

/**
 * Os grupos da conversa vazia: só o que o perfil pode (grupo sem pedido some) e, no editor de um treino ou de uma dieta, o
 * grupos daquele plano primeiro. O aluno não muda a lista: sem um no contexto, a tela pergunta de quem é antes de escrever.
 */
export function gruposDePedidos(plano: TipoPlano | null, pode: (codigo: string) => boolean): GrupoDePedidos[] {
  const grupos = (Object.keys(PEDIDOS) as ChaveDoGrupo[]).map((chave) => ({
    chave, ...GRUPOS_DO_OVER[chave],
    pedidos: PEDIDOS[chave].filter((p) => p.exige.every(pode) && (!p.deAluno || pode('ALUNO_LER'))).slice(0, PEDIDOS_POR_GRUPO),
  })).filter((g) => g.pedidos.length > 0);
  const doPlano = plano ? GRUPOS_DO_PLANO[plano] : [];
  return [...grupos.filter((g) => doPlano.includes(g.chave)), ...grupos.filter((g) => !doPlano.includes(g.chave))];
}

/** Quem pode pedir mudança de treino ou de dieta: o guia explica a proposta só a essa pessoa. */
export const podePedirMudanca = (pode: (codigo: string) => boolean): boolean => gruposDePedidos(null, pode).some((g) => g.chave === 'mudarTreino' || g.chave === 'mudarDieta');

// ---- Guia "Como usar" ----

export type BotaoDoGuia = keyof typeof BOTOES_DO_OVER;
/** Só o que existe na conversa deste tamanho: no celular não há Expandir, e quem fecha é o X da folha. */
export const botoesDoGuia = (modo: ModoDaConversa, temTamanho: boolean, expandida: boolean): BotaoDoGuia[] => [
  'forca', modo === 'folha' ? 'fechar' : 'minimizar',
  'creditos', 'novaConversa', 'mais',
  ...(temTamanho ? [expandida ? 'recolher' as const : 'expandir' as const] : []),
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

// ---- Identidade e permissões ----

/** O nome dele, igual para todas as consultorias. */
export const NOME_DO_AGENTE = 'Over';

export const TONS_DO_AGENTE: readonly { valor: TomDoAgente; rotulo: string; descricao: string }[] = [
  { valor: 'DIRETO', rotulo: 'Direto', descricao: 'Respostas curtas e objetivas' },
  { valor: 'DETALHISTA', rotulo: 'Detalhista', descricao: 'Explica passo a passo' },
  { valor: 'PARCEIRO', rotulo: 'Parceiro', descricao: 'Próximo, como um colega de equipe' },
];

/** As regras da API para as fontes, os combinados e as sugestões: vê quem altera treino, dieta ou a marca; criar, editar e apagar é só de quem altera a marca e usa o assistente. */
export const podeVerPreferencias = (pode: (codigo: string) => boolean): boolean => ['TREINO_ALTERAR', 'DIETA_ALTERAR', 'MARCA_ALTERAR'].some((c) => pode(c));
export const podeAlterarPreferencias = (pode: (codigo: string) => boolean): boolean => pode('MARCA_ALTERAR') && pode('AGENTE_USAR');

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

// ---- Proposta de alteração no rascunho ----

/** A situação de agora: a que veio do servidor envelhece na tela. Quem decide continua sendo ele, ao confirmar. */
export const situacaoDaProposta = (p: Pick<PropostaDoPlano, 'situacao' | 'expiraEm'>, agora: number): SituacaoDaProposta =>
  p.situacao === 'ABERTA' && agora >= Date.parse(p.expiraEm) ? 'VENCIDA' : p.situacao;

export const TEXTOS_DA_PROPOSTA: Readonly<Record<SituacaoDaProposta, { selo: string; tom: 'neutro' | 'atencao' | 'sucesso'; texto: string }>> = {
  ABERTA: { selo: 'Falta confirmar', tom: 'atencao', texto: 'Nada foi gravado. Aplicar muda só o rascunho: o aluno não vê antes de você publicar.' },
  APLICADA: { selo: 'Aplicada', tom: 'sucesso', texto: 'Está no rascunho. O aluno só vê depois que você publicar.' },
  RECUSADA: { selo: 'Recusada', tom: 'neutro', texto: 'Nada mudou.' },
  VENCIDA: { selo: 'Venceu', tom: 'neutro', texto: 'O prazo para aplicar acabou e nada mudou. Se ainda precisar, peça de novo ao assistente.' },
  CONFLITO: { selo: 'Plano mudou', tom: 'atencao', texto: 'O plano mudou depois desta prévia e nada foi aplicado. Peça de novo ao assistente.' },
};
