import { useSyncExternalStore } from 'react';

import { invocarComandoDesktop } from '../plataforma/ponteDesktop';

/** Contrato com `desktop/src-tauri/src/atualizacao.rs` (`docs/planos/overtraining-desktop-atualizacao.md`). */
export const EVENTO_ATUALIZACAO_ESTADO = 'overtraining:atualizacao-estado';
export const EVENTO_ATUALIZACAO_PREPARAR = 'overtraining:atualizacao-preparar';
/** Antes de sair: cada janela responde o que tem pendente, sem bloquear a edição. */
export const EVENTO_SAIDA_PREPARAR = 'overtraining:saida-preparar';
/** `true`: o "Sair" está demorando a conferir as janelas; `false`: não vai mais sair. */
export const EVENTO_SAIDA_FECHANDO = 'overtraining:saida-fechando';
/** "Sair" da bandeja esbarrou em alteração não salva (vem com os títulos das janelas). */
export const EVENTO_SAIDA_IMPEDIDA = 'overtraining:saida-impedida';

export type FaseAtualizacao =
  | 'ociosa'
  | 'verificando'
  | 'baixando'
  | 'pronta'
  | 'preparando'
  | 'instalando'
  | 'erro';

export type CanalAtualizacao = 'estavel' | 'piloto';

export interface EstadoAtualizacao {
  fase: FaseAtualizacao;
  versaoAtual: string;
  canal: CanalAtualizacao;
  instalarAoSair: boolean;
  novaVersao?: string;
  notas?: string;
  progresso?: { baixado: number; total?: number };
  erro?: { codigo: string };
  /** Títulos das janelas que não responderam ou têm alteração não salva. */
  adiadaPor?: string[];
  /** Só vem quando a versão em uso está abaixo dela. */
  versaoMinima?: string;
}

export interface RetratoAtualizacao {
  /** Nulo até o Rust responder. */
  estado: EstadoAtualizacao | null;
  /** Só a janela principal comanda o atualizador. */
  principal: boolean;
  /** Edição bloqueada: do pedido de preparo até a fase sair de `preparando`/`instalando`. */
  bloqueada: boolean;
  /** A pessoa pediu a verificação e ela ainda corre. */
  procurando: boolean;
  /** A última verificação foi pedida pela pessoa (só então "sem internet" e "sem chave" aparecem). */
  procurou: boolean;
  /** Versão cujo aviso a pessoa mandou para depois. */
  dispensada: string | null;
  /** O banco local foi gravado por uma versão mais nova e não abriu. */
  bancoMaisNovo: boolean;
  /** Janelas que seguraram o "Sair" (ou o fechar) por alteração não salva; nulo sem nada a dizer. */
  saidaImpedida: string[] | null;
  /** O "Sair" passou de 1 s conferindo as janelas. */
  fechando: boolean;
}

const INICIAL: RetratoAtualizacao = {
  estado: null,
  principal: false,
  bloqueada: false,
  procurando: false,
  procurou: false,
  dispensada: null,
  bancoMaisNovo: false,
  saidaImpedida: null,
  fechando: false,
};

let retrato = INICIAL;
const ouvintes = new Set<() => void>();

function mudar(parte: Partial<RetratoAtualizacao>): void {
  retrato = { ...retrato, ...parte };
  for (const ouvinte of ouvintes) ouvinte();
}

function inscrever(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

const ler = () => retrato;

export function useAtualizacaoDesktop(): RetratoAtualizacao {
  return useSyncExternalStore(inscrever, ler, ler);
}

export function edicaoBloqueada(): boolean {
  return retrato.bloqueada;
}

export function ehJanelaPrincipal(): boolean {
  return retrato.principal;
}

export function avisarSaidaImpedida(titulos: string[] | null): void {
  if (retrato.saidaImpedida !== titulos) mudar({ saidaImpedida: titulos });
}

export function avisarFechando(fechando: boolean): void {
  if (retrato.fechando !== fechando) mudar({ fechando });
}

let eventos = 0;

/** Novo estado vindo do Rust. */
export function receberEstado(estado: EstadoAtualizacao): void {
  eventos += 1;
  mudar({ estado, bloqueada: estado.fase === 'preparando' || estado.fase === 'instalando' });
}

/** Chegou o pedido de preparo: bloqueia já, sem esperar o evento da fase. */
export function bloquearEdicao(): void {
  mudar({ bloqueada: true });
}

export function avisarBancoMaisNovo(maisNovo: boolean): void {
  if (retrato.bancoMaisNovo !== maisNovo) mudar({ bancoMaisNovo: maisNovo });
}

/** A resposta do comando não é usada: toda mudança chega pelo evento, e a resposta pode vir depois de um mais novo. */
function comandar(comando: string, args?: Record<string, unknown>): Promise<void> {
  return invocarComandoDesktop<void>(comando, args);
}

/** Fora da janela principal o Rust recusa: ali só chegam os eventos. */
export async function carregarEstado(): Promise<void> {
  const antes = eventos;
  await invocarComandoDesktop<EstadoAtualizacao | undefined>('atualizacao_estado').then(
    (estado) => {
      // Evento que chegou enquanto se esperava é mais novo que esta resposta.
      if (estado && eventos === antes) receberEstado(estado);
      mudar({ principal: true });
    },
    () => undefined,
  );
}

/** Resolve só depois de verificar e baixar; o andamento chega pelos eventos. */
export async function procurarAtualizacao(): Promise<void> {
  if (retrato.procurando) return;
  mudar({ procurando: true });
  await comandar('atualizacao_verificar').catch(() => undefined);
  mudar({ procurando: false, procurou: true });
}

/** No Windows, instalando, não volta. */
export async function instalarAgora(): Promise<void> {
  await comandar('atualizacao_instalar_agora').catch(() => undefined);
}

/** "Depois", "Dispensar" e "Adiar atualização": limpa o erro, solta as janelas e esconde o aviso desta versão. */
export async function adiarAtualizacao(): Promise<void> {
  mudar({ dispensada: retrato.estado?.novaVersao ?? null });
  await comandar('atualizacao_adiar').catch(() => undefined);
}

/** Rejeita quando o Rust não consegue guardar a preferência. */
export function definirInstalarAoSair(ligado: boolean): Promise<void> {
  return comandar('atualizacao_instalar_ao_sair', { ligado });
}

/** Rejeita quando o Rust não consegue guardar o canal. */
export function definirCanal(canal: CanalAtualizacao): Promise<void> {
  return comandar('atualizacao_definir_canal', { canal });
}

// ---- Textos ----

const CODIGOS_SO_A_PEDIDO = ['ATUALIZADOR_SEM_CHAVE', 'VERIFICACAO_FALHOU'];

function textoDoCodigo(codigo: string, versaoAtual: string): string {
  switch (codigo) {
    case 'ATUALIZADOR_SEM_CHAVE':
      return 'Esta instalação não recebe atualizações automáticas. Fale com o suporte para receber a versão nova.';
    case 'VERIFICACAO_FALHOU':
      return 'Não deu para procurar atualizações. Confira a internet e tente de novo.';
    case 'DOWNLOAD_FALHOU':
      return 'O download da atualização parou no meio. Confira a internet e tente de novo.';
    case 'ENDERECO_RECUSADO':
      return 'A atualização veio de um endereço que o Overtraining não reconhece e foi recusada. Tente mais tarde; se repetir, fale com o suporte.';
    case 'ASSINATURA_INVALIDA':
      return 'O arquivo baixado não passou na conferência de segurança e foi descartado. Tente de novo; se repetir, fale com o suporte.';
    case 'BACKUP_FALHOU':
      return 'Não deu para copiar os dados deste computador antes de atualizar, então nada foi instalado. Libere espaço em disco e tente de novo.';
    case 'DADOS_SO_NA_MEMORIA':
      return 'Há alterações que ainda não chegaram ao servidor e se perderiam ao fechar o Overtraining. Salve o que estiver aberto, espere sincronizar e tente de novo.';
    case 'MARCADOR_FALHOU':
      return 'Não deu para gravar neste computador o que a atualização precisa, então nada foi instalado. Libere espaço em disco e tente de novo.';
    case 'INSTALACAO_FALHOU':
      return `A instalação não começou. Você continua na versão ${versaoAtual} e seus dados estão guardados. Tente de novo.`;
    case 'ATUALIZACAO_NAO_CONCLUIDA':
      return `A última atualização não terminou. Você continua na versão ${versaoAtual} e seus dados estão guardados.`;
    default:
      return 'Não deu para atualizar agora. Tente de novo; se repetir, fale com o suporte.';
  }
}

/** O título da janela vem do Rust ("Overtraining — Dieta"; a principal é só "Overtraining"). */
function nomesDasJanelas(titulos: string[]): string[] {
  return [...new Set(titulos.map((t) => t.replace(/^Overtraining( — )?/, '').trim() || 'janela principal'))];
}

const emLista = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];

function textoDasJanelas(titulos: string[]): string {
  const nomes = nomesDasJanelas(titulos);
  if (nomes.length === 1 && nomes[0] === 'janela principal') {
    return 'A atualização não começou: há alterações não salvas nesta janela. Salve e tente de novo.';
  }
  return `A atualização não começou. Salve ou feche o que está aberto em: ${emLista(nomes)}. Depois, tente de novo.`;
}

/** Por que a atualização não andou, ou nulo. */
export function textoDaFalha({ estado, procurando, procurou }: RetratoAtualizacao): string | null {
  if (!estado || procurando) return null;
  if (estado.adiadaPor?.length) return textoDasJanelas(estado.adiadaPor);
  const codigo = estado.erro?.codigo;
  if (!codigo || (CODIGOS_SO_A_PEDIDO.includes(codigo) && !procurou)) return null;
  return textoDoCodigo(codigo, estado.versaoAtual);
}

const megabytes = (bytes: number) => (bytes / 1_048_576).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function textoDoDownload({ novaVersao, progresso }: EstadoAtualizacao): string {
  const oQue = novaVersao ? `Baixando a versão ${novaVersao}` : 'Baixando a versão nova';
  if (!progresso) return `${oQue}…`;
  return progresso.total
    ? `${oQue}: ${megabytes(progresso.baixado)} de ${megabytes(progresso.total)} MB`
    : `${oQue}: ${megabytes(progresso.baixado)} MB`;
}

/** Uma linha com a situação, para a tela Sobre. */
export function textoDaSituacao(r: RetratoAtualizacao): string {
  const { estado } = r;
  if (!estado) return 'As atualizações ficam na janela principal do Overtraining.';
  if (estado.fase === 'baixando') return textoDoDownload(estado);
  if (estado.fase === 'pronta') {
    const quando = estado.instalarAoSair ? ' Entra quando você sair do Overtraining.' : '';
    return `Versão ${estado.novaVersao ?? 'nova'} pronta para instalar.${quando}`;
  }
  if (estado.fase === 'preparando' || estado.fase === 'instalando') return 'Instalando a atualização…';
  if (r.procurando || estado.fase === 'verificando') return 'Procurando atualizações…';
  if (r.procurou && !estado.erro) return `Nenhuma versão nova. Você está na ${estado.versaoAtual}.`;
  return 'O Overtraining baixa as versões novas sozinho e só instala quando você pedir.';
}

export interface AvisoDaFaixa {
  atencao: boolean;
  texto: string;
  detalhe: string | null;
  /** Nulo: o aviso fica até resolver. */
  rotuloAdiar: 'Depois' | 'Dispensar' | null;
}

/** No preparo e na instalação os botões continuam montados sob o bloqueio: ao soltar, o foco volta para onde estava. */
export function temVersaoPronta(estado: EstadoAtualizacao | null): boolean {
  return estado?.fase === 'pronta' || estado?.fase === 'preparando' || estado?.fase === 'instalando';
}

/** O que a faixa mostra agora, ou nulo. Falha de download ou de verificação em segundo plano fica só na tela Sobre. */
export function avisoDaFaixa(r: RetratoAtualizacao): AvisoDaFaixa | null {
  const estado = r.principal ? r.estado : null;
  const falha = estado ? textoDaFalha(r) : null;
  if (r.fechando) return { atencao: false, texto: 'Fechando…', detalhe: null, rotuloAdiar: null };
  // Vale em qualquer janela: foi nela que a pessoa pediu para sair ou fechar.
  if (r.saidaImpedida) {
    return {
      atencao: true,
      texto: `Nada foi fechado. Há alterações não salvas em: ${emLista(nomesDasJanelas(r.saidaImpedida))}. Salve ou descarte e tente de novo.`,
      detalhe: null,
      rotuloAdiar: 'Dispensar',
    };
  }
  if (r.bancoMaisNovo) {
    return {
      atencao: true,
      texto: 'Os dados guardados neste computador são de uma versão mais nova do Overtraining. Atualize para abrir os rascunhos e o que falta enviar. Nada foi apagado.',
      detalhe: falha ?? (r.principal ? null : 'Atualize pela janela principal.'),
      rotuloAdiar: null,
    };
  }
  if (!estado) return null;
  if (estado.versaoMinima) {
    return {
      atencao: true,
      texto: `A versão ${estado.versaoAtual} ficou antiga demais. Atualize para a ${estado.versaoMinima} ou mais nova. Seus rascunhos e o que falta enviar continuam guardados.`,
      detalhe: falha,
      rotuloAdiar: null,
    };
  }
  const pronta = temVersaoPronta(estado);
  if (falha && (pronta || estado.erro?.codigo === 'ATUALIZACAO_NAO_CONCLUIDA')) {
    return { atencao: true, texto: falha, detalhe: null, rotuloAdiar: pronta ? 'Depois' : 'Dispensar' };
  }
  if (pronta && r.dispensada !== (estado.novaVersao ?? null)) {
    return {
      atencao: false,
      texto: `Versão ${estado.novaVersao ?? 'nova'} pronta para instalar.`,
      detalhe: estado.instalarAoSair ? 'Entra quando você sair do Overtraining.' : null,
      rotuloAdiar: 'Depois',
    };
  }
  return null;
}
