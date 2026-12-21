import type { ConteudoDieta, Refeicao, Serie, Sessao } from '../api/tipos';
import { totaisSemTrabalho, partesDaSessao } from './abasDasSessoes';
import { dataEmBrasilia } from './agendaPresencial';
import {
  agrupar, descreverGrupo, faixa, modoDoGrupo, textoCardio, textoCarga, textoDosPercentuaisDoGrupo, textoEsforcoDoGrupo, textoTecnica,
} from './agrupamento';
import { textoDeBlocos } from './blocos';
import type { CorDoTipoDeSerie } from './coresDeSerie';
import { corDoTipoDeSerie } from './corDaSerie';
import { dataSemAnoCorrente } from './datasRelativas';
import { normalizarDieta, somar, type TotaisComFibra } from './dieta';
import { DIAS_CURTOS, DIAS_SEMANA, normalizarTreino } from './editorTreino';
import { ergogenicosPreenchidos } from './ergogenicos';
import { hojeIso } from './formatos';
import { nomeCurtoDoTipo, nomesCurtosDosTipos } from './inspetorDoTreino';
import { quantidadeParaTela } from './listaDeCompras';
import { nomeDoTipo, tipoPorCodigo, tipoTrabalho } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import type { Preferencias } from './preferencias';
import { secoesDaDieta, textoDosDiasCurtos } from './variacoesDaDieta';
import { todasAsSessoes } from './semanasDoTreino';

/**
 * "Prescrição no envio" na revisão da atualização (bloco D de `docs/planos/atualizacao-pasta-e-questionarios.md`; painel
 * reorganizado em `docs/planos/prescricao-no-envio-10-12.md`): o treino e a dieta da pasta desta atualização, só leitura,
 * para o treinador comparar com as respostas sem sair da tela. Pura: decide as abas pela permissão, a contagem de cada
 * aba, o treino por dia com as séries em selos, as refeições e os suplementos agrupados pelo momento. O conteúdo sai dos
 * mesmos formatadores do editor, do PDF e do aluno (`descreverGrupo`, `quantidadeParaTela`); aqui só muda a arrumação.
 */

export type AbaDoPrescrito = 'treino' | 'dieta' | 'suplementos' | 'medicacao';

export const ROTULO_DA_ABA_DO_PRESCRITO: Record<AbaDoPrescrito, string> = {
  treino: 'Treino', dieta: 'Dieta', suplementos: 'Suplementos', medicacao: 'Medicação e ergogênicos',
};

/** As abas da dieta leem o mesmo plano: trocar entre Dieta, Suplementos e Medicação não busca de novo. */
export const TIPO_DA_ABA: Record<AbaDoPrescrito, 'treino' | 'dieta'> = { treino: 'treino', dieta: 'dieta', suplementos: 'dieta', medicacao: 'dieta' };

/**
 * As abas que a pessoa pode ver, na ordem da tela. Sem a permissão a aba SOME (não fica desabilitada). Suplementos e
 * Medicação moram na dieta (`DIETA_LER`); Medicação e ergogênicos pede também `ERGOGENICO_LER`, sem a qual a API nem os envia.
 */
export function abasDoPrescrito(pode: (codigo: string) => boolean): AbaDoPrescrito[] {
  const abas: AbaDoPrescrito[] = [];
  if (pode('TREINO_LER')) abas.push('treino');
  if (pode('DIETA_LER')) abas.push('dieta', 'suplementos');
  if (pode('DIETA_LER') && pode('ERGOGENICO_LER')) abas.push('medicacao');
  return abas;
}

/** Título do cartão: com envio, a versão que o aluno via ao enviar; sem envio (aguardando), a de agora. */
export function tituloDoPrescrito(enviadaEm: string | null): string {
  return enviadaEm ? 'Prescrição no envio' : 'Prescrição atual';
}

/** A linha de explicação do cartão. A data do envio é o dia em Brasília (o instante à noite não vira o dia seguinte em UTC). */
export function descricaoDoPrescrito(enviadaEm: string | null, hoje: string = hojeIso()): string {
  if (!enviadaEm) return 'O que o aluno tem agora: ele ainda não enviou esta atualização.';
  return `O que o aluno tinha quando enviou esta atualização · enviada em ${dataSemAnoCorrente(dataEmBrasilia(enviadaEm), hoje)}`;
}

/**
 * Contagem no selo ao lado do nome da aba ("Treino 7"; 11/12, antes "Treino · 7 dias", que não cabia); `vazia` = a aba não
 * tem nada a mostrar (fica apagada, mas abre).
 */
export interface ContagemDaAba { numero: number | null; vazia: boolean }

/**
 * Contagem da aba pelo conteúdo da versão do tipo dela: `undefined` = ainda buscando (sem contagem), `null` = nada
 * publicado (apagada, sem número). Treino: as sessões (dias ou treinos). Dieta: as refeições ou, com variações por dia,
 * as variações. Suplementos e Medicação: quantos itens preenchidos.
 */
export function contagemDaAba(aba: AbaDoPrescrito, conteudo: unknown): ContagemDaAba | null {
  if (conteudo === undefined) return null;
  if (conteudo === null) return { numero: null, vazia: true };
  if (aba === 'treino') {
    const sessoes = todasAsSessoes(normalizarTreino(conteudo));
    return { numero: sessoes.length, vazia: sessoes.length === 0 };
  }
  const dieta = dietaLida(conteudo);
  if (aba === 'dieta') {
    const secoes = secoesDaDieta(dieta);
    const refeicoes = secoes.reduce((n, s) => n + s.refeicoes.length, 0);
    return { numero: secoes.length > 1 ? secoes.length : refeicoes, vazia: refeicoes === 0 };
  }
  const grupos = aba === 'suplementos' ? suplementosDoPrescrito(dieta) : medicacaoDoPrescrito(dieta);
  const n = grupos.reduce((t, g) => t + g.itens.length, 0);
  return { numero: n, vazia: n === 0 };
}

// ---------------------------------------------------------------- treino

/**
 * Um grupo de séries iguais num selo: o texto curto, o inteiro (dica e leitor de tela) e a cor do tipo (chave da paleta ou o
 * HEX do treinador, `corDoTipoDeSerie`; nula = neutro).
 */
export interface SeloDaSerie { chave: string; texto: string; dica: string; cor: CorDoTipoDeSerie | null }

/** O que muda a cor dos selos: o modo daltônico troca a cor do tipo pela paleta distinguível (`useTema().preferencias`). */
type PreferenciasDaCor = Pick<Preferencias, 'modoDaltonico'>;
export interface ExercicioDoPrescrito { chave: string; nome: string; selos: SeloDaSerie[] }
export interface DiaDoPrescrito {
  chave: string;
  /** "Segunda · Inferiores"; sem dia fixo, o nome ("Treino A"). */
  titulo: string;
  /** Texto do atalho: "Seg" (o dia fixo ou, sem ele, o dia no começo do nome); sem dia nenhum, o nome. */
  atalho: string;
  /** O chip do atalho (`docs/planos/chips-prescricao-no-envio.md`): tipo (ícone), dia curto e nome, como a aba do editor. */
  tipo: Sessao['tipo'];
  dia: string | null;
  nome: string;
  /** Só `DESCANSO`: o chip fica sem contagem, como no editor. */
  descanso: boolean;
  /** Dia de folga: uma linha só (`linhaDaFolga`), sem bloco. */
  folga: boolean;
  /** "6 exercícios · 18 séries". */
  totais: string;
  exercicios: ExercicioDoPrescrito[];
  /** Só na folga: "Sábado · Off · Cardio 1× 50 min". */
  linhaDaFolga: string | null;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const DIAS_SEM_ACENTO = DIAS_SEMANA.map(semAcento);

/**
 * O dia curto pelo começo do nome da sessão sem dia fixo ("Quinta - Inferiores", "Segunda-feira") → "Qui", "Seg"; `null`
 * se o nome não começa por um dia (o "Quintal" não conta: o dia termina no fim da palavra).
 */
export function diaNoComecoDoNome(nome: string): string | null {
  const t = semAcento(nome.trim());
  const i = DIAS_SEM_ACENTO.findIndex((d) => t.startsWith(d) && !/[a-z0-9]/.test(t.charAt(d.length)));
  return i < 0 ? null : DIAS_CURTOS[i];
}

/** "10 a 15" → "10–15" e "85% a 90%" → "85–90%"; só nos números que o app escreve (a observação do treinador fica como está). */
const comTravessao = (texto: string) => texto.replace(/(\d+(?:,\d+)?)(%?) a (\d+(?:,\d+)?)\2/g, '$1–$3$2');

/**
 * Sigla da metodologia padrão pelo nome por extenso que a explicação dela traz no começo ("Feeder set: …" → "FS"), em
 * minúsculas. Só o trecho curto antes do primeiro ":" sem ponto antes (a explicação do Top set tem "Máquinas:" no meio).
 */
const SIGLA_DO_EXTENSO = new Map(CONFIGURACAO_PADRAO.tipos.flatMap((t) => {
  const extenso = /^([^:.]{1,30}):/.exec(t.explicacao ?? '')?.[1].trim();
  return extenso ? [[extenso.toLocaleLowerCase('pt-BR'), t.nome] as const] : [];
}));

/**
 * O nome do tipo no selo, nos tipos da metodologia: por extenso no PC (o nome configurado, "Feeder set", "Aquecimento");
 * no celular (`curto`), a sigla da metodologia padrão para o mesmo nome ("Feeder set" → "FS", "Working set" → "WS") e o
 * resto abreviado como no editor (`nomesCurtosDosTipos`: "Aquecimento" → "Aquec."). Decisão do Gustavo de 11/12.
 */
export function nomesDosTiposNoSelo(nomes: readonly string[], curto: boolean): string[] {
  if (!curto) return nomes.map((n) => n.trim());
  return nomesCurtosDosTipos(nomes.map((n) => SIGLA_DO_EXTENSO.get(n.trim().toLocaleLowerCase('pt-BR')) ?? n));
}

/**
 * Selos das séries de um exercício: um por grupo de séries iguais (`agrupar`), com o mesmo conteúdo do `descreverGrupo`
 * (técnica, blocos do Cluster, cardio, AMRAP, carga, esforço e observação), mas curto: "3× 3–5 · FS 50% · 70% · 85–90% WS".
 * O tipo sai por `nomesDosTiposNoSelo` (por extenso no PC, abreviado no celular); a dica é o texto inteiro.
 */
export function selosDasSeries(series: Serie[], config: Parameters<typeof descreverGrupo>[1], curto: boolean, preferencias?: PreferenciasDaCor): SeloDaSerie[] {
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const nomes = cfg.tipos.map((t) => t.nome.trim());
  const doSelo = nomesDosTiposNoSelo(nomes, curto);
  const doTipo = (nome: string) => doSelo[nomes.indexOf(nome.trim())] ?? (curto ? nomeCurtoDoTipo(nome) : nome.trim());
  const ws = tipoTrabalho(cfg);
  const wsNoSelo = ws ? doTipo(ws) : null;
  return agrupar(series).map((g) => {
    const p = g.series[0];
    const n = g.series.length;
    const base = { chave: p.uid || `grupo-${g.inicio}`, dica: descreverGrupo(g, cfg) };
    if (p.cardio) return { ...base, texto: `${n}× ${textoCardio(p.cardio)}`, cor: null };
    const tecnica = textoTecnica(p.tecnica, cfg, false);
    const blocos = p.tecnica?.tipo === 'CLUSTER' && p.tecnica.blocos?.length ? ` (${textoDeBlocos(p.tecnica.blocos)})` : '';
    const nome = nomeDoTipo(cfg, p.tipo);
    const ligacao = p.tecnica?.tipo === 'CLUSTER' ? ' com ' : ' + ';
    const quem = nome ? `${doTipo(nome)}${tecnica ? `${ligacao}${tecnica}` : ''}` : tecnica || 'Série';
    const reps = p.amrap ? 'AMRAP' : comTravessao(faixa(p));
    let texto = `${n}×${reps ? ` ${reps}` : ''}${blocos} · ${quem}`;
    if (modoDoGrupo(g) === 'PERCENTUAL_WS') {
      const percentuais = comTravessao(textoDosPercentuaisDoGrupo(g, cfg, null));
      texto += `${p.tecnica ? ' · ' : ' '}${percentuais}${wsNoSelo ? ` ${wsNoSelo}` : ''}`;
      const esforco = textoEsforcoDoGrupo(g);
      if (esforco) texto += ` · ${esforco}`;
    } else {
      const resto = [comTravessao(textoCarga(p.carga, null)), textoEsforcoDoGrupo(g)].filter(Boolean).join(' · ');
      if (resto) texto += ` · ${resto}`;
    }
    if (p.alvoExtra?.trim()) texto += ` · ${p.alvoExtra.trim()}`;
    const tipo = tipoPorCodigo(cfg, p.tipo);
    return { ...base, texto, cor: corDoTipoDeSerie(p.tipo, tipo?.papel, tipo?.cor, { modoDaltonico: preferencias?.modoDaltonico }) };
  });
}

/**
 * Treino por dia, na ordem do plano. Folga (uma linha) = `DESCANSO`, ou `DESCANSO_ATIVO` sem exercício ou só com cardio;
 * descanso ativo com musculação continua bloco. Sem metodologia na versão vale a padrão (como no editor). `curto` = celular
 * (o tipo da série abreviado nos selos e na linha da folga; ver `nomesDosTiposNoSelo`).
 */
export function treinoDoPrescrito(conteudo: unknown, curto: boolean, preferencias?: PreferenciasDaCor): DiaDoPrescrito[] {
  const treino = normalizarTreino(conteudo);
  const cfg = treino.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  return todasAsSessoes(treino).map((s, i) => {
    const partes = partesDaSessao(s, i);
    const titulo = s.diaSemana ? `${DIAS_SEMANA[s.diaSemana - 1]} · ${partes.nome}` : partes.nome;
    const exercicios = s.exercicios.map((e, j) => ({
      chave: e.uid || `${i}-${j}`, nome: e.nome.trim() || 'Exercício', selos: selosDasSeries(e.series, cfg, curto, preferencias),
    }));
    const soCardio = s.exercicios.every((e) => e.modalidade === 'CARDIO' || (e.series.length > 0 && e.series.every((x) => x.cardio)));
    const folga = s.tipo === 'DESCANSO' || (s.tipo === 'DESCANSO_ATIVO' && soCardio);
    const series = s.exercicios.reduce((t, e) => t + e.series.length, 0);
    return {
      chave: s.uid || `sessao-${i}`,
      titulo,
      atalho: partes.dia ?? diaNoComecoDoNome(s.nome) ?? partes.nome,
      tipo: s.tipo,
      dia: partes.dia,
      nome: partes.nome,
      descanso: partes.descanso,
      folga,
      totais: totaisSemTrabalho({ exercicios: s.exercicios.length, series }),
      exercicios,
      linhaDaFolga: folga ? [titulo, ...exercicios.map((e) => [e.nome, ...e.selos.map((x) => x.texto)].join(' '))].join(' · ') : null,
    };
  });
}

// ---------------------------------------------------------------- dieta

export interface LinhaDoPrescrito { chave: string; nome: string; detalhe: string | null }

export interface RefeicaoDoPrescrito {
  chave: string;
  nome: string;
  /** Atalho no topo da aba: "R1"; com variações por dia, "V2 R1" (o mesmo "R1" em duas variações seria ambíguo). */
  atalho: string;
  /** O nome inteiro do atalho (dica e leitor de tela): "Café da manhã", com a variação na frente quando houver. */
  tituloDoAtalho: string;
  horario: string | null;
  /** Itens da primeira opção ("Arroz branco" · "100 g"); a quantidade ausente fica `null`, nunca inventada. */
  itens: LinhaDoPrescrito[];
  /** Quantas opções além da primeira (o aluno escolhe uma; o total soma só a primeira). */
  outrasOpcoes: number;
  /** Valores da opção A (`somar`, com o "parcial"); `null` sem itens. */
  totais: TotaisComFibra | null;
}
export interface SecaoDoPrescrito {
  chave: string;
  /** Variação por dia da semana ("Dia de treino · Seg, Qua e Sex"); `null` sem variação. */
  rotulo: string | null;
  refeicoes: RefeicaoDoPrescrito[];
  /** Para o total do dia (`totalDoDia`), calculado na tela com a peça dos valores. */
  paraOTotal: Refeicao[];
}

/** Dieta: uma seção por variação (ou uma só), refeições com os itens da primeira opção. */
export function dietaDoPrescrito(c: ConteudoDieta): SecaoDoPrescrito[] {
  const secoes = secoesDaDieta(c);
  return secoes.map((s, i) => {
    const variacao = s.rotulo === null ? null : s.rotulo.trim() || `Variação ${i + 1}`;
    return {
    chave: s.uid ?? `secao-${i}`,
    rotulo: variacao === null ? null : `${variacao} · ${textoDosDiasCurtos(s.dias)}`,
    paraOTotal: s.refeicoes,
    refeicoes: s.refeicoes.map((r, j) => {
      const itens = r.opcoes[0]?.itens ?? [];
      const nome = r.nome.trim() || `Refeição ${j + 1}`;
      return {
        chave: r.uid || `${i}-${j}`,
        nome,
        atalho: secoes.length > 1 ? `V${i + 1} R${j + 1}` : `R${j + 1}`,
        tituloDoAtalho: variacao === null ? nome : `${variacao} · ${nome}`,
        horario: r.horario?.trim() || null,
        outrasOpcoes: Math.max(0, r.opcoes.length - 1),
        totais: itens.length ? somar(itens) : null,
        itens: itens.map((it, k) => ({
          chave: it.uid || `${i}-${j}-${k}`,
          nome: it.nome.trim() || 'Item',
          detalhe: it.quantidade == null ? null : quantidadeParaTela(it.quantidade, it.unidade),
        })),
      };
    }),
    };
  });
}

/** Itens com o mesmo momento ("Primeira refeição"), na ordem em que o momento aparece primeiro; sem momento, por último. */
export interface GrupoPorMomento { chave: string; momento: string; itens: LinhaDoPrescrito[] }

export const SEM_MOMENTO = 'Sem horário definido';

function porMomento<T>(itens: T[], momento: (t: T) => string, linha: (t: T, i: number) => LinhaDoPrescrito): GrupoPorMomento[] {
  const grupos = new Map<string, GrupoPorMomento>();
  itens.forEach((t, i) => {
    const texto = momento(t).trim();
    const chave = texto.toLocaleLowerCase('pt-BR');
    const grupo = grupos.get(chave) ?? { chave: chave || '-', momento: texto || SEM_MOMENTO, itens: [] };
    grupo.itens.push(linha(t, i));
    grupos.set(chave, grupo);
  });
  const sem = grupos.get('');
  return [...grupos.values()].filter((g) => g !== sem).concat(sem ? [sem] : []);
}

const juntar = (partes: (string | null | undefined)[]) => partes.map((p) => (p ?? '').trim()).filter(Boolean).join(' · ') || null;

/** Suplementos pelo momento (o horário que o treinador escreveu); cada item com o nome e a dose. */
export const suplementosDoPrescrito = (c: ConteudoDieta): GrupoPorMomento[] =>
  porMomento(c.suplementacao.filter((s) => s.nome.trim()), (s) => s.horario ?? '',
    (s, i) => ({ chave: s.uid || `sup-${i}`, nome: s.nome.trim(), detalhe: juntar([s.dose]) }));

/** Medicação e ergogênicos (dado sensível): só as linhas preenchidas, pelo momento; nome, concentração e dose. */
export const medicacaoDoPrescrito = (c: ConteudoDieta): GrupoPorMomento[] =>
  porMomento(ergogenicosPreenchidos(c.ergogenicos), (e) => e.horario ?? '', (e, i) => ({
    chave: e.uid || `erg-${i}`,
    nome: e.nome.trim() || e.principioAtivo.trim() || 'Item',
    detalhe: juntar([e.concentracao, e.dose]),
  }));

/** O conteúdo da versão da dieta como as regras acima o leem (versão antiga sem campos novos fica completa). */
export const dietaLida = (conteudo: unknown): ConteudoDieta => normalizarDieta(conteudo);
