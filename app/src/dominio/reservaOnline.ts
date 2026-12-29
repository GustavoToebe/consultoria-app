/**
 * Reserva online (E6b): os horários no fuso do profissional e os formulários (contato, dias de atendimento, dias sem
 * atendimento e link). Regra pura; o servidor confere tudo de novo.
 */
import { emailValido } from '@plataforma/web';

import type {
  Disponibilidade, ExcecaoDeAtendimento, JanelaDeAtendimento, LinkDeReserva, LinkDeReservaCorpo,
} from '../api/reserva';
import { horaDosMinutos, minutosDaHora } from './agendaPresencial';
import { dataParaTela, hojeIso } from './formatos';
import { ORIGEM_PUBLICA_DO_APP } from './loja';
import { erroDoTelefonePais } from './telefone';

export const DIAS_DA_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;

export const FUSOS_DO_BRASIL: readonly { valor: string; rotulo: string }[] = [
  { valor: 'America/Sao_Paulo', rotulo: 'Brasília' },
  { valor: 'America/Manaus', rotulo: 'Amazonas (Manaus)' },
  { valor: 'America/Cuiaba', rotulo: 'Mato Grosso (Cuiabá)' },
  { valor: 'America/Rio_Branco', rotulo: 'Acre (Rio Branco)' },
  { valor: 'America/Noronha', rotulo: 'Fernando de Noronha' },
];

/** Como o fuso aparece no cartão dos horários: "Horário de Brasília". */
const HORARIO_DO_FUSO: Record<string, string> = {
  'America/Sao_Paulo': 'Horário de Brasília',
  'America/Manaus': 'Horário do Amazonas',
  'America/Cuiaba': 'Horário de Mato Grosso',
  'America/Rio_Branco': 'Horário do Acre',
  'America/Noronha': 'Horário de Noronha',
};
export const horarioDoFuso = (fuso: string): string => HORARIO_DO_FUSO[fuso] ?? fuso;

export const rotuloDoFuso = (fuso: string): string => FUSOS_DO_BRASIL.find((f) => f.valor === fuso)?.rotulo ?? fuso;

const formatado = (fuso: string, instante: string, opcoes: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, ...opcoes }).format(new Date(instante));

export const horaNoFuso = (instante: string, fuso: string): string => formatado(fuso, instante, { hour: '2-digit', minute: '2-digit' });

/** "segunda-feira, 1 de março" */
export const diaPorExtenso = (instante: string, fuso: string): string =>
  formatado(fuso, instante, { weekday: 'long', day: 'numeric', month: 'long' });

export interface DiaComHorarios {
  /** `01/03/2027` no fuso: identifica o dia. */
  chave: string;
  /** "seg., 01/03" */
  rotulo: string;
  porExtenso: string;
  horas: { inicio: string; rotulo: string }[];
}

/** Os inícios livres agrupados por dia, na ordem em que vieram. */
export function diasComHorarios(horarios: readonly string[], fuso: string): DiaComHorarios[] {
  const dias = new Map<string, DiaComHorarios>();
  for (const inicio of horarios) {
    const chave = formatado(fuso, inicio, { day: '2-digit', month: '2-digit', year: 'numeric' });
    const dia = dias.get(chave) ?? {
      chave,
      rotulo: formatado(fuso, inicio, { weekday: 'short', day: '2-digit', month: '2-digit' }),
      porExtenso: diaPorExtenso(inicio, fuso),
      horas: [],
    };
    dia.horas.push({ inicio, rotulo: horaNoFuso(inicio, fuso) });
    dias.set(chave, dia);
  }
  return [...dias.values()];
}

export const detalhesDoAtendimento = (duracaoMinutos: number, local: string | null): string =>
  [`${duracaoMinutos} min`, local].filter(Boolean).join(' · ');

export interface ContatoDigitado { nome: string; whatsapp: string; email: string }

export function errosDoPedido({ nome, whatsapp, email }: ContatoDigitado): Partial<ContatoDigitado> {
  const erros: Partial<ContatoDigitado> = {};
  if (nome.trim().length < 2) erros.nome = 'Informe seu nome.';
  const telefone = whatsapp.trim() ? erroDoTelefonePais(whatsapp) : 'Informe seu WhatsApp.';
  if (telefone) erros.whatsapp = telefone;
  if (!emailValido(email.trim())) erros.email = 'Informe um e-mail válido, como nome@exemplo.com.';
  return erros;
}

export const linkDeReserva = (codigo: string, origem: string = ORIGEM_PUBLICA_DO_APP): string =>
  `${origem.replace(/\/+$/, '')}/reservar/${codigo}`;

export const credencialDoFragmento = (hash: string): string | null => /^#token=([A-Za-z0-9_-]{20,100})$/.exec(hash)?.[1] ?? null;

// ---- Configuração: horários de atendimento ----

export interface Trecho {
  id: string;
  /** `HH:MM`, ou o que está sendo digitado. */
  inicio: string;
  fim: string;
}

export interface DiaDeAtendimento {
  ligado: boolean;
  /** Ficam guardados com o dia desligado: religar sem salvar devolve. */
  trechos: readonly Trecho[];
}

/** O que está na tela antes de salvar. Os dias vão de 0 (segunda) a 6 (domingo). */
export interface HorariosEmEdicao {
  fuso: string;
  semana: readonly DiaDeAtendimento[];
  /** O dia que serve de modelo para o próximo que for ligado. */
  ultimoEditado: number | null;
}

/** Sete dias com sete trechos cabem no limite da API (50 janelas). */
export const MAXIMO_DE_TRECHOS = 7;
const PADRAO = [{ inicio: '08:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }] as const;

/** Os horários como trechos do dia, com o `id` ("dia-ordem") seguindo o último que já existe. */
function trechosDoDia(i: number, horarios: readonly Pick<Trecho, 'inicio' | 'fim'>[], existentes: readonly Trecho[] = []): Trecho[] {
  const proximo = 1 + Math.max(-1, ...existentes.map((t) => Number(t.id.split('-')[1])));
  return horarios.map(({ inicio, fim }, n) => ({ id: `${i}-${proximo + n}`, inicio, fim }));
}

export function horariosSalvos({ fuso, janelas }: { fuso: string; janelas: readonly JanelaDeAtendimento[] }): HorariosEmEdicao {
  return {
    fuso,
    ultimoEditado: null,
    semana: DIAS_DA_SEMANA.map((_, i) => {
      const trechos = trechosDoDia(i, janelas.filter((j) => j.dia === i + 1)
        .map((j) => ({ inicio: j.inicio.slice(0, 5), fim: j.fim.slice(0, 5) }))
        .sort((a, b) => a.inicio.localeCompare(b.inicio)));
      return { ligado: trechos.length > 0, trechos };
    }),
  };
}

const comDia = (h: HorariosEmEdicao, i: number, dia: DiaDeAtendimento): HorariosEmEdicao =>
  ({ ...h, ultimoEditado: dia.ligado ? i : h.ultimoEditado, semana: h.semana.map((d, j) => (j === i ? dia : d)) });

/** Minutos do trecho; `null` enquanto ele não vale (incompleto ou com o fim antes do início). */
function minutosDoTrecho({ inicio, fim }: Trecho): number | null {
  const de = minutosDaHora(inicio);
  const ate = minutosDaHora(fim);
  return de !== null && ate !== null && ate > de ? ate - de : null;
}

/** Ligar um dia vazio traz os horários do último dia editado; sem nenhum, 08:00 às 12:00 e 14:00 às 18:00. */
export function ligarDia(h: HorariosEmEdicao, i: number, ligado: boolean): HorariosEmEdicao {
  const { trechos } = h.semana[i];
  if (!ligado || trechos.length) return comDia(h, i, { ligado, trechos });
  const modelo = h.ultimoEditado === null ? [] : h.semana[h.ultimoEditado].trechos.filter((t) => minutosDoTrecho(t) !== null);
  return comDia(h, i, { ligado, trechos: trechosDoDia(i, modelo.length ? modelo : PADRAO) });
}

export const mudarTrecho = (h: HorariosEmEdicao, i: number, id: string, parte: Partial<Omit<Trecho, 'id'>>): HorariosEmEdicao =>
  comDia(h, i, { ligado: true, trechos: h.semana[i].trechos.map((t) => (t.id === id ? { ...t, ...parte } : t)) });

/** O próximo trecho começa duas horas depois do último e vai até quatro horas, no máximo às 22:00; sem espaço, vem vazio. */
export function somarTrecho(h: HorariosEmEdicao, i: number): HorariosEmEdicao {
  const { trechos } = h.semana[i];
  if (trechos.length >= MAXIMO_DE_TRECHOS) return h;
  const ultimo = Math.max(-1, ...trechos.map((t) => minutosDaHora(t.fim) ?? -1));
  const inicio = ultimo < 0 ? 8 * 60 : ultimo + 120;
  const fim = Math.min(inicio + 240, 22 * 60);
  const novo = fim > inicio ? { inicio: horaDosMinutos(inicio), fim: horaDosMinutos(fim) } : { inicio: '', fim: '' };
  return comDia(h, i, { ligado: true, trechos: [...trechos, ...trechosDoDia(i, [novo], trechos)] });
}

/** Tirar o último trecho desliga o dia. */
export function tirarTrecho(h: HorariosEmEdicao, i: number, id: string): HorariosEmEdicao {
  const trechos = h.semana[i].trechos.filter((t) => t.id !== id);
  return comDia(h, i, { ligado: trechos.length > 0, trechos });
}

export function copiarDia(h: HorariosEmEdicao, de: number, para: readonly number[]): HorariosEmEdicao {
  return {
    ...h,
    semana: h.semana.map((dia, i) => (i !== de && para.includes(i)
      ? { ligado: true, trechos: trechosDoDia(i, h.semana[de].trechos) } : dia)),
  };
}

export const minutosDoDia = (dia: DiaDeAtendimento): number =>
  (dia.ligado ? dia.trechos.reduce((soma, t) => soma + (minutosDoTrecho(t) ?? 0), 0) : 0);

export const minutosDaSemana = (h: HorariosEmEdicao): number => h.semana.reduce((soma, d) => soma + minutosDoDia(d), 0);

export const textoDoTrecho = (t: Pick<Trecho, 'inicio' | 'fim'>): string => `${t.inicio || '--:--'} às ${t.fim || '--:--'}`;

/** "08:00 às 12:00 · 14:00 às 18:00" ou "Não atende". */
export const textoDoDia = (dia: DiaDeAtendimento): string =>
  (dia.ligado && dia.trechos.length ? dia.trechos.map(textoDoTrecho).join(' · ') : 'Não atende');

export interface ErroDoTrecho { campo: 'inicio' | 'fim'; mensagem: string }

function erroDoTrecho(t: Trecho, anteriores: readonly Trecho[]): ErroDoTrecho | null {
  for (const [campo, nome] of [['inicio', 'início'], ['fim', 'fim']] as const) {
    if (minutosDaHora(t[campo]) === null) return { campo, mensagem: t[campo] ? `O ${nome} não é uma hora válida.` : `Informe o ${nome}.` };
  }
  if (t.fim <= t.inicio) return { campo: 'fim', mensagem: 'O fim precisa ser depois do início.' };
  const outro = anteriores.find((o) => minutosDoTrecho(o) !== null && o.inicio < t.fim && o.fim > t.inicio);
  return outro ? { campo: 'inicio', mensagem: `Este horário se sobrepõe a ${textoDoTrecho(outro)}.` } : null;
}

/** As janelas para a API e, por trecho (`id`), o que falta corrigir. Dia desligado não entra. */
export function conferirHorarios(h: HorariosEmEdicao): { janelas: JanelaDeAtendimento[]; erros: Record<string, ErroDoTrecho> } {
  const erros: Record<string, ErroDoTrecho> = {};
  const janelas = h.semana.flatMap((dia, i) => (dia.ligado ? dia.trechos : []).map((t, n) => {
    const erro = erroDoTrecho(t, dia.trechos.slice(0, n));
    if (erro) erros[t.id] = erro;
    return { dia: i + 1, inicio: t.inicio, fim: t.fim };
  }).sort((a, b) => a.inicio.localeCompare(b.inicio)));
  return { janelas, erros };
}

export function horariosMudaram(h: HorariosEmEdicao, salvo: Pick<Disponibilidade, 'fuso' | 'janelas'>): boolean {
  const { janelas } = conferirHorarios(h);
  return h.fuso !== salvo.fuso || JSON.stringify(janelas) !== JSON.stringify(conferirHorarios(horariosSalvos(salvo)).janelas);
}

// ---- Configuração: dias sem atendimento ----

export const hojeNoFuso = (fuso: string, agora: Date = new Date()): string => {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(agora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return parte('year') ? `${parte('year')}-${parte('month')}-${parte('day')}` : hojeIso(agora);
};

/** As que ainda valem, na ordem do calendário. */
export const excecoesQueValem = (excecoes: readonly ExcecaoDeAtendimento[], hoje: string): ExcecaoDeAtendimento[] =>
  excecoes.filter((e) => e.ate >= hoje).sort((a, b) => a.de.localeCompare(b.de) || a.ate.localeCompare(b.ate));

/** O período na folha: `ate` nulo enquanto só o primeiro dia foi tocado. */
export interface PeriodoEscolhido { de: string; ate: string | null }

/** Primeiro toque começa, o segundo fecha (em qualquer ordem) e o terceiro recomeça. */
export function escolherDia(atual: PeriodoEscolhido | null, dia: string): PeriodoEscolhido {
  if (!atual || atual.ate) return { de: dia, ate: null };
  return dia < atual.de ? { de: dia, ate: atual.de } : { de: atual.de, ate: dia };
}

export const excecaoNoDia = (excecoes: readonly ExcecaoDeAtendimento[], dia: string): boolean =>
  excecoes.some((e) => e.de <= dia && dia <= e.ate);

export const diasDaExcecao = (e: ExcecaoDeAtendimento): number => (Date.parse(e.ate) - Date.parse(e.de)) / 86_400_000 + 1;

/** "25/12/2027", "18 a 22/01/2027", "28/01 a 03/02/2027" ou "28/12/2027 a 03/01/2028". */
export function textoDaExcecao({ de, ate }: ExcecaoDeAtendimento): string {
  if (de === ate) return dataParaTela(de);
  const inicio = de.slice(0, 7) === ate.slice(0, 7) ? dataParaTela(de).slice(0, 2)
    : de.slice(0, 4) === ate.slice(0, 4) ? dataParaTela(de).slice(0, 5) : dataParaTela(de);
  return `${inicio} a ${dataParaTela(ate)}`;
}

// ---- Configuração: links ----

export interface RascunhoDoLink {
  nome: string;
  duracao: string;
  intervalo: string;
  antecedencia: string;
  dias: string;
  local: string;
}

export const LINK_NOVO: RascunhoDoLink = { nome: '', duracao: '60', intervalo: '0', antecedencia: '12', dias: '14', local: '' };

export const rascunhoDoLink = (link: LinkDeReserva): RascunhoDoLink => ({
  nome: link.nome,
  duracao: String(link.duracaoMinutos),
  intervalo: String(link.intervaloMinutos),
  antecedencia: String(link.antecedenciaHoras),
  dias: String(link.diasAFrente),
  local: link.local ?? '',
});

const NUMEROS = {
  duracao: [10, 480], intervalo: [0, 240], antecedencia: [0, 720], dias: [1, 60],
} as const;

export function linkDigitado(r: RascunhoDoLink): { corpo?: LinkDeReservaCorpo; erros: Partial<RascunhoDoLink> } {
  const erros: Partial<RascunhoDoLink> = {};
  if (!r.nome.trim()) erros.nome = 'Informe o tipo de atendimento.';
  for (const [campo, [minimo, maximo]] of Object.entries(NUMEROS) as [keyof typeof NUMEROS, readonly [number, number]][]) {
    const texto = r[campo].trim();
    const valor = Number(texto);
    if (!/^\d+$/.test(texto) || valor < minimo || valor > maximo) erros[campo] = `De ${minimo} a ${maximo}.`;
  }
  if (Object.keys(erros).length) return { erros };
  return {
    erros,
    corpo: {
      nome: r.nome.trim(),
      duracaoMinutos: Number(r.duracao),
      intervaloMinutos: Number(r.intervalo),
      antecedenciaHoras: Number(r.antecedencia),
      diasAFrente: Number(r.dias),
      local: r.local.trim() || null,
    },
  };
}

/** As opções prontas da folha do link; "Outra" abre o número, com os limites de {@link linkDigitado}. */
export const DURACOES_PRONTAS = [30, 45, 60, 90] as const;
export const PAUSAS_PRONTAS = [0, 10, 15, 30] as const;
export const ANTECEDENCIAS_PRONTAS = [0, 1, 2, 4, 6, 12, 24, 48, 72] as const;
export const DIAS_PRONTOS = [7, 14, 21, 30, 45, 60] as const;

const NO_DIA = ['na segunda', 'na terça', 'na quarta', 'na quinta', 'na sexta', 'no sábado', 'no domingo'] as const;

/**
 * Os inícios que o link oferece num dia, pela conta da API (`HorariosLivres`): de cada janela, um início a cada duração +
 * pausa, enquanto o atendimento inteiro couber. Dia = o primeiro da semana em que cabe algum; `null` sem horários salvos
 * ou com número fora da faixa.
 */
export function exemploDeHorarios(janelas: readonly JanelaDeAtendimento[], r: Pick<RascunhoDoLink, 'duracao' | 'intervalo'>): { dia: string; horas: string[] } | null {
  const { erros } = linkDigitado({ ...LINK_NOVO, ...r });
  const { semana } = horariosSalvos({ fuso: '', janelas });
  const primeiro = semana.findIndex((d) => d.ligado);
  if (erros.duracao || erros.intervalo || primeiro < 0) return null;
  const duracao = Number(r.duracao);
  const passo = duracao + Number(r.intervalo);
  const porDia = semana.map((d) => d.trechos.flatMap((t) => {
    const fim = minutosDaHora(t.fim) ?? 0;
    const horas: string[] = [];
    for (let m = minutosDaHora(t.inicio) ?? fim; m + duracao <= fim; m += passo) horas.push(horaDosMinutos(m));
    return horas;
  }));
  const comHorario = porDia.findIndex((horas) => horas.length > 0);
  const dia = comHorario < 0 ? primeiro : comHorario;
  return { dia: NO_DIA[dia], horas: porDia[dia] };
}
