import { hojeEmBrasilia } from './financeiro';
import { motivoParaNaoPublicar, TIPOS_DA_PASTA, type PlanosDaPasta } from './publicarPasta';

/**
 * "Iniciar a pasta nova" no "Copiar para outro período" e no "Renovar para o próximo ciclo" (`iniciar` de
 * `POST /pastas/{id}/replicar`): a API copia, publica e finaliza a origem numa transação só e decide, no dia de Brasília,
 * se libera agora ou agenda; aqui ficam só os textos e o que a tela já sabe antes de enviar. Nasce desmarcada, sem
 * lembrar a última escolha.
 */
export const ROTULO_INICIAR = 'Iniciar a pasta nova';
export const ROTULO_SO_RASCUNHO = 'Copiar só como rascunho';
export const TITULO_NAO_CRIADA = 'A pasta não foi criada';
export const SEM_PLANO_PARA_INICIAR = 'Esta pasta não tem plano para publicar.';
/** 409 `PASTA_JA_FINALIZADA`: reenvio de um envio que já gravou, ou a pasta foi finalizada em outro lugar. */
export const ORIGEM_JA_FINALIZADA = 'Esta pasta já estava finalizada. Confira na lista se a nova já foi criada.';

const diaEMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Início depois de hoje (Brasília): a pasta fica agendada. Vazio ou já passado = na hora. */
export const comecaDepois = (inicio: string | null, hoje: string = hojeEmBrasilia()): boolean => !!inicio && inicio > hoje;

export function ajudaDoIniciar(inicio: string | null, hoje: string = hojeEmBrasilia()): string {
  return comecaDepois(inicio, hoje)
    ? `O aluno passa a ver em ${diaEMes(inicio as string)}. Até lá, segue na pasta atual.`
    : 'O aluno passa a ver os planos novos agora.';
}

export function rotuloDaCopia(acao: 'copiar' | 'renovar', inicia: boolean, inicio: string | null, hoje: string = hojeEmBrasilia()): string {
  if (!inicia) return acao === 'copiar' ? 'Copiar' : 'Renovar para o próximo ciclo';
  return `${acao === 'copiar' ? 'Copiar' : 'Renovar'} e ${comecaDepois(inicio, hoje) ? 'agendar' : 'iniciar'}`;
}

/** Os planos da origem como vão nascer na cópia: todos sem publicação, então todos entram no publicar. */
export function comoCopia(planos: PlanosDaPasta): PlanosDaPasta {
  const nascer = (lista: PlanosDaPasta['treino']) => lista?.map((p) => ({ ...p, versaoPublicada: 0 })) ?? null;
  return { treino: nascer(planos.treino), dieta: nascer(planos.dieta), mobilidade: nascer(planos.mobilidade) };
}

/** Por que a opção fica desabilitada; `null` = liberada. Lista desconhecida não trava: a API confere de novo. */
export function motivoParaNaoIniciar(planos: PlanosDaPasta | null, pode: (codigo: string) => boolean): string | null {
  if (!planos) return null;
  if (TIPOS_DA_PASTA.every((t) => planos[t]?.length === 0)) return SEM_PLANO_PARA_INICIAR;
  return motivoParaNaoPublicar(comoCopia(planos), pode);
}

const UM_DO_TIPO = { treino: 'um treino', dieta: 'uma dieta', mobilidade: 'uma mobilidade' } as const;

/** 409 `PLANOS_PENDENTES_DUPLICADOS`: o tipo vem em `field`; os nomes são os dos planos da origem. */
export function textoDosTiposRepetidos(campos: readonly { field: string }[], planos: PlanosDaPasta | null): string {
  const frases = TIPOS_DA_PASTA.filter((t) => campos.some((c) => c.field === t)).map((t) => {
    const nomes = (planos?.[t] ?? []).map((p) => `“${p.titulo}”`).join(', ');
    return `Há mais de ${UM_DO_TIPO[t]} nesta pasta${nomes ? ` (${nomes})` : ''}.`;
  });
  return `${frases.join(' ')} Para iniciar, só pode haver um plano de cada tipo.`.trim();
}

/** Aviso depois de salvar: o que aconteceu com a pasta nova (vem da resposta da API) e, se foi o caso, com a anterior. */
export function avisoDaPastaCopiada(nova: { titulo: string; liberarEm?: string | null }, iniciou: boolean, finalizou: boolean): string {
  const oQue = !iniciou ? 'criada como rascunho' : nova.liberarEm ? `agendada para ${diaEMes(nova.liberarEm)}` : 'iniciada';
  return `Pasta ${nova.titulo} ${oQue}.${finalizou ? ' A anterior foi finalizada.' : ''}`;
}
