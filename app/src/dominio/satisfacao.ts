import type {
  AreaDaPergunta, CodigoDaArea, FiltroDasRespostas, PainelDaSatisfacao, RespostaDaLista, RespostaDaPesquisa,
} from '../api/satisfacao';
import { linkDoWhatsAppComTexto } from './inscricoes';

/**
 * Pesquisa de satisfação (NPS), `docs/planos/pesquisa-de-satisfacao-nps.md`. Regras puras: os 3 passos do aluno e o que o
 * treinador vê (NPS, faixas, taxa, "poucas respostas", WhatsApp). A API repete as faixas e o anti-spam; aqui só se trava o
 * "Avançar" e se monta o corpo.
 */

/** A linha de transparência (LGPD) que abre a pesquisa: a pesquisa é identificada, não anônima. */
export const TRANSPARENCIA_DA_PESQUISA = 'Sua resposta chega à consultoria com o seu nome.';
export const TEXTO_MAXIMO_DA_PESQUISA = 1000;
export const NOTA_MAXIMA = 10;
/** Menos respostas que isto no período: os números aparecem com o aviso. */
export const POUCAS_RESPOSTAS = 5;
/** Nota até aqui (0 a 6) ou "teve problema" cai na regra "Avaliação baixa" da Atenção. */
export const NOTA_BAIXA_ATE = 6;

/** "Não se aplica" de uma área no rascunho (a API recebe `nota: null`). */
export const NAO_SE_APLICA = 'NA' as const;
export type NotaDaAreaNoRascunho = number | typeof NAO_SE_APLICA;

export interface RascunhoDaPesquisa {
  nota: number | null;
  motivo: string;
  /** Obrigatório (`Sim`/`Não`): `null` = ainda não escolheu. */
  autorizaContato: boolean | null;
  areas: Partial<Record<CodigoDaArea, NotaDaAreaNoRascunho>>;
  teveProblema: boolean | null;
  relato: string;
}

export const rascunhoVazio = (): RascunhoDaPesquisa => ({
  nota: null, motivo: '', autorizaContato: null, areas: {}, teveProblema: null, relato: '',
});

/** Os passos que existem: o das áreas some quando a consultoria desligou todas (fluxo de 2 passos). */
export type PassoDaPesquisa = 'NPS' | 'AREAS' | 'PROBLEMA';

export function passosDaPesquisa(areas: readonly AreaDaPergunta[]): PassoDaPesquisa[] {
  return areas.length > 0 ? ['NPS', 'AREAS', 'PROBLEMA'] : ['NPS', 'PROBLEMA'];
}

/** "Passo 2 de 3" (ou "de 2"), para o indicador. */
export const rotuloDoPasso = (passos: readonly PassoDaPesquisa[], passo: PassoDaPesquisa): string =>
  `Passo ${passos.indexOf(passo) + 1} de ${passos.length}`;

/** Troca o "teve problema": voltar para `Não` limpa o relato (decisão do Gustavo, 07/12). */
export function escolherProblema(r: RascunhoDaPesquisa, teve: boolean): RascunhoDaPesquisa {
  return { ...r, teveProblema: teve, relato: teve ? r.relato : '' };
}

/** O que impede avançar daquele passo, ou `null`. Os textos opcionais só travam acima de 1.000 caracteres. */
export function erroDoPasso(passo: PassoDaPesquisa, r: RascunhoDaPesquisa, areas: readonly AreaDaPergunta[]): string | null {
  if (passo === 'NPS') {
    if (r.nota === null) return 'Escolha uma nota de 0 a 10.';
    if (r.autorizaContato === null) return 'Diga se podemos entrar em contato.';
    if (r.motivo.length > TEXTO_MAXIMO_DA_PESQUISA) return `Use até ${TEXTO_MAXIMO_DA_PESQUISA} caracteres no motivo.`;
    return null;
  }
  if (passo === 'AREAS') {
    return areas.every((a) => r.areas[a.codigo] !== undefined) ? null : 'Avalie todas as áreas ou marque Não se aplica.';
  }
  if (r.teveProblema === null) return 'Diga se você teve algum problema.';
  if (r.relato.length > TEXTO_MAXIMO_DA_PESQUISA) return `Use até ${TEXTO_MAXIMO_DA_PESQUISA} caracteres no relato.`;
  return null;
}

/** Só com todos os passos válidos. */
export function corpoDaResposta(r: RascunhoDaPesquisa, areas: readonly AreaDaPergunta[]): RespostaDaPesquisa | null {
  if (passosDaPesquisa(areas).some((p) => erroDoPasso(p, r, areas) !== null)) return null;
  const motivo = r.motivo.trim();
  const relato = r.teveProblema ? r.relato.trim() : '';
  return {
    notaGeral: r.nota as number,
    motivo: motivo || null,
    autorizaContato: r.autorizaContato as boolean,
    teveProblema: r.teveProblema as boolean,
    relatoProblema: relato || null,
    areas: areas.map((a) => ({ codigo: a.codigo, nota: r.areas[a.codigo] === NAO_SE_APLICA ? null : (r.areas[a.codigo] as number) })),
  };
}

/** "Nota 8 de 10", "Não se aplica": o rótulo acessível de cada botão da régua. */
export const rotuloDaNota = (nota: number | typeof NAO_SE_APLICA): string =>
  nota === NAO_SE_APLICA ? 'Não se aplica' : `Nota ${nota} de ${NOTA_MAXIMA}`;

/** As 5 faixas de cor suave da régua (0–2, 3–4, 5–6, 7–8, 9–10). */
export type FaixaDaNota = 'muito-baixa' | 'baixa' | 'media' | 'boa' | 'otima';
export function faixaDaNota(nota: number): FaixaDaNota {
  if (nota <= 2) return 'muito-baixa';
  if (nota <= 4) return 'baixa';
  if (nota <= 6) return 'media';
  if (nota <= 8) return 'boa';
  return 'otima';
}

/** Cada nota que a régua mostra, de 0 a 10. */
export const NOTAS_DA_REGUA: readonly number[] = Array.from({ length: NOTA_MAXIMA + 1 }, (_, i) => i);

/** Para onde levam o cartão do Início e o toque no push do convite. */
export const DESTINO_DA_PESQUISA = '/aluno/satisfacao';

/** Só o toque no corpo (ação padrão) de um push `satisfacao` (`TipoDePush.SATISFACAO`) abre a pesquisa; o resto não. */
export function destinoDoToqueNaPesquisa(dados: unknown, acao: string, acaoPadrao: string): string | null {
  if (acao !== acaoPadrao) return null;
  const tipo = dados && typeof dados === 'object' ? (dados as { tipo?: unknown }).tipo : undefined;
  return tipo === 'satisfacao' ? DESTINO_DA_PESQUISA : null;
}

// ---- treinador ----

/** O número grande do NPS: "+72", "0", "-10"; sem base, "—" (nunca 0). */
export function textoDoNps(nps: number | null): string {
  if (nps === null) return '—';
  return nps > 0 ? `+${nps}` : String(nps);
}

/** "42%" (respondidas ÷ convidadas, arredondado); sem convite, "—". */
export function textoDaTaxa(taxa: number | null): string {
  return taxa === null ? '—' : `${Math.round(taxa * 100)}%`;
}

/** "7,4" com vírgula; sem avaliação, "—". */
export function textoDaMedia(media: number | null): string {
  return media === null ? '—' : media.toFixed(1).replace('.', ',');
}

export const AVISO_POUCAS_RESPOSTAS = 'Poucas respostas: use os números com cuidado.';

/** "12 de 30 alunos responderam" para a linha da taxa. */
export const linhaDaTaxa = (p: Pick<PainelDaSatisfacao, 'respondidos' | 'convidados'>): string =>
  p.convidados === 0 ? 'Nenhum convite no período.'
    : `${p.respondidos} de ${p.convidados} ${p.convidados === 1 ? 'convite respondido' : 'convites respondidos'}`;

/** As faixas do NPS na ordem em que a tela mostra, com a contagem. */
export const faixasDoNps = (p: Pick<PainelDaSatisfacao, 'promotores' | 'neutros' | 'detratores'>) => [
  { chave: 'promotores', rotulo: 'Promotores (9–10)', total: p.promotores },
  { chave: 'neutros', rotulo: 'Neutros (7–8)', total: p.neutros },
  { chave: 'detratores', rotulo: 'Detratores (0–6)', total: p.detratores },
] as const;

export const FILTROS_DA_LISTA: readonly { valor: FiltroDasRespostas; rotulo: string }[] = [
  { valor: 'TODAS', rotulo: 'Todas' },
  { valor: 'ATENCAO', rotulo: 'Precisam de atenção' },
  { valor: 'PROBLEMA', rotulo: 'Teve problema' },
  { valor: 'CONTATO', rotulo: 'Autorizou contato' },
];

export type ChaveDoPeriodo = '30' | '90' | '365' | 'TUDO';
export const PERIODOS: readonly { chave: ChaveDoPeriodo; rotulo: string; dias: number | null }[] = [
  { chave: '30', rotulo: 'Últimos 30 dias', dias: 30 },
  { chave: '90', rotulo: 'Últimos 90 dias', dias: 90 },
  { chave: '365', rotulo: 'Últimos 12 meses', dias: 365 },
  { chave: 'TUDO', rotulo: 'Todo o período', dias: null },
];

/** O período em datas de Brasília (`hoje` já vem como `YYYY-MM-DD`); "todo o período" não manda datas. */
export function periodoDaChave(chave: ChaveDoPeriodo, hoje: string): { de?: string; ate?: string } {
  const dias = PERIODOS.find((p) => p.chave === chave)?.dias;
  if (!dias) return {};
  const fim = new Date(`${hoje}T12:00:00Z`);
  fim.setUTCDate(fim.getUTCDate() - (dias - 1));
  return { de: fim.toISOString().slice(0, 10), ate: hoje };
}

/** O WhatsApp só existe com `autorizaContato` e telefone (que a API já só manda nesse caso); a mensagem não leva nada da resposta. */
export function linkDoWhatsAppDaResposta(r: Pick<RespostaDaLista, 'autorizaContato' | 'telefoneContato' | 'alunoNome'>): string | null {
  if (!r.autorizaContato || !r.telefoneContato) return null;
  const nome = r.alunoNome?.trim().split(/\s+/)[0];
  return linkDoWhatsAppComTexto(r.telefoneContato, `Oi${nome ? `, ${nome}` : ''}! Vi a sua avaliação e queria conversar com você.`);
}

/** O selo neutro quando o aluno preferiu não ser contatado (sem botão de WhatsApp). */
export const SELO_SEM_CONTATO = 'Preferiu não ser contatado';

// ---- tela do treinador (acréscimo de 07/12: rótulo da faixa, resultado do pedido e o endereço) ----

/** A faixa de uma nota no NPS, em texto (a lista diz a faixa ao lado da nota, sem depender de cor). */
export function rotuloDaFaixaDoNps(nota: number): 'Promotor' | 'Neutro' | 'Detrator' {
  if (nota >= 9) return 'Promotor';
  if (nota >= 7) return 'Neutro';
  return 'Detrator';
}

/** O resultado do "Pedir avaliação": "12 alunos convidados · 3 já tinham convite recente"; nada a fazer tem frase própria. */
export function textoDoPedido({ convidados, ignorados }: { convidados: number; ignorados: number }): string {
  if (convidados === 0 && ignorados === 0) return 'Nenhum aluno ativo com o app para convidar.';
  const partes = [convidados === 1 ? '1 aluno convidado' : convidados === 0 ? 'Nenhum aluno convidado' : `${convidados} alunos convidados`];
  if (ignorados > 0) partes.push(ignorados === 1 ? '1 já tinha convite recente' : `${ignorados} já tinham convite recente`);
  return `${partes.join(' · ')}.`;
}

// ---- passo a passo e estados da tela do treinador (14/12, `docs/planos/satisfacao-passo-a-passo-14-12.md`) ----

/**
 * O que a tela mostra: o passo a passo (desligada e sem nenhuma resposta em TODO o período), o painel sem respostas no
 * período escolhido, o painel com respostas, ou o painel com a faixa "desligada" (respostas antigas). `respostasNoHistorico`
 * vem do painel sem datas: o período curto nunca devolve ao passo a passo. `noPassoAPasso`: a tela abriu no passo a passo e o
 * primeiro pedido ainda não saiu; ele fica aberto depois de salvar ligada, senão o passo 3 sumiria ao salvar o passo 2.
 * Trava "Só os próprios alunos" com a pesquisa já salva na consultoria (`jaSalva`, versão não nula): o "zero respostas" é só
 * dos alunos dele, então nunca o passo a passo; desligada, a faixa "desligada" de sempre.
 */
export type EstadoDaTelaDeSatisfacao = 'nao-configurada' | 'configurada-sem-respostas' | 'com-respostas' | 'desligada-com-respostas';

export function estadoDaTelaDeSatisfacao({ ligada, respostasNoHistorico, respostasNoPeriodo, noPassoAPasso, soAlunosProprios, jaSalva }: {
  ligada: boolean; respostasNoHistorico: number; respostasNoPeriodo: number; noPassoAPasso: boolean; soAlunosProprios: boolean; jaSalva: boolean;
}): EstadoDaTelaDeSatisfacao {
  const semPassoAPasso = soAlunosProprios && jaSalva;
  if (!semPassoAPasso && (noPassoAPasso || (!ligada && respostasNoHistorico === 0))) return 'nao-configurada';
  if (!ligada) return 'desligada-com-respostas';
  return respostasNoPeriodo > 0 ? 'com-respostas' : 'configurada-sem-respostas';
}

export type EstadoDoPasso = 'feito' | 'atual' | 'pendente';

/**
 * Os três passos: 1 feito = áreas salvas (a consultoria já salvou e não há área mexida); 2 feito = ligada e salva; 3 feito =
 * já pediu. O primeiro não feito é o atual, os seguintes ficam pendentes. Pedir só com 1 e 2 feitos e sem nada por salvar.
 */
export function passosDaSatisfacao({ jaSalvou, areasMudaram, ligadaSalva, ligadaMudou, pediu }: {
  jaSalvou: boolean; areasMudaram: boolean; ligadaSalva: boolean; ligadaMudou: boolean; pediu: boolean;
}): { passos: [EstadoDoPasso, EstadoDoPasso, EstadoDoPasso]; motivoDoPedido: string | null } {
  const feitos = [jaSalvou && !areasMudaram, ligadaSalva && !ligadaMudou, pediu];
  const atual = feitos.indexOf(false);
  const passos = feitos.map((f, i) => (f ? 'feito' : i === atual ? 'atual' : 'pendente')) as [EstadoDoPasso, EstadoDoPasso, EstadoDoPasso];
  const motivoDoPedido = areasMudaram || ligadaMudou ? 'Salve a pesquisa antes de pedir.'
    : !feitos[1] ? 'Ligue a pesquisa e salve antes de pedir.'
      : !feitos[0] ? 'Salve as áreas antes de pedir.'
        : null;
  return { passos, motivoDoPedido };
}

/** Sem `SATISFACAO_ALTERAR`. */
export const MOTIVO_SEM_PERMISSAO = 'Só quem administra a consultoria muda a pesquisa e pede avaliações.';
/** Trava "Só os próprios alunos": a API nega o pedido e a prévia (403, `TravaDosAlunosProprios.NEGADAS`), que contam a consultoria toda. */
export const MOTIVO_DA_TRAVA = 'Seu perfil vê só os próprios alunos. Quem administra a consultoria pode pedir a avaliação.';

/** Quem não pode pedir avaliação, antes do estado da pesquisa: primeiro a permissão, depois a trava; `null` libera. */
export const motivoDeQuemPede = ({ podeAlterar, soAlunosProprios }: { podeAlterar: boolean; soAlunosProprios: boolean }): string | null =>
  !podeAlterar ? MOTIVO_SEM_PERMISSAO : soAlunosProprios ? MOTIVO_DA_TRAVA : null;

/** Trava "Só os próprios alunos" na configuração: a API nega `PUT /satisfacao/configuracao` (403); ler segue livre. */
export const MOTIVO_DA_TRAVA_NA_CONFIGURACAO = 'Seu perfil vê só os próprios alunos. Quem administra a consultoria pode mudar a pesquisa.';

/** Quem não pode gravar a configuração (interruptores, "Salvar pesquisa", "Ligar pesquisa"): permissão, depois a trava; `null` libera. */
export const motivoDeAlterarConfiguracao = ({ podeAlterar, soAlunosProprios }: { podeAlterar: boolean; soAlunosProprios: boolean }): string | null =>
  !podeAlterar ? MOTIVO_SEM_PERMISSAO : soAlunosProprios ? MOTIVO_DA_TRAVA_NA_CONFIGURACAO : null;

export const ROTULO_DO_PASSO: Record<EstadoDoPasso, string> = { feito: 'Feito', atual: 'Agora', pendente: 'Depois' };

/** "Como funciona" do passo a passo, uma ideia por item (ícones na tela, `comIcones`). */
export const COMO_FUNCIONA_A_SATISFACAO = [
  'Ligar a pesquisa não envia nada. O aluno só recebe o convite quando você toca em “Pedir avaliação”.',
  'O convite vai a todos os alunos ativos com o app: um cartão no Início e um aviso no celular de quem ligou as notificações. Não vai por e-mail.',
  'O convite vale 14 dias e o aluno pode adiar por 3 dias. Quem foi convidado nos últimos 30 dias não recebe outro.',
  'O aluno dá uma nota de 0 a 10 à consultoria e a cada área ligada, ou marca “Não se aplica”.',
  'Ao ligar, nasce a regra “Avaliação baixa”: nota geral até 6 ou problema relatado entram em “Precisam de atenção”.',
] as const;

/** Quem vê o quê (privacidade: fica em texto corrido, fora da lista). */
export const RESPOSTAS_IDENTIFICADAS = 'As respostas chegam com o nome do aluno. O telefone só aparece se ele autorizou o contato.';

/** O passo 2 (pedido do Gustavo, 14/12): ligar não convida ninguém. */
export const LIGAR_NAO_ENVIA = 'Ligar deixa a pesquisa pronta; ninguém recebe convite até você clicar em “Pedir avaliação”.';
/** O mesmo, para quem não muda a pesquisa (sem a permissão ou com a trava): não promete que ele pede. */
export const ligarNaoEnvia = (podeAlterar: boolean): string =>
  podeAlterar ? LIGAR_NAO_ENVIA : 'Ligar deixa a pesquisa pronta; ninguém recebe convite até quem administra a consultoria pedir a avaliação.';

/** O que o diálogo do pedido diz além dos números (pedido do Gustavo, 14/12; ícones na tela). */
export const POR_ONDE_VAI_O_CONVITE = [
  'Cartão no Início do app + aviso no celular (sem e-mail)',
  'O convite vale 14 dias',
  'Você verá o nome de quem responder; o telefone, só se o aluno autorizou contato',
] as const;

/** Os números do diálogo, da `GET /satisfacao/pedir/previa`: quem recebe e quem fica de fora, e por quê. */
export function linhasDaPreviaDoPedido(p: { receberao: number; foraPorConviteRecente: number; foraSemApp: number }): [string, string, string] {
  const fora = (n: number) => (n === 1 ? '1 fica de fora' : `${n} ficam de fora`);
  return [
    p.receberao === 1 ? '1 aluno vai receber' : `${p.receberao} alunos vão receber`,
    `${fora(p.foraPorConviteRecente)}: já convidados nos últimos 30 dias`,
    `${fora(p.foraSemApp)}: não têm o app`,
  ];
}

/** "Enviar" sem ninguém para receber não vale. */
export const motivoDeEnviarOPedido = (p: { receberao: number }): string | null =>
  p.receberao > 0 ? null : 'Ninguém para receber agora: os alunos ativos já foram convidados nos últimos 30 dias ou não têm o app.';

export const AVISO_DESLIGADA = 'Pesquisa desligada: o aluno não vê convite. As respostas já recebidas continuam aqui.';

/** O que a barra de salvar diz sem alteração pendente: "Tudo salvo", e o que falta quando a pesquisa está desligada ou nunca foi salva. */
export function textoDaPesquisaSalva({ ligada, versao }: { ligada: boolean; versao: number | null }): string {
  if (versao === null) return 'Ainda não salva: ligue a pesquisa e toque em “Salvar pesquisa”.';
  return ligada ? 'Tudo salvo' : 'Tudo salvo. A pesquisa está desligada.';
}

/** Período padrão da tela: um trimestre. */
export const PERIODO_PADRAO: ChaveDoPeriodo = '90';

/** O que a tela guarda no endereço (`?periodo=&filtro=&pagina=`); valor desconhecido volta ao padrão, página a partir de 1. */
export function lerEnderecoDaSatisfacao(p: { periodo?: string | string[]; filtro?: string | string[]; pagina?: string | string[] }): {
  periodo: ChaveDoPeriodo; filtro: FiltroDasRespostas; pagina: number;
} {
  const um = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const periodo = PERIODOS.find((x) => x.chave === um(p.periodo))?.chave ?? PERIODO_PADRAO;
  const filtro = FILTROS_DA_LISTA.find((x) => x.valor === um(p.filtro))?.valor ?? 'TODAS';
  const n = Number(um(p.pagina));
  return { periodo, filtro, pagina: Number.isInteger(n) && n >= 1 ? n : 1 };
}
