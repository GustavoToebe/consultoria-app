import type { CorDaAgenda, EventoDoHistorico, RepeticaoDeEvento } from '../api/agendaTipos';
import { contraste, misturar } from '../tema/tokens';
import { rotuloDoDia } from './agenda';
import { DIAS_DA_SEMANA, DIAS_NO_TEXTO, dataEmBrasilia, horaEmBrasilia, juntarComE } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';
import { intervaloPorExtenso, textoDoIntervalo } from './horarioDaAgenda';

/**
 * Regras puras do item aberto da agenda (bloco, balão e detalhes; agenda: lista e editor unificado, 30/11): o texto do
 * "quando", da repetição, das notificações, os alunos até 3 com "+N", as linhas do balão sem campo vazio, o histórico do
 * compromisso e o fundo tonal do bloco na cor da agenda.
 */

/** Cor da agenda dos aniversários (só identifica; o bolo e o texto "Aniversário" dizem o que é). */
export const COR_DOS_ANIVERSARIOS: CorDaAgenda = 'MAGENTA';

/**
 * Quanto da cor da agenda entra no fundo do bloco sobre a superfície (`misturar(superficie, cor, t)`): repouso e aceso
 * (mouse em cima ou aberto no balão). Escolhidos pelo `contrasteDoBloco.test.ts`: texto ≥ 4,5:1, faixa e ícones ≥ 3:1 em
 * todos os temas, com contraste alto e bordas reforçadas. O aceso é 0,24 e não 0,26: o selo neutro ("Agendado", texto
 * suave sem pílula) ficava em 4,43:1 sobre o índigo aceso nos temas Claro e Céu.
 */
export const TOM_DO_BLOCO = { repouso: 0.16, aceso: 0.24 } as const;

/**
 * Fundo tonal do bloco: a superfície com um pouco da cor da agenda. Com `texto` (a cor mais suave escrita no bloco), a cor
 * personalizada que tiraria a leitura entra menos, até o texto passar 4,5:1 (as oito prontas já passam no tom cheio).
 */
export function fundoDoBloco(corDaAgenda: string, superficie: string, aceso: boolean, texto?: string): string {
  let tom: number = aceso ? TOM_DO_BLOCO.aceso : TOM_DO_BLOCO.repouso;
  let fundo = misturar(superficie, corDaAgenda, tom);
  while (texto && tom > 0 && contraste(texto, fundo) < 4.5) {
    tom = Math.max(0, tom - 0.02);
    fundo = misturar(superficie, corDaAgenda, tom);
  }
  return fundo;
}

/** O momento do item: dia de Brasília e, com horário, início e fim (HH:MM). */
export interface QuandoDoItem {
  data: string;
  diaInteiro: boolean;
  hora?: string | null;
  horaFim?: string | null;
}

const diaDoQuando = (q: QuandoDoItem, hoje: string) => `${rotuloDoDia(q.data, hoje)}, ${dataSemAnoCorrente(q.data, hoje)}`;

/** "Amanhã, 01/12 · 02:00 – 03:00", "Hoje, 30/11 · Dia inteiro", "Quarta-feira, 03/12 · 09:00". */
export function textoDoQuando(q: QuandoDoItem, hoje: string): string {
  const dia = diaDoQuando(q, hoje);
  if (q.diaInteiro) return `${dia} · Dia inteiro`;
  if (!q.hora) return dia;
  return `${dia} · ${textoDoIntervalo(q.hora, q.horaFim)}`;
}

/** "De 19/10 a 22/10 · Dia inteiro", "De 19/10, 22:00, a 21/10, 08:00": o que passa de um dia (24 h); senão, `null`. */
export function textoDoPeriodo(i: { inicio: string; fim: string; diaInteiro: boolean; data: string; dataFim: string }, hoje: string): string | null {
  if (Date.parse(i.fim) - Date.parse(i.inicio) <= 86_400_000) return null;
  if (i.diaInteiro) return `De ${dataSemAnoCorrente(i.data, hoje)} a ${dataSemAnoCorrente(i.dataFim, hoje)} · Dia inteiro`;
  const ponta = (instante: string) => `${dataSemAnoCorrente(dataEmBrasilia(instante), hoje)}, ${horaEmBrasilia(instante)}`;
  return `De ${ponta(i.inicio)}, a ${ponta(i.fim)}`;
}

/** O "quando" para o leitor de tela, no lugar do escrito: "Amanhã, 01/12, das 2h às 3h", "Hoje, 30/11, dia inteiro". */
export function quandoPorExtenso(q: QuandoDoItem, hoje: string): string {
  const dia = diaDoQuando(q, hoje);
  if (q.diaInteiro) return `${dia}, dia inteiro`;
  if (!q.hora) return dia;
  return `${dia}, ${intervaloPorExtenso(q.hora, q.horaFim)}`;
}

/** "Repete toda segunda", "Repete toda segunda e quarta, até 20/12", "Repete todo dia, 10 vezes"; `null` sem repetição. */
export function textoDaRepeticaoNoBalao(r: RepeticaoDeEvento | null | undefined, hoje: string): string | null {
  if (!r || r.tipo === 'NENHUMA') return null;
  const dias = r.tipo === 'SEMANAL' ? DIAS_DA_SEMANA.filter((d) => r.diasDaSemana?.includes(d)).map((d) => DIAS_NO_TEXTO[d]) : [];
  const base = r.tipo === 'DIARIA' ? 'Repete todo dia'
    : r.tipo === 'DIAS_UTEIS' ? 'Repete de segunda a sexta'
      : r.tipo === 'MENSAL' ? 'Repete todo mês'
        : r.tipo === 'ANUAL' ? 'Repete todo ano'
          // Sábado e domingo são "todo"; os outros dias, "toda".
          : dias.length ? `Repete ${dias[0] === 'sábado' || dias[0] === 'domingo' ? 'todo' : 'toda'} ${juntarComE(dias)}` : 'Repete toda semana';
  if (r.ate) return `${base}, até ${dataSemAnoCorrente(r.ate, hoje)}`;
  if (r.vezes != null) return `${base}, ${r.vezes} vezes`;
  return base;
}

/** "30 min antes", "1 h antes", "2 dias antes", "Na hora". */
export function textoDoLembrete(minutos: number): string {
  if (minutos <= 0) return 'Na hora';
  if (minutos % 1440 === 0) return `${minutos / 1440} ${minutos === 1440 ? 'dia' : 'dias'} antes`;
  if (minutos % 60 === 0) return `${minutos / 60} h antes`;
  return `${minutos} min antes`;
}

/** As notificações numa linha, da mais próxima à mais distante ("30 min antes, 1 dia antes"); `null` sem nenhuma. */
export function textoDosLembretes(minutos: readonly number[] | null | undefined): string | null {
  if (!minutos?.length) return null;
  return [...minutos].sort((a, b) => a - b).map(textoDoLembrete).join(', ');
}

/** Até `limite` alunos à vista (3, como no Google Agenda); o resto vira "+N". */
export function alunosAVista<T>(lista: readonly T[], limite = 3): { visiveis: T[]; mais: number } {
  if (lista.length <= limite) return { visiveis: [...lista], mais: 0 };
  return { visiveis: lista.slice(0, limite), mais: lista.length - limite };
}

/** O que cada linha do balão e dos detalhes diz; o ícone é de quem desenha. */
export type TipoDaLinha = 'quando' | 'repeticao' | 'agenda' | 'responsavel' | 'confirmacao' | 'local' | 'notificacoes' | 'descricao' | 'observacao';
export interface LinhaDoItem { tipo: TipoDaLinha; texto: string }

/** Campos possíveis do item; vazio, nulo ou só espaços não vira linha (nada de "Local —"). */
export type CamposDoItem = Partial<Record<TipoDaLinha, string | null | undefined>>;

const ORDEM_DAS_LINHAS: readonly TipoDaLinha[] = ['quando', 'repeticao', 'agenda', 'responsavel', 'confirmacao', 'local', 'notificacoes', 'descricao', 'observacao'];

/** As linhas na ordem fixa, só as que têm texto. */
export function linhasDoItem(campos: CamposDoItem): LinhaDoItem[] {
  return ORDEM_DAS_LINHAS.flatMap((tipo) => {
    const texto = campos[tipo]?.trim();
    return texto ? [{ tipo, texto }] : [];
  });
}

export type { TipoDoHistorico, EventoDoHistorico } from '../api/agendaTipos';

/** O momento curto do histórico: "Hoje, 30/11 · 14:05". */
export const momentoDoHistorico = (em: string, hoje: string): string => textoDoQuando({ data: dataEmBrasilia(em), diaInteiro: false, hora: horaEmBrasilia(em) }, hoje);

/**
 * "Criado por Ana", "Remarcado de 28/11 · 09:00 por Ana", "Bruno: realizado, marcado por Ana", "Bruno: falta, marcada por
 * Ana", "Cancelado por Ana", "Reaberto por Ana". Sem autor (membro removido), a frase termina antes do "por".
 */
export function textoDoHistorico(e: EventoDoHistorico, hoje: string): string {
  const por = (artigo: string) => (e.porNome ? ` ${artigo} ${e.porNome}` : '');
  const aluno = e.alunoNome ?? 'Aluno';
  switch (e.tipo) {
    case 'CRIADO': return `Criado${por('por')}`;
    case 'REMARCADO': return `Remarcado${e.de ? ` de ${dataSemAnoCorrente(dataEmBrasilia(e.de), hoje)} · ${horaEmBrasilia(e.de)}` : ''}${por('por')}`;
    case 'REALIZADO': return `${aluno}: realizado${e.porNome ? `, marcado por ${e.porNome}` : ''}`;
    case 'FALTOU': return `${aluno}: falta${e.porNome ? `, marcada por ${e.porNome}` : ''}`;
    case 'CANCELADO': return `Cancelado${por('por')}`;
    case 'REATIVADO': return `Reaberto${por('por')}`;
    default: return 'Alteração';
  }
}
