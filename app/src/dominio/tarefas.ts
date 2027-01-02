import type { DiaDaTarefa, PessoaDaTarefa, RepeticaoDaTarefa, Tarefa, TarefaDados } from '../api/tipos';
import { diaDaSemana } from './agenda';
import { horaValida, instanteDeBrasilia, juntarComE, OPCOES_DE_DIA_DA_SEMANA } from './agendaPresencial';
import { dataDaTelaNaFaixa, erroDaData } from './datasValidas';
import { dataCurta, dataDaTela, dataParaTela, somarDias } from './formatos';

export interface GruposDeTarefas {
  /** Abertas de ontem para trás (a de hoje com a hora já passada segue em Hoje). */
  atrasadas: Tarefa[];
  hoje: Tarefa[];
  depois: Tarefa[];
  semData: Tarefa[];
  concluidas: Tarefa[];
}

/** Quanto depois da hora o aviso ainda sai (o tique pode atrasar com a janela escondida). */
export const TOLERANCIA_DO_AVISO_MS = 5 * 60_000;

/** Por dia e hora; sem hora vai para o fim do dia. O empate fica na ordem de criação, que é a da API. */
const porQuando = (a: Tarefa, b: Tarefa) => `${a.data} ${a.hora ?? '99'}`.localeCompare(`${b.data} ${b.hora ?? '99'}`);

/** `hoje`: o de Brasília (`hojeEmBrasilia`). */
export function gruposDeTarefas(tarefas: readonly Tarefa[], hoje: string): GruposDeTarefas {
  const abertas = tarefas.filter((t) => !t.concluidaEm);
  const comData = abertas.filter((t) => t.data).sort(porQuando);
  return {
    atrasadas: comData.filter((t) => t.data! < hoje),
    hoje: comData.filter((t) => t.data === hoje),
    depois: comData.filter((t) => t.data! > hoje),
    semData: abertas.filter((t) => !t.data),
    concluidas: tarefas.filter((t) => t.concluidaEm).sort((a, b) => b.concluidaEm!.localeCompare(a.concluidaEm!)),
  };
}

/** "ontem", "18:00" (hoje), "amanhã", "quinta · 09:30" (até 6 dias) ou "08/01". */
function quando({ data, hora }: Pick<Tarefa, 'data' | 'hora'>, hoje: string): string | null {
  if (!data) return null;
  if (data === hoje) return hora ?? 'hoje';
  const dia = data === somarDias(hoje, -1) ? 'ontem'
    : data === somarDias(hoje, 1) ? 'amanhã'
      : data > hoje && data <= somarDias(hoje, 6) ? diaDaSemana(data).toLowerCase().replace('-feira', '')
        : dataCurta(data);
  return hora && data > hoje ? `${dia} · ${hora}` : dia;
}

/** A linha de baixo do título: a pessoa (sem acesso, só o tipo) e o quando. */
export function legendaDaTarefa(tarefa: Pick<Tarefa, 'pessoa' | 'data' | 'hora'>, hoje: string): string {
  const { pessoa } = tarefa;
  const nome = pessoa && (pessoa.nome ?? (pessoa.tipo === 'ALUNO' ? 'Aluno' : 'Interessado'));
  return [nome, quando(tarefa, hoje)].filter(Boolean).join(' · ');
}

/**
 * As com hora que acabaram de vencer: depois de o programa abrir e há no máximo `TOLERANCIA_DO_AVISO_MS` (programa fechado
 * ou PC suspenso não avisa atrasado). `chave` é o id do aviso, sem texto da tarefa.
 */
export function tarefasParaAvisar(
  tarefas: readonly Tarefa[],
  { agora, abertoEm, avisadas }: { agora: number; abertoEm: number; avisadas: ReadonlySet<string> },
): { chave: string; tarefa: Tarefa }[] {
  return tarefas.flatMap((tarefa) => {
    const { id, data, hora, concluidaEm } = tarefa;
    if (concluidaEm || !data || !hora) return [];
    const vence = Date.parse(instanteDeBrasilia(data, hora));
    const chave = `tarefa:${id}:${data}T${hora}`;
    if (vence <= abertoEm || vence > agora || agora - vence > TOLERANCIA_DO_AVISO_MS || avisadas.has(chave)) return [];
    return [{ chave, tarefa }];
  });
}

// ---- A folha "Tarefa": os mesmos limites e mensagens de `TarefaService.escrever` ----

export const TITULO_MAXIMO = 200;
export const OBSERVACAO_MAXIMA = 2000;

export const OPCOES_DA_REPETICAO_DA_TAREFA: { valor: RepeticaoDaTarefa; rotulo: string }[] = [
  { valor: 'NUNCA', rotulo: 'Não repete' },
  { valor: 'DIARIA', rotulo: 'Todo dia' },
  { valor: 'SEMANAL', rotulo: 'Toda semana' },
  { valor: 'MENSAL', rotulo: 'Todo mês' },
];

export interface FormularioDaTarefa {
  titulo: string;
  observacao: string;
  /** DD/MM/AAAA e HH:MM, como digitados. */
  data: string;
  hora: string;
  repeticao: RepeticaoDaTarefa;
  /** `null` = ninguém escolheu: acompanha o dia da semana da data. */
  dias: DiaDaTarefa[] | null;
  pessoa: PessoaDaTarefa | null;
}

export type ErrosDaTarefa = Partial<Record<'titulo' | 'observacao' | 'data' | 'hora' | 'repeticao' | 'diasDaSemana', string>>;

/** Segunda primeiro, como em `OPCOES_DE_DIA_DA_SEMANA`. */
const diaDaData = (iso: string): DiaDaTarefa => OPCOES_DE_DIA_DA_SEMANA[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7].valor;

/** Os dias da repetição semanal: os escolhidos ou o da data. */
export function diasDaTarefa({ dias, data }: FormularioDaTarefa): DiaDaTarefa[] {
  const iso = dataDaTela(data);
  return dias ?? (iso ? [diaDaData(iso)] : []);
}

export function formularioDaTarefa(tarefa: Tarefa | null, inicial: { titulo?: string; pessoa?: PessoaDaTarefa } = {}): FormularioDaTarefa {
  return {
    titulo: tarefa?.titulo ?? inicial.titulo ?? '',
    observacao: tarefa?.observacao ?? '',
    data: dataParaTela(tarefa?.data),
    hora: tarefa?.hora ?? '',
    repeticao: tarefa?.repeticao ?? 'NUNCA',
    dias: tarefa?.repeticao === 'SEMANAL' ? tarefa.diasDaSemana : null,
    pessoa: tarefa?.pessoa ?? inicial.pessoa ?? null,
  };
}

/** Hora e repetição pedem o dia: sem nenhum escrito, é hoje. */
const comDia = (f: FormularioDaTarefa, precisa: boolean, hoje: string): FormularioDaTarefa => (precisa && !f.data.trim() ? { ...f, data: dataParaTela(hoje) } : f);

export const mudarRepeticao = (f: FormularioDaTarefa, repeticao: RepeticaoDaTarefa, hoje: string) => comDia({ ...f, repeticao }, repeticao !== 'NUNCA', hoje);

export const mudarHora = (f: FormularioDaTarefa, hora: string, hoje: string) => comDia({ ...f, hora }, horaValida(hora), hoje);

/** Sem o dia não há hora nem repetição: saem juntos. */
export const tirarData = (f: FormularioDaTarefa): FormularioDaTarefa => ({ ...f, data: '', hora: '', repeticao: 'NUNCA', dias: null });

/** O corpo para a API ou o que falta, por campo. A pessoa que não se vê vai nula: a API mantém o vínculo. */
export function analisarTarefa(f: FormularioDaTarefa, hoje: string): { dados: TarefaDados; erros: null } | { dados: null; erros: ErrosDaTarefa } {
  const titulo = f.titulo.trim();
  const observacao = f.observacao.trim();
  const data = dataDaTelaNaFaixa(f.data, 'PLANEJAMENTO', hoje);
  const hora = f.hora.trim();
  const dias = f.repeticao === 'SEMANAL' ? diasDaTarefa(f) : [];
  const erros: ErrosDaTarefa = {};
  if (!titulo || titulo.length > TITULO_MAXIMO) erros.titulo = titulo ? `O título vai até ${TITULO_MAXIMO} caracteres.` : 'Escreva o que precisa ser feito.';
  if (observacao.length > OBSERVACAO_MAXIMA) erros.observacao = 'A observação vai até 2.000 caracteres.';
  if (data === undefined) erros.data = erroDaData(f.data, 'Dia', 'PLANEJAMENTO', hoje) ?? 'Complete a data: DD/MM/AAAA.';
  if (hora && !horaValida(hora)) erros.hora = 'Use HH:MM, de 00:00 a 23:59.';
  else if (hora && data === null) erros.hora = 'Escolha o dia para marcar a hora.';
  if (f.repeticao !== 'NUNCA' && data === null) erros.repeticao = 'Escolha o dia para repetir.';
  else if (f.repeticao === 'SEMANAL' && data && !dias.length) erros.diasDaSemana = 'Escolha ao menos um dia da semana.';
  if (Object.keys(erros).length) return { dados: null, erros };
  return {
    dados: {
      titulo, observacao: observacao || null, data: data ?? null, hora: hora || null, repeticao: f.repeticao, diasDaSemana: dias,
      alunoId: f.pessoa?.tipo === 'ALUNO' ? f.pessoa.id : null,
      inscricaoId: f.pessoa?.tipo === 'INTERESSADO' ? f.pessoa.id : null,
    },
    erros: null,
  };
}

/** A linha "Quando" fechada: "Hoje, às 18:00", "Sexta-feira, 08/01/2027"; `null` sem data (ou com ela pela metade). */
export function resumoDoQuando({ data, hora }: FormularioDaTarefa, hoje: string): string | null {
  const iso = dataDaTela(data);
  if (!iso) return null;
  const dia = iso === hoje ? 'Hoje' : iso === somarDias(hoje, 1) ? 'Amanhã' : iso === somarDias(hoje, -1) ? 'Ontem' : `${diaDaSemana(iso)}, ${dataParaTela(iso)}`;
  return horaValida(hora) ? `${dia}, às ${hora}` : dia;
}

/** "Todo dia", "Toda semana: Seg e Qua", "Todo mês, no dia 8"; `null` quando não repete. */
export function resumoDaRepeticaoDaTarefa(f: FormularioDaTarefa): string | null {
  if (f.repeticao === 'NUNCA') return null;
  const iso = dataDaTela(f.data);
  if (f.repeticao === 'DIARIA') return 'Todo dia';
  if (f.repeticao === 'MENSAL') return iso ? `Todo mês, no dia ${Number(iso.slice(8))}` : 'Todo mês';
  const dias = diasDaTarefa(f);
  const nomes = OPCOES_DE_DIA_DA_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.rotulo);
  return nomes.length ? `Toda semana: ${juntarComE(nomes)}` : 'Toda semana';
}
