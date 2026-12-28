/**
 * Reserva online (E6b): os horários no fuso do profissional e os formulários (contato, janelas, datas sem atendimento e
 * link). Regra pura; o servidor confere tudo de novo.
 */
import { emailValido } from '@plataforma/web';

import type {
  ExcecaoDeAtendimento, JanelaDeAtendimento, LinkDeReserva, LinkDeReservaCorpo,
} from '../api/reserva';
import { dataDaTela, dataParaTela, plural } from './formatos';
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

/** Um dia da semana na tela: os trechos como texto ("08:00-12:00, 14:00-18:00"); vazio = não atende. */
export function textosDasJanelas(janelas: readonly JanelaDeAtendimento[]): string[] {
  return DIAS_DA_SEMANA.map((_, i) =>
    janelas.filter((j) => j.dia === i + 1).map((j) => `${j.inicio.slice(0, 5)}-${j.fim.slice(0, 5)}`).join(', '));
}

const TRECHO = /^([01]?\d|2[0-3])[:h]([0-5]\d)\s*(?:-|–|às|a)\s*([01]?\d|2[0-3])[:h]([0-5]\d)$/i;
export const FORMATO_DOS_TRECHOS = 'Use o formato 08:00-12:00, separando os trechos com vírgula.';

/** Os textos dos sete dias em janelas; o erro fica no dia (posição 0 = segunda). */
export function janelasDosTextos(textos: readonly string[]): { janelas: JanelaDeAtendimento[]; erros: (string | null)[] } {
  const janelas: JanelaDeAtendimento[] = [];
  const erros = textos.map((texto, i) => {
    const doDia: JanelaDeAtendimento[] = [];
    for (const parte of texto.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
      const m = TRECHO.exec(parte);
      if (!m) return FORMATO_DOS_TRECHOS;
      const janela = { dia: i + 1, inicio: `${m[1].padStart(2, '0')}:${m[2]}`, fim: `${m[3].padStart(2, '0')}:${m[4]}` };
      if (janela.fim <= janela.inicio) return 'O fim precisa ser depois do início.';
      if (doDia.some((o) => o.inicio < janela.fim && o.fim > janela.inicio)) return 'Os trechos deste dia se sobrepõem.';
      doDia.push(janela);
    }
    janelas.push(...doDia);
    return null;
  });
  return { janelas, erros };
}

export const textoDaExcecao = (e: ExcecaoDeAtendimento): string =>
  e.de === e.ate ? dataParaTela(e.de) : `${dataParaTela(e.de)} a ${dataParaTela(e.ate)}`;

/** `ate` vazio = um dia só. */
export function excecaoDigitada(de: string, ate: string): { excecao?: ExcecaoDeAtendimento; erro?: string } {
  const inicio = dataDaTela(de);
  const fim = ate.trim() ? dataDaTela(ate) : inicio;
  if (!inicio || !fim) return { erro: 'Informe as datas como DD/MM/AAAA.' };
  if (fim < inicio) return { erro: 'A data final vem antes da inicial.' };
  return { excecao: { de: inicio, ate: fim } };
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

export const resumoDoLink = (l: LinkDeReserva): string => [
  detalhesDoAtendimento(l.duracaoMinutos, l.local),
  l.intervaloMinutos ? `intervalo de ${l.intervaloMinutos} min` : null,
  `antecedência de ${l.antecedenciaHoras} h`,
  `até ${plural(l.diasAFrente, 'dia', 'dias')} à frente`,
].filter(Boolean).join(' · ');
