import type { ConversaResumo, FiltroDasConversas, MensagemDaConversa, PaginaDeConversas, SituacaoDaConexaoDoWhatsApp, TipoDaMensagem, VinculoDaConversa } from '../api/tipos';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataCurta, somarDias } from './formatos';
import { formatarTelefoneComPais, linkDoWhatsApp } from './telefone';

/**
 * Mensagens do treinador (WhatsApp dentro do app): regras puras da lista e da conversa. O "agora" chega por parâmetro e tudo é
 * lido em Brasília. Nada daqui vai a log, endereço ou armazenamento do aparelho.
 */

/** `ConversasDtos.EnviarRequest`: o limite do texto livre da Meta. */
export const TEXTO_MAXIMO_DA_MENSAGEM = 4096;

export const VINCULOS: Record<VinculoDaConversa, string> = { ALUNO: 'Aluno', INTERESSADO: 'Interessado', SEM_CADASTRO: 'Sem cadastro' };

const TIPOS: Record<TipoDaMensagem, string> = {
  TEXTO: 'Mensagem', IMAGEM: 'Foto', VIDEO: 'Vídeo', AUDIO: 'Áudio', DOCUMENTO: 'Documento', FIGURINHA: 'Figurinha', LOCALIZACAO: 'Localização',
  CONTATO: 'Contato', REACAO: 'Reação', MODELO: 'Modelo de mensagem', NAO_SUPORTADA: 'Mensagem que o app não mostra',
};
export const nomeDoTipo = (tipo: TipoDaMensagem): string => TIPOS[tipo] ?? TIPOS.NAO_SUPORTADA;
/** O texto livre e o do modelo (aviso automático) aparecem no balão; o resto só tem o nome do tipo, a legenda e "Veja no celular". */
export const ehTexto = (m: Pick<MensagemDaConversa, 'tipo' | 'texto'>): boolean => (m.tipo === 'TEXTO' || m.tipo === 'MODELO') && !!m.texto;

/** O telefone vem só com dígitos e o país na frente: o "+" diz isso aos formatadores do app. */
const comPais = (telefone: string | null) => (telefone ? `+${telefone}` : null);
export const telefoneDaConversa = (c: Pick<ConversaResumo, 'telefone'>): string | null => {
  const t = comPais(c.telefone);
  return t && formatarTelefoneComPais(t);
};
export const nomeDaConversa = (c: Pick<ConversaResumo, 'nome' | 'telefone'>): string => c.nome?.trim() || telefoneDaConversa(c) || 'Pessoa sem nome';
/** No círculo, as iniciais; de quem não tem nome, o DDD (as "iniciais" do telefone não diriam nada). De fora do Brasil, "?". */
export const nomeNoCirculo = (c: Pick<ConversaResumo, 'nome' | 'telefone'>): string | null =>
  c.nome?.trim() || (telefoneDaConversa(c)?.match(/^\((\d)(\d)\)/)?.slice(1).join(' ') ?? null);
/** "Continuar no celular": só o número, nunca o que foi digitado (iria no endereço). */
export const linkParaOCelular = (c: Pick<ConversaResumo, 'telefone'>): string | null => linkDoWhatsApp(comPais(c.telefone));
/** Embaixo do nome: o vínculo e o telefone (só quando ele não é o próprio nome). */
export const linhaDaPessoa = (c: ConversaResumo): string => [VINCULOS[c.vinculo], c.nome?.trim() ? telefoneDaConversa(c) : null].filter(Boolean).join(' · ');

const diaEMes = (data: string, hoje: string) => (data.slice(0, 4) === hoje.slice(0, 4) ? dataCurta(data) : `${dataCurta(data)}/${data.slice(0, 4)}`);

/** Na lista: a hora de hoje, "Ontem" ou a data. */
export function quandoFoi(instante: string, hoje: string): string {
  const data = dataEmBrasilia(instante);
  return data === hoje ? horaEmBrasilia(instante) : data === somarDias(hoje, -1) ? 'Ontem' : diaEMes(data, hoje);
}

/** Na conversa: o título do dia. */
const rotuloDoDia = (data: string, hoje: string) => (data === hoje ? 'Hoje' : data === somarDias(hoje, -1) ? 'Ontem' : diaEMes(data, hoje));

export function previaDaConversa({ previa: p }: Pick<ConversaResumo, 'previa'>): string {
  if (!p) return 'Sem mensagens';
  const oQue = p.apagada ? 'Mensagem apagada' : p.tipo === 'TEXTO' || p.tipo === 'MODELO' ? p.texto || nomeDoTipo(p.tipo) : p.texto ? `${nomeDoTipo(p.tipo)}: ${p.texto}` : nomeDoTipo(p.tipo);
  return `${p.daConsultoria ? 'Você: ' : ''}${oQue}`.replace(/\s+/g, ' ');
}

/** Os filtros que a pessoa pode usar. Quem não vê inscrições nunca recebe interessados: o filtro só mostraria o vazio. */
export const filtrosDasConversas = (veInteressados: boolean, responde = false): { valor: FiltroDasConversas; rotulo: string }[] => [
  { valor: 'TODAS', rotulo: 'Todas' },
  { valor: 'NAO_LIDAS', rotulo: 'Não lidas' },
  { valor: 'ALUNOS', rotulo: 'Alunos' },
  ...(veInteressados ? [{ valor: 'INTERESSADOS' as const, rotulo: 'Interessados' }] : []),
  { valor: 'SEM_CADASTRO', rotulo: 'Sem cadastro' },
  ...(responde ? [{ valor: 'ESCONDIDAS' as const, rotulo: 'Escondidas' }] : []),
];

export const VAZIO_DO_FILTRO: Record<FiltroDasConversas, { titulo: string; texto: string }> = {
  TODAS: { titulo: 'Nenhuma conversa ainda', texto: 'Quando alguém escrever para o WhatsApp da consultoria, a conversa aparece aqui.' },
  NAO_LIDAS: { titulo: 'Tudo lido', texto: 'Nenhuma conversa espera leitura.' },
  ALUNOS: { titulo: 'Nenhuma conversa com aluno', texto: 'A conversa entra aqui quando o telefone é o do cadastro do aluno.' },
  INTERESSADOS: { titulo: 'Nenhuma conversa com interessado', texto: 'A conversa entra aqui depois que quem conectou o WhatsApp a liga à inscrição.' },
  SEM_CADASTRO: { titulo: 'Nenhuma conversa sem cadastro', texto: 'Só quem conectou o WhatsApp vê as conversas que não estão ligadas a um aluno nem a um interessado.' },
  ESCONDIDAS: { titulo: 'Nenhuma conversa escondida', texto: 'Os contatos pessoais que você esconder ficam aqui, e só quem conectou o WhatsApp os vê.' },
};

/** A conexão, como a tela a diz. `selo`: a pílula do cabeçalho; `aviso`: a faixa, quando alguém precisa agir. */
export function conexaoNaTela(situacao: SituacaoDaConexaoDoWhatsApp | undefined): { selo?: { texto: string; tipo: 'sucesso' | 'neutro' }; aviso?: { tom: 'atencao' | 'perigo'; titulo: string; texto: string } } {
  switch (situacao) {
    case 'CONECTADA': return { selo: { texto: 'Conectado', tipo: 'sucesso' } };
    case 'CONECTANDO': return { selo: { texto: 'Conectando', tipo: 'neutro' } };
    case 'TRAZENDO': return { selo: { texto: 'Trazendo conversas', tipo: 'neutro' } };
    case 'SUSPENSA': return { aviso: { tom: 'perigo', titulo: 'Conta suspensa', texto: 'As conversas continuam aqui para ler. Mensagens novas não são guardadas e não dá para responder pelo app.' } };
    case 'ATENCAO': return { aviso: { tom: 'atencao', titulo: 'O WhatsApp pede atenção', texto: 'A Meta restringiu a conta da consultoria. Confira a conta no celular ou no painel da Meta; até resolver, um envio pode falhar.' } };
    case 'DESCONECTADA': return { aviso: { tom: 'perigo', titulo: 'WhatsApp desconectado', texto: 'As conversas continuam aqui para ler. Mensagens novas não chegam e não dá para responder pelo app.' } };
    case 'ERRO': return { aviso: { tom: 'perigo', titulo: 'A conexão com o WhatsApp falhou', texto: 'As conversas continuam aqui para ler. Mensagens novas podem não chegar.' } };
    case 'NAO_CONECTADA': return { aviso: { tom: 'atencao', titulo: 'WhatsApp não conectado', texto: 'As conversas guardadas continuam aqui para ler. Para responder, use o celular.' } };
    default: return {};
  }
}

/** "Abrir WhatsApp" só vai para as Mensagens com o número da consultoria conectado (dá para responder). Sem saber, não. */
export const temNumeroConectado = (situacao: SituacaoDaConexaoDoWhatsApp | undefined): boolean =>
  situacao === 'CONECTADA' || situacao === 'TRAZENDO' || situacao === 'ATENCAO';

/** Da mais nova para a mais antiga, com o desempate da API (`id` decrescente). */
const maisNovaAntes = (a: ConversaResumo, b: ConversaResumo) =>
  Date.parse(b.ultimaMensagemEm) - Date.parse(a.ultimaMensagemEm) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export interface ListaDeConversas {
  conversas: ConversaResumo[];
  cursor: string | null;
}

/**
 * A primeira página relida toma o lugar de tudo até o último item dela (o que saiu do filtro some, o que subiu sobe); das páginas
 * já abertas ficam só as mais antigas que ele, com o cursor delas. `aberta` não sai da lista no meio da leitura: ler tira a
 * conversa do filtro "Não lidas".
 */
export function juntarPrimeiraPagina(atual: ListaDeConversas | null, pagina: PaginaDeConversas, aberta: string | null): ListaDeConversas {
  const ultima = pagina.conversas.at(-1);
  const vieram = new Set(pagina.conversas.map((c) => c.id));
  const outras = (atual?.conversas ?? []).filter((c) => !vieram.has(c.id));
  const antigas = pagina.proximoCursor && ultima ? outras.filter((c) => maisNovaAntes(ultima, c) < 0) : [];
  const emLeitura = outras.filter((c) => c.id === aberta && !antigas.includes(c));
  return {
    conversas: [...pagina.conversas, ...antigas, ...emLeitura].sort(maisNovaAntes),
    cursor: antigas.length && atual ? atual.cursor : pagina.proximoCursor,
  };
}

/** A página seguinte entra no fim, sem repetir. */
export function juntarProximaPagina(atual: ListaDeConversas, pagina: PaginaDeConversas): ListaDeConversas {
  const tem = new Set(atual.conversas.map((c) => c.id));
  return { conversas: [...atual.conversas, ...pagina.conversas.filter((c) => !tem.has(c.id))].sort(maisNovaAntes), cursor: pagina.proximoCursor };
}

export const trocarNaLista = (lista: ListaDeConversas, c: ConversaResumo): ListaDeConversas =>
  (lista.conversas.some((x) => x.id === c.id) ? { ...lista, conversas: lista.conversas.map((x) => (x.id === c.id ? c : x)).sort(maisNovaAntes) } : lista);

/** Da mais antiga para a mais nova, com o desempate da API. O instante pode vir sem fração: comparar como texto erraria a ordem. */
const maisAntigaAntes = (a: MensagemDaConversa, b: MensagemDaConversa) =>
  Date.parse(a.enviadaEm) - Date.parse(b.enviadaEm) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Junta o que chegou (página anterior ou mudanças) pelo `id`, sem repetir. `haAntigas`: a consulta das mudanças também traz
 * mensagem antiga que só mudou de situação; se ela é mais velha que a primeira da tela e há página anterior por abrir, fica
 * de fora, senão apareceria solta, com um buraco no meio.
 */
export function juntarMensagens(atuais: readonly MensagemDaConversa[], novas: readonly MensagemDaConversa[], haAntigas = false): MensagemDaConversa[] {
  const porId = new Map(atuais.map((m) => [m.id, m]));
  const primeira = haAntigas ? atuais[0] : undefined;
  for (const m of novas) if (!primeira || porId.has(m.id) || maisAntigaAntes(primeira, m) < 0) porId.set(m.id, m);
  return [...porId.values()].sort(maisAntigaAntes);
}

/** Um texto que saiu do campo e ainda não tem resposta do servidor (só na memória da sessão). */
export interface EnvioNoAparelho {
  idDoAparelho: string;
  texto: string;
  criadoEm: string;
  falhou: boolean;
}

export type LinhaDaConversa =
  | { tipo: 'dia'; chave: string; rotulo: string }
  | { tipo: 'mensagem'; chave: string; mensagem: MensagemDaConversa; reacoes: string[]; citada: string | null; noAparelho: boolean };

const doAparelho = (e: EnvioNoAparelho): MensagemDaConversa => ({
  id: e.idDoAparelho, idDoAparelho: e.idDoAparelho, origem: 'APP', tipo: 'TEXTO', situacao: e.falhou ? 'NAO_ENVIADA' : 'ENVIANDO', motivo: e.falhou ? 'SEM_RESPOSTA' : null,
  texto: e.texto, autorId: null, autorNome: null, respondeA: null, importada: false, enviadaEm: e.criadoEm, editadaEm: null, apagadaEm: null,
});

const resumoDaCitada = (m: MensagemDaConversa) => (m.apagadaEm ? 'Mensagem apagada' : ehTexto(m) ? m.texto : m.texto ? `${nomeDoTipo(m.tipo)}: ${m.texto}` : nomeDoTipo(m.tipo));

/**
 * O que a conversa desenha: os dias, as mensagens e os envios sem resposta no fim. A reação vai no balão que a recebeu (vale a
 * última de cada lado; sem emoji = tirada); se ele ainda não está na tela, ela aparece como linha, para a novidade não sumir.
 */
export function linhasDaConversa(mensagens: readonly MensagemDaConversa[], envios: readonly EnvioNoAparelho[], hoje: string): LinhaDaConversa[] {
  const porId = new Map(mensagens.map((m) => [m.id, m]));
  const reacoes = new Map<string, Map<string, string>>();
  for (const m of mensagens) {
    if (m.tipo !== 'REACAO' || !m.respondeA) continue;
    const doAlvo = reacoes.get(m.respondeA) ?? new Map<string, string>();
    const lado = m.origem === 'CONTATO' ? 'pessoa' : 'consultoria';
    if (m.texto && !m.apagadaEm) doAlvo.set(lado, m.texto); else doAlvo.delete(lado);
    reacoes.set(m.respondeA, doAlvo);
  }
  const confirmados = new Set(mensagens.map((m) => m.idDoAparelho));
  const locais = envios.filter((e) => !confirmados.has(e.idDoAparelho)).map(doAparelho);
  const linhas: LinhaDaConversa[] = [];
  let dia = '';
  for (const m of [...mensagens, ...locais]) {
    if (m.tipo === 'REACAO' && ((m.respondeA && porId.has(m.respondeA)) || !m.texto)) continue;
    const data = dataEmBrasilia(m.enviadaEm);
    if (data !== dia) linhas.push({ tipo: 'dia', chave: `dia-${data}-${m.id}`, rotulo: rotuloDoDia(data, hoje) });
    dia = data;
    const citada = m.tipo !== 'REACAO' && m.respondeA ? porId.get(m.respondeA) : undefined;
    linhas.push({
      // A chave não muda quando o servidor confirma o envio: o balão não é refeito.
      tipo: 'mensagem', chave: m.idDoAparelho ?? m.id, mensagem: m, reacoes: [...(reacoes.get(m.id)?.values() ?? [])],
      citada: citada ? resumoDaCitada(citada) : null, noAparelho: m.id === m.idDoAparelho,
    });
  }
  return linhas;
}

export const SITUACOES: Record<MensagemDaConversa['situacao'], string> = {
  RECEBIDA: 'Recebida', ENVIANDO: 'Enviando', ENVIADA: 'Enviada', ENTREGUE: 'Entregue', LIDA: 'Lida', NAO_ENVIADA: 'Não enviada', CONFERIR: 'Sem confirmação',
};

/** Por que a mensagem não saiu, sem o código cru da Meta. */
export function motivoDoEnvio(m: Pick<MensagemDaConversa, 'situacao' | 'motivo'>): string | null {
  if (m.situacao === 'CONFERIR') return 'Pode ter chegado. Confira no celular antes de enviar de novo.';
  if (m.situacao !== 'NAO_ENVIADA') return null;
  switch (m.motivo) {
    case 'SEM_RESPOSTA': return 'Não deu para falar com o servidor.';
    case 'DEMOROU': return 'Demorou demais na fila e não saiu.';
    case 'SUSPENSA': return 'A conta da consultoria está suspensa.';
    case 'DESCONECTADO': return 'O WhatsApp da consultoria está desconectado.';
    case 'SEM_TELEFONE': return 'O WhatsApp não informou o telefone desta pessoa.';
    case 'FORA_DA_JANELA': return 'Passaram 24 horas da última mensagem desta pessoa.';
    default: return 'O WhatsApp recusou o envio.';
  }
}

/** De quem é a mensagem da consultoria, quando não é de quem está lendo. */
export function autorDaMensagem(m: Pick<MensagemDaConversa, 'origem' | 'autorId' | 'autorNome'>, euId: string | undefined): string | null {
  if (m.origem === 'AVISO') return 'Aviso automático';
  if (m.origem === 'CELULAR') return 'Pelo celular';
  return m.origem === 'APP' && m.autorId && m.autorId !== euId ? m.autorNome : null;
}

/** Até quando a resposta livre vale: "hoje, 18:42", "amanhã, 08:42". Vencida ou sem mensagem da pessoa, `null`. */
export function respostaLivreAte(ate: string | null, agora: number): string | null {
  if (!ate || Date.parse(ate) <= agora) return null;
  const hoje = dataEmBrasilia(new Date(agora));
  const data = dataEmBrasilia(ate);
  return `${data === hoje ? 'hoje' : data === somarDias(hoje, 1) ? 'amanhã' : dataCurta(data)}, ${horaEmBrasilia(ate)}`;
}

/** O texto recusado volta para o campo, antes do que a pessoa já digitou depois. */
export const devolverAoRascunho = (recusado: string, rascunho: string): string => (rascunho.trim() ? `${recusado}\n${rascunho}` : recusado);
