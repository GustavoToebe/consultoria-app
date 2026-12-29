/**
 * Reserva online (E6b): os horários no fuso do profissional e os formulários (contato, janelas, datas sem atendimento e
 * link). Regra pura; o servidor confere tudo de novo.
 */
import { emailValido } from '@plataforma/web';

import type {
  ExcecaoDeAtendimento, JanelaDeAtendimento, LinkDeReserva, LinkDeReservaCorpo,
} from '../api/reserva';
import { horaDosMinutos, minutosDaHora } from './agendaPresencial';
import { dataParaTela, plural } from './formatos';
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

export const rotuloDoFuso = (fuso: string): string => FUSOS_DO_BRASIL.find((f) => f.valor === fuso)?.rotulo ?? fuso;

const formatado = (fuso: string, instante: string, opcoes: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, ...opcoes }).format(new Date(instante));

/** Hoje (`AAAA-MM-DD`) no fuso do profissional. */
export const hojeNoFuso = (fuso: string, agora: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);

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

/** HH:MM enquanto a pessoa digita; vazio até ela preencher. */
export interface TrechoDoDia { inicio: string; fim: string }

/** Um dia da semana na tela (posição 0 = segunda). Desligado guarda os trechos: religar antes de salvar os traz de volta. */
export interface DiaDeAtendimento { ligado: boolean; trechos: TrechoDoDia[] }

export type ErroDoTrecho = { campo: 'inicio' | 'fim'; texto: string } | null;

/** O que um dia ligado pela primeira vez traz para a pessoa ajustar; nada é gravado antes de Salvar. */
export const TRECHOS_SUGERIDOS: readonly TrechoDoDia[] = [{ inicio: '08:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }];
/** O teto de `DisponibilidadeRequest` na API. */
export const JANELAS_MAXIMAS = 50;
export const EXCECOES_MAXIMAS = 100;

export const diasDasJanelas = (janelas: readonly JanelaDeAtendimento[]): DiaDeAtendimento[] =>
  DIAS_DA_SEMANA.map((_, i) => {
    const trechos = janelas.filter((j) => j.dia === i + 1).map((j) => ({ inicio: j.inicio.slice(0, 5), fim: j.fim.slice(0, 5) }));
    return { ligado: trechos.length > 0, trechos };
  });

const noDia = (dias: readonly DiaDeAtendimento[], i: number, mudar: (d: DiaDeAtendimento) => DiaDeAtendimento) =>
  dias.map((d, k) => (k === i ? mudar(d) : d));

const copia = (trechos: readonly TrechoDoDia[]) => trechos.map((t) => ({ ...t }));

/** Liga ou desliga. Dia sem trecho nasce com os do último dia mexido (`modelo`) ou, sem nenhum, com os sugeridos. */
export function alternarDia(dias: readonly DiaDeAtendimento[], i: number, modelo: number | null): DiaDeAtendimento[] {
  const doModelo = modelo !== null && dias[modelo].ligado && errosDosTrechos(dias[modelo].trechos).every((e) => !e) ? dias[modelo].trechos : [];
  return noDia(dias, i, (d) => ({
    ligado: !d.ligado,
    trechos: d.ligado || d.trechos.length ? d.trechos : copia(doModelo.length ? doModelo : TRECHOS_SUGERIDOS),
  }));
}

export const mudarTrecho = (dias: readonly DiaDeAtendimento[], i: number, t: number, mudanca: Partial<TrechoDoDia>): DiaDeAtendimento[] =>
  noDia(dias, i, (d) => ({ ...d, trechos: d.trechos.map((x, k) => (k === t ? { ...x, ...mudanca } : x)) }));

/** O novo começa uma hora depois do último e dura uma hora; sem espaço no dia, nasce em branco. */
export function adicionarTrecho(dias: readonly DiaDeAtendimento[], i: number): DiaDeAtendimento[] {
  return noDia(dias, i, (d) => {
    const ultimo = Math.max(...d.trechos.map((t) => minutosDaHora(t.fim) ?? 0));
    const cabe = ultimo > 0 && ultimo + 120 < 24 * 60;
    return { ...d, trechos: [...d.trechos, cabe ? { inicio: horaDosMinutos(ultimo + 60), fim: horaDosMinutos(ultimo + 120) } : { inicio: '', fim: '' }] };
  });
}

/** Tirar o único trecho desliga o dia. */
export const removerTrecho = (dias: readonly DiaDeAtendimento[], i: number, t: number): DiaDeAtendimento[] =>
  noDia(dias, i, (d) => { const trechos = d.trechos.filter((_, k) => k !== t); return { ligado: trechos.length > 0, trechos }; });

export const copiarDia = (dias: readonly DiaDeAtendimento[], de: number, para: readonly number[]): DiaDeAtendimento[] =>
  dias.map((d, k) => (k !== de && para.includes(k) ? { ligado: true, trechos: copia(dias[de].trechos) } : d));

export const HORA_INVALIDA = 'Use HH:MM, de 00:00 a 23:59.';

/** O primeiro problema de cada trecho, no campo certo. O que se sobrepõe marca o segundo dos dois. */
export function errosDosTrechos(trechos: readonly TrechoDoDia[]): ErroDoTrecho[] {
  return trechos.map((t, k) => {
    const inicio = minutosDaHora(t.inicio);
    const fim = minutosDaHora(t.fim);
    if (inicio === null) return { campo: 'inicio', texto: HORA_INVALIDA };
    if (fim === null) return { campo: 'fim', texto: HORA_INVALIDA };
    if (fim <= inicio) return { campo: 'fim', texto: 'O fim precisa ser depois do início.' };
    const bate = trechos.slice(0, k).some((o) => { const a = minutosDaHora(o.inicio); const b = minutosDaHora(o.fim); return a !== null && b !== null && a < fim && b > inicio; });
    return bate ? { campo: 'inicio', texto: 'Este horário se sobrepõe a outro do mesmo dia.' } : null;
  });
}

/** O que vai para a API: só os dias ligados, na ordem do relógio. */
export const janelasDosDias = (dias: readonly DiaDeAtendimento[]): JanelaDeAtendimento[] =>
  dias.flatMap((d, i) => (d.ligado ? [...d.trechos].sort((a, b) => a.inicio.localeCompare(b.inicio)).map((t) => ({ dia: i + 1, ...t })) : []));

export const comErro = (dias: readonly DiaDeAtendimento[]): boolean => dias.some((d) => d.ligado && errosDosTrechos(d.trechos).some(Boolean));

export const mesmasJanelas = (a: readonly JanelaDeAtendimento[], b: readonly JanelaDeAtendimento[]): boolean =>
  JSON.stringify(janelasDosDias(diasDasJanelas(a))) === JSON.stringify(janelasDosDias(diasDasJanelas(b)));

/** Minutos de atendimento do dia, só com os trechos que já valem. */
export const minutosDoDia = (d: DiaDeAtendimento): number => {
  if (!d.ligado) return 0;
  const erros = errosDosTrechos(d.trechos);
  return d.trechos.reduce((soma, t, k) => (erros[k] ? soma : soma + (minutosDaHora(t.fim) ?? 0) - (minutosDaHora(t.inicio) ?? 0)), 0);
};

/** "8 h", "7 h 30", "45 min". */
export const textoDosMinutos = (minutos: number): string => {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
};

/** "08:00 às 12:00 · 14:00 às 18:00". */
export const textoDoDia = (d: DiaDeAtendimento): string =>
  (d.ligado ? d.trechos.map((t) => `${t.inicio || '--:--'} às ${t.fim || '--:--'}`).join(' · ') : 'Não atende');

/** Os inícios de um dia, com a conta de `HorariosLivres` na API (sem a antecedência nem o que já está ocupado). */
export function iniciosDoDia(janelas: readonly JanelaDeAtendimento[], dia: number, duracao: number, intervalo: number): string[] {
  if (!(duracao > 0) || intervalo < 0) return [];
  return janelas.filter((j) => j.dia === dia).flatMap((j) => {
    const fim = minutosDaHora(j.fim.slice(0, 5)) ?? 0;
    const inicios: string[] = [];
    for (let m = minutosDaHora(j.inicio.slice(0, 5)) ?? fim; m + duracao <= fim; m += duracao + intervalo) inicios.push(horaDosMinutos(m));
    return inicios;
  });
}

const EXEMPLOS_A_VISTA = 8;

/** "Exemplo na segunda" do link, no primeiro dia com horário; `null` sem nenhum horário salvo. */
export function exemploDeInicios(janelas: readonly JanelaDeAtendimento[], duracao: number, intervalo: number): { titulo: string; texto: string } | null {
  const dia = Math.min(...janelas.map((j) => j.dia));
  if (!Number.isFinite(dia) || !(duracao > 0)) return null;
  const inicios = iniciosDoDia(janelas, dia, duracao, intervalo);
  const nome = DIAS_DA_SEMANA[dia - 1].toLowerCase();
  const resto = inicios.length - EXEMPLOS_A_VISTA;
  return {
    titulo: `Exemplo ${dia >= 6 ? 'no' : 'na'} ${nome}`,
    texto: inicios.length === 0 ? 'Nenhum horário: a duração não cabe nos horários deste dia.'
      : `${inicios.slice(0, EXEMPLOS_A_VISTA).join(' · ')}${resto > 0 ? ` e mais ${resto}` : ''}`,
  };
}

// ---- Configuração: dias sem atendimento ----

export const textoDaExcecao = (e: ExcecaoDeAtendimento): string =>
  e.de === e.ate ? dataParaTela(e.de) : `${dataParaTela(e.de)} a ${dataParaTela(e.ate)}`;

export const diasDaExcecao = (e: ExcecaoDeAtendimento): number => (Date.parse(e.ate) - Date.parse(e.de)) / 86_400_000 + 1;

/** As que ainda valem, da mais próxima à mais distante; a que já passou some da tela e sai na próxima gravação. */
export const excecoesAFrente = (excecoes: readonly ExcecaoDeAtendimento[], hoje: string): ExcecaoDeAtendimento[] =>
  excecoes.filter((e) => e.ate >= hoje).sort((a, b) => a.de.localeCompare(b.de));

export const semAtendimento = (excecoes: readonly ExcecaoDeAtendimento[], data: string): boolean => excecoes.some((e) => e.de <= data && data <= e.ate);

/** Primeiro toque: um dia. Segundo toque num dia depois: o intervalo. Tocar antes do começo, ou com um intervalo pronto, recomeça. */
export function tocarNoIntervalo(atual: ExcecaoDeAtendimento | null, data: string): ExcecaoDeAtendimento {
  return atual && atual.de === atual.ate && data > atual.de ? { de: atual.de, ate: data } : { de: data, ate: data };
}

export interface DiaDoMesDaReserva { data: string; dia: number; rotulo: string; hoje: boolean; passou: boolean; atende: boolean; sem: boolean }

/** O mês (`AAAA-MM`) de segunda a domingo, com as casas vazias das pontas. */
export function mesDaReserva(mes: string, excecoes: readonly ExcecaoDeAtendimento[], janelas: readonly JanelaDeAtendimento[], hoje: string): (DiaDoMesDaReserva | null)[][] {
  const [ano, m] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const casas: (DiaDoMesDaReserva | null)[] = Array.from({ length: (new Date(Date.UTC(ano, m - 1, 1)).getUTCDay() + 6) % 7 }, () => null);
  for (let dia = 1; dia <= total; dia++) {
    const data = `${mes}-${String(dia).padStart(2, '0')}`;
    const daSemana = (new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7;
    const sem = semAtendimento(excecoes, data);
    const atende = janelas.some((j) => j.dia === daSemana + 1);
    casas.push({
      data, dia, hoje: data === hoje, passou: data < hoje, atende, sem,
      rotulo: `${DIAS_DA_SEMANA[daSemana]}, ${dataParaTela(data)}${data === hoje ? ', hoje' : ''}${sem ? ', sem atendimento' : atende ? '' : ', não atende'}`,
    });
  }
  while (casas.length % 7) casas.push(null);
  return Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7));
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

/** Opções prontas do link; qualquer outro número entra por "Outra". */
export const OPCOES_DO_LINK = {
  duracao: [['30', '30 min'], ['45', '45 min'], ['60', '1 h'], ['90', '1 h 30']],
  intervalo: [['0', 'Sem pausa'], ['10', '10 min'], ['15', '15 min'], ['30', '30 min']],
  antecedencia: [['0', 'Sem antecedência'], ['2', '2 horas'], ['12', '12 horas'], ['24', '1 dia'], ['48', '2 dias']],
  dias: [['7', '7 dias'], ['14', '14 dias'], ['30', '30 dias'], ['60', '60 dias']],
} as const satisfies Record<keyof typeof NUMEROS, readonly (readonly [string, string])[]>;

export type NumeroDoLink = keyof typeof NUMEROS;
export const ehOpcaoPronta = (campo: NumeroDoLink, valor: string): boolean => OPCOES_DO_LINK[campo].some(([v]) => v === valor.trim());

/** O que o cartão do link mostra, na ordem. */
export const detalhesDoLink = (l: LinkDeReserva): { duracao: string; local: string | null; alcance: string; regras: string } => ({
  duracao: textoDosMinutos(l.duracaoMinutos),
  local: l.local,
  alcance: `Até ${plural(l.diasAFrente, 'dia', 'dias')} à frente`,
  regras: [
    l.intervaloMinutos ? `Pausa de ${textoDosMinutos(l.intervaloMinutos)}` : 'Sem pausa',
    l.antecedenciaHoras ? `antecedência de ${l.antecedenciaHoras} h` : 'sem antecedência',
  ].join(' · '),
});
