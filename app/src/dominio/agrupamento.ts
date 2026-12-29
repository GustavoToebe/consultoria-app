import type { Cardio, Carga, CargaDaEtapa, Configuracao, Esforco, ModoDeCarga, Serie, Tecnica } from '../api/tipos';
import { blocosValidos, somaDosBlocos, textoDeBlocos } from './blocos';
import { previaDoBloco } from './cardio';
import { numeroParaTela } from './formatos';
import { explicacaoDoCatalogo } from './catalogoMetodologia';
import { cargaIlegivel, TEXTO_CARGA_ILEGIVEL } from './modoDeCarga';
import { explicacaoDaTecnica, nomeDaTecnica, nomeDoTipo, rotuloDoPapel, tecnicaDescritiva, tipoPorCodigo, tipoTrabalho } from './metodologia';
import { chaveDoPerfil } from './perfilDeResistencia';
import { textoAcimaDaAnterior, textoDaFaixa, textoDosPercentuais } from './percentuais';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Séries consecutivas iguais (tipo, faixa de repetições, forma de carga, esforço, técnica, observação da série) aparecem
 * juntas como na planilha do Saraiva: "3x3 - FS 50% · 70% · 85% a 90% da WS", "1x3 a 6 - WS · 1 RIR", "1x8 - WS + Rest
 * pause 20 s".
 * Os percentuais e o valor do esforço ficam fora da chave: cada série do grupo tem os seus, então pôr ou tirar o RIR de
 * uma série não parte o grupo (da carga fixa entra o `valorKg`). Só a forma RPE entra (série com RPE não se junta a RIR). Sem sugestão e % da WS também não
 * separam (`modoNaChave`): o Aquecimento com % só em parte das séries é um grupo só. No plano elas continuam individuais,
 * cada uma com seu uid.
 */
export interface GrupoDeSeries {
  /** Posição da primeira série do grupo na lista do exercício. */
  inicio: number;
  series: Serie[];
}

const modo = (s: Serie) => s.carga?.modo ?? 'NENHUMA';

/**
 * Forma de carga do grupo. Sem sugestão (`NENHUMA`) e `PERCENTUAL_WS` convivem no mesmo grupo (o Aquecimento decide o % série
 * a série): basta uma série em % para o grupo ser em %; as sem % saem como "—". Os outros modos são iguais em todo o grupo.
 */
export function modoDoGrupo(grupo: { series: readonly Serie[] }): ModoDeCarga {
  return grupo.series.some((s) => modo(s) === 'PERCENTUAL_WS') ? 'PERCENTUAL_WS' : modo(grupo.series[0]);
}

/** Na chave, `NENHUMA` e `PERCENTUAL_WS` valem o mesmo: preencher ou limpar o % de uma série não parte o grupo. */
const modoNaChave = (s: Serie) => (modo(s) === 'NENHUMA' ? 'PERCENTUAL_WS' : modo(s));

/** Técnica na chave do grupo, campo a campo: ausente e nulo contam igual (o servidor devolve todos os campos). */
const chaveTecnica = (t: Tecnica | null | undefined) =>
  t
    ? [
        t.tipo,
        t.pausaSegundos,
        t.pausaRespiracoes,
        t.pausas,
        t.blocos ? t.blocos.join('+') : '',
        t.quedas,
        t.reducaoPercentual,
        t.repsPorQueda,
        t.miniSeries,
        t.repsPorMiniSerie,
        t.repsParciais,
        t.regiao,
        t.repsAssistidas,
        t.cargasDosBlocos ? t.cargasDosBlocos.map(chaveCargaDaEtapa).join('+') : '',
        t.retomadas ? t.retomadas.map((r) => [r?.repsMin ?? '', r?.repsMax ?? '', r?.amrap ? 'A' : '', chaveCargaDaEtapa(r?.carga)].join('/')).join('+') : '',
      ]
        .map((v) => v ?? '')
        .join(',')
    : '';

const chaveCargaDaEtapa = (c: CargaDaEtapa | null | undefined) => (c ? `${c.modo}:${c.percentual ?? ''}` : '');

const chave = (s: Serie) =>
  [
    s.tipo ?? '',
    s.repsMin ?? '',
    s.repsMax ?? '',
    s.amrap ? 'amrap' : '',
    modoNaChave(s),
    modo(s) === 'CARGA_FIXA' ? (s.carga?.valorKg ?? '') : '',
    chaveTecnica(s.tecnica),
    // Só o RPE separa: o resumo do grupo mostra RIR ou RPE, nunca os dois, e perderia o RPE de quem o tem.
    s.esforco?.rpe != null ? 'rpe' : '',
    s.alvoExtra ?? '',
    s.cardio ? JSON.stringify(s.cardio) : '',
    chaveDoPerfil(s.perfilDeResistencia),
  ].join('|');

export function agrupar(series: Serie[]): GrupoDeSeries[] {
  const grupos: GrupoDeSeries[] = [];
  series.forEach((s, i) => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && chave(ultimo.series[0]) === chave(s)) {
      ultimo.series.push(s);
    } else {
      grupos.push({ inicio: i, series: [s] });
    }
  });
  return grupos;
}

/** "3 a 6" ou "3"; vazio quando a série é por tempo (sem repetições). */
export function faixa(s: Pick<Serie, 'repsMin' | 'repsMax'>): string {
  if (s.repsMin === null || s.repsMax === null || s.repsMin === undefined || s.repsMax === undefined) return '';
  return s.repsMin === s.repsMax ? String(s.repsMin) : `${s.repsMin} a ${s.repsMax}`;
}

/** Repetições para exibir: "AMRAP" (o máximo, só quando pedido), a faixa, ou "—" quando a série não tem. */
export function textoDasRepeticoes(s: Pick<Serie, 'repsMin' | 'repsMax' | 'amrap'>): string {
  if (s.amrap) return 'AMRAP';
  return faixa(s) || '—';
}

/** RIR em texto: 0 = "até a falha", 1 = "1 RIR"; vazio sem RIR. */
export function textoRir(e: Esforco | null | undefined): string {
  if (e?.rir == null) return '';
  return e.rir === 0 ? 'até a falha' : `${e.rir} RIR`;
}

/** Esforço em texto: "1 RIR", "até a falha" (RIR 0) ou "RPE 8,5"; vazio sem esforço. */
export function textoEsforco(e: Esforco | null | undefined): string {
  if (!e) return '';
  if (e.rir != null) return textoRir(e);
  return e.rpe != null ? `RPE ${numeroParaTela(e.rpe)}` : '';
}

/**
 * Esforço das séries de um grupo: igual em todas, o texto de sempre ("1 RIR", "até a falha", "RPE 8"); diferente, cada
 * série na sua ordem e sem repetir o nome da forma: "RIR 2, 2, 1" (0 vira "falha": "RIR 2, 1, falha") ou "RPE 7, 8, 8,5".
 * Série sem o esforço que as outras têm entra como "—". Vazio sem esforço em nenhuma.
 */
export function textoEsforcoDoGrupo(grupo: { series: readonly Pick<Serie, 'esforco'>[] }): string {
  const textos = grupo.series.map((s) => textoEsforco(s.esforco));
  if (textos.every((t) => t === textos[0])) return textos[0] ?? '';
  const porRir = grupo.series.some((s) => s.esforco?.rir != null);
  const valores = grupo.series.map((s) => {
    const v = porRir ? s.esforco?.rir : s.esforco?.rpe;
    if (v == null) return '—';
    return porRir && v === 0 ? 'falha' : numeroParaTela(v);
  });
  return `${porRir ? 'RIR' : 'RPE'} ${valores.join(', ')}`;
}

/**
 * Carga em texto curto: "85% da WS", "85% a 90%", "12 kg". Vazio para carga de trabalho e para "sem carga". `nomeDaWs` é o
 * tipo de trabalho da metodologia ("WS"); sem ele, só "85%". Toda faixa sai de `percentuais.textoDaFaixa`: o mesmo
 * texto no editor, no PDF e na meta do aluno.
 */
export function textoCarga(c: Carga | null | undefined, nomeDaWs?: string | null, unidade: UnidadeDeCarga = 'kg'): string {
  // Forma de carga mais nova que o app: o texto fixo no lugar da carga (nunca um valor inventado).
  if (cargaIlegivel(c)) return TEXTO_CARGA_ILEGIVEL;
  const daWs = nomeDaWs ? ` da ${nomeDaWs}` : '';
  switch (c?.modo) {
    case 'PERCENTUAL_WS':
      return `${textoDaFaixa(c.percentualMin, c.percentualMax)}${daWs}`;
    case 'ACIMA_DA_ANTERIOR':
      return textoAcimaDaAnterior(c, unidade);
    case 'CARGA_FIXA':
      return c.valorKg != null ? textoDaCarga(c.valorKg, unidade) : '';
    default:
      return '';
  }
}

/**
 * Percentuais das séries de um grupo, pela forma de carga da primeira: "50% · 70% · 85% a 90% da WS". Faixas iguais
 * saem uma vez só (`textoDosPercentuais`). Vazio nas formas sem percentual. `nomeDaWs` é o "da WS" (padrão: o tipo de
 * trabalho da metodologia; sem ele, sem o "da").
 */
export function textoDosPercentuaisDoGrupo(grupo: { series: readonly Serie[] }, config?: Configuracao | null, nomeDaWs: string | null = tipoTrabalho(config)): string {
  const lista = textoDosPercentuais(grupo.series.map((s) => ({ min: s.carga?.percentualMin, max: s.carga?.percentualMax })));
  return grupo.series.length > 0 && modoDoGrupo(grupo) === 'PERCENTUAL_WS' ? `${lista}${nomeDaWs ? ` da ${nomeDaWs}` : ''}` : '';
}

/**
 * Como o treinador lê o tipo da série no editor: o papel antes do nome configurado ("Preparação · FS", "Trabalho · WS",
 * "Pós-trabalho · Back off"); quando o nome já é o do papel ("Aquecimento") ou o papel é "Outro", só o nome. Tipo fora
 * da metodologia aparece pelo código; série sem tipo (cardio), vazio.
 */
export function rotuloDoTipoDaSerie(config: Configuracao | null | undefined, codigo: string | null | undefined): string {
  const nome = nomeDoTipo(config, codigo);
  const tipo = tipoPorCodigo(config, codigo);
  if (!tipo || tipo.papel === 'OUTRO') return nome;
  const papel = rotuloDoPapel(tipo.papel);
  return chaveDeTexto(papel) === chaveDeTexto(nome) ? nome : `${papel} · ${nome}`;
}

/**
 * Título do grupo de séries no editor (1ª linha do cabeçalho): o tipo como o treinador lê e a técnica, sem números
 * ("Trabalho · WS + Rest pause", "Trabalho · WS com Cluster"). Os números ficam na 2ª linha (`descreverGrupo`).
 */
export function tituloDoGrupoDeSeries(grupo: { series: readonly Serie[] }, config?: Configuracao | null): string {
  const primeira = grupo.series[0];
  if (!primeira) return 'Série sem tipo';
  if (primeira.cardio) return 'Cardio';
  const tipo = rotuloDoTipoDaSerie(config, primeira.tipo) || 'Série sem tipo';
  if (!primeira.tecnica) return tipo;
  const ligacao = primeira.tecnica.tipo === 'CLUSTER' ? ' com ' : ' + ';
  return `${tipo}${ligacao}${nomeDaTecnica(config, primeira.tecnica.tipo)}`;
}

/** Sem acento, sem caixa e sem espaço nas pontas: "Aquecimento" e "aquecimento " são o mesmo nome. */
function chaveDeTexto(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

/** Carga e esforço juntos ("85% da WS · 1 RIR"); vazio para carga de trabalho sem esforço. */
export function textoCargaEEsforco(s: Pick<Serie, 'carga' | 'esforco'>, nomeDaWs?: string | null): string {
  return [textoCarga(s.carga, nomeDaWs), textoEsforco(s.esforco)].filter(Boolean).join(' · ');
}

/** Cardio em texto curto: "30 min · 5 km · ritmo 6:00 · zona 2 · 8× 30 s / 60 s de descanso"; "—" sem nada. */
export function textoCardio(c: Cardio | null | undefined): string {
  if (!c) return '—';
  // O bloco novo (com `modo`) sai como o aluno lê na prévia ("SIT · 6 × 30 s all-out / 3 min · ~25 min"); o legado, igual.
  if (c.modo) return previaDoBloco(c);
  const partes: string[] = [];
  if (c.duracaoMin != null) partes.push(`${c.duracaoMin} min`);
  if (c.distanciaKm != null) partes.push(`${numeroParaTela(c.distanciaKm)} km`);
  if (c.ritmo?.trim()) partes.push(`ritmo ${c.ritmo.trim()}`);
  if (c.zona != null) partes.push(`zona ${c.zona}`);
  const i = c.intervalos;
  if (i) {
    const esforco = i.trabalhoSeg != null ? `${i.trabalhoSeg} s` : '— s';
    const descanso = i.descansoSeg != null ? ` / ${i.descansoSeg} s de descanso` : '';
    partes.push(`${i.voltas ?? '—'}× ${esforco}${descanso}`);
  }
  return partes.length ? partes.join(' · ') : '—';
}

/** Uma linha por bloco de cardio, na ordem do exercício, sem os blocos sem nada (a lista do dia mostrava só o primeiro). */
export const linhasDoCardio = (series: readonly Pick<Serie, 'cardio'>[]): string[] =>
  series.map((s) => (s.cardio ? textoCardio(s.cardio) : '—')).filter((t) => t !== '—');

const n = (v: number | null | undefined) => (v == null ? '—' : String(v));

/** "4 e 2", "4, 2 e 1". */
function listaComE(numeros: readonly number[]): string {
  if (numeros.length <= 1) return numeros.join('');
  return `${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}`;
}

/** Pausa da técnica: "20 s", "5 respirações", "10 s ou 5 respirações" (o tempo primeiro); "— s" quando o treinador ainda não informou. */
export function textoPausa(t: Pick<Tecnica, 'pausaSegundos' | 'pausaRespiracoes'>): string {
  const r = t.pausaRespiracoes != null && t.pausaRespiracoes > 0 ? `${t.pausaRespiracoes} ${t.pausaRespiracoes === 1 ? 'respiração' : 'respirações'}` : '';
  const s = t.pausaSegundos != null && t.pausaSegundos > 0 ? `${t.pausaSegundos} s` : '';
  if (r && s) return `${s} ou ${r}`;
  return r || s || '— s';
}

/**
 * " (o timer conta)" quando a pausa da técnica tem segundos: são eles que o cronômetro do app do aluno conta (no cartão
 * por etapas e no botão da pausa, `tecnicasDoExercicio`), em qualquer técnica (Cluster, Rest-pause, Myo-reps, Drop-set).
 * A pausa só em respirações não tem timer: vazio.
 */
export function marcaDoTimer(t: Pick<Tecnica, 'pausaSegundos'>): string {
  return t.pausaSegundos != null && t.pausaSegundos > 0 ? ' (o timer conta)' : '';
}

/** A pausa com a marca do timer: "15 s ou 3 respirações (o timer conta)"; só respirações, "3 respirações". */
export function textoPausaComTimer(t: Pick<Tecnica, 'pausaSegundos' | 'pausaRespiracoes'>): string {
  return `${textoPausa(t)}${marcaDoTimer(t)}`;
}

const REGIAO_CURTA = { ALONGADA: 'alongadas', ENCURTADA: 'encurtadas', LIVRE: '' } as const;
const REGIAO_POR_EXTENSO = { ALONGADA: ' na parte alongada do movimento', ENCURTADA: ' na parte encurtada do movimento', LIVRE: '' } as const;

/**
 * Técnica em texto curto (editor e PDF), com o nome da metodologia ("Muscle Round") ou o fixo: "Cluster 4+2, 15 s"
 * (sem os blocos quando `comBlocos` é falso: o resumo do grupo já os mostra junto das repetições), "Rest pause 20 s",
 * "Rest pause 15 s, 2 pausas", "Drop-set 2× −20%" ("2×8" com repetições fixas; sem redução fixada, sem o %),
 * "Myo-reps 4×5, 5 respirações", "Partial reps 5 alongadas", "Forced reps 2 assistidas".
 */
export function textoTecnica(t: Tecnica | null | undefined, config?: Configuracao | null, comBlocos = true): string {
  if (!t) return '';
  const nome = nomeDaTecnica(config, t.tipo);
  if (tecnicaDescritiva(t.tipo)) return nome;
  switch (t.tipo) {
    case 'CLUSTER': {
      const blocos = comBlocos && t.blocos?.length ? ` ${textoDeBlocos(t.blocos)},` : '';
      return `${nome}${blocos} ${textoPausa(t)}`;
    }
    case 'DROP_SET': {
      const reducao = t.reducaoPercentual ? ` −${t.reducaoPercentual}%` : '';
      const pausa = t.pausaSegundos ? `, pausa ${t.pausaSegundos} s` : '';
      return `${nome} ${n(t.quedas)}×${t.repsPorQueda ?? ''}${reducao}${pausa}`;
    }
    case 'MYO_REPS':
      return `${nome} ${n(t.miniSeries)}×${n(t.repsPorMiniSerie)}, ${textoPausa(t)}`;
    case 'PARTIAL_REPS': {
      const regiao = t.regiao ? REGIAO_CURTA[t.regiao] : '';
      return `${nome} ${n(t.repsParciais)}${regiao ? ` ${regiao}` : ''}`;
    }
    case 'FORCED_REPS':
      return `${nome} ${n(t.repsAssistidas)} ${t.repsAssistidas === 1 ? 'assistida' : 'assistidas'}`;
    default: {
      const pausas = t.pausas != null && t.pausas > 1 ? `, ${t.pausas} pausas` : '';
      return `${nome} ${textoPausa(t)}${pausas}`;
    }
  }
}

/** Técnica por extenso, como o aluno lê: o que fazer, sem nada além do que o treinador escreveu. */
export function textoTecnicaPorExtenso(t: Tecnica | null | undefined, config?: Configuracao | null): string {
  if (!t) return '';
  const nome = nomeDaTecnica(config, t.tipo);
  if (tecnicaDescritiva(t.tipo)) return explicacaoDaTecnica(config, t.tipo) || explicacaoDoCatalogo(t.tipo) || nome;
  switch (t.tipo) {
    case 'CLUSTER': {
      const b = t.blocos ?? [];
      if (!blocosValidos(b)) return `${nome}: complete os blocos para visualizar a prescrição.`;
      const soma = somaDosBlocos(b)!;
      const pausas = b.length - 1;
      const estrutura = b.every((x) => x === b[0])
        ? `${b.length} blocos de ${b[0]} ${b[0] === 1 ? 'repetição' : 'repetições'}`
        : `blocos de ${listaComE(b)} repetições`;
      const pausa = t.pausaSegundos == null && t.pausaRespiracoes == null
        ? 'A pausa entre os blocos não foi informada.'
        : `Pausa entre os blocos: ${textoPausaComTimer(t)}.`;
      return `${nome}: faça ${estrutura}. São ${soma} repetições previstas no total e ${pausas} ${pausas === 1 ? 'pausa interna' : 'pausas internas'}. Encerre ao terminar o ${b.length}º bloco. ${pausa}`;
    }
    case 'DROP_SET': {
      const reduza = t.reducaoPercentual ? `reduza a carga cerca de ${t.reducaoPercentual}%` : 'reduza a carga';
      const depois = t.repsPorQueda ? `faça mais ${t.repsPorQueda} repetições` : 'continue até a falha';
      const vezes = t.quedas === 1 ? '1 vez' : `${n(t.quedas)} vezes`;
      const pausa = t.pausaSegundos ? ` Descanse ${t.pausaSegundos} s entre as quedas${marcaDoTimer(t)}.` : '';
      return `${nome}: ao terminar, ${reduza} e ${depois}, ${vezes}.${pausa}`;
    }
    case 'MYO_REPS': {
      const quantas = t.miniSeries ? `${t.miniSeries} mini-séries` : 'várias mini-séries';
      const reps = t.repsPorMiniSerie ? ` de ${t.repsPorMiniSerie} ${t.repsPorMiniSerie === 1 ? 'repetição' : 'repetições'}` : ' curtas';
      return `${nome}: depois da série de ativação, faça ${quantas}${reps} com a mesma carga, com ${textoPausa(t)} de pausa entre elas${marcaDoTimer(t)}.`;
    }
    case 'PARTIAL_REPS': {
      const quantas = t.repsParciais ? `mais ${t.repsParciais} ${t.repsParciais === 1 ? 'repetição parcial' : 'repetições parciais'}` : 'repetições parciais';
      return `${nome}: ao chegar à falha, faça ${quantas}${t.regiao ? REGIAO_POR_EXTENSO[t.regiao] : ''}, sem completar o movimento.`;
    }
    case 'FORCED_REPS': {
      const quantas = t.repsAssistidas ? `mais ${t.repsAssistidas} ${t.repsAssistidas === 1 ? 'repetição assistida' : 'repetições assistidas'}` : 'repetições assistidas';
      return `${nome}: ao chegar à falha, um parceiro ajuda só o necessário para você fazer ${quantas}.`;
    }
    default: {
      const vezes = t.pausas != null && t.pausas > 1 ? `, ${t.pausas} vezes` : '';
      return `${nome}: depois da série, ${textoPausa(t)} de pausa${marcaDoTimer(t)} e continue com a mesma carga até a falha${vezes}.`;
    }
  }
}

/** O que muda a leitura longa sem mudar o que está gravado na série. */
export interface ContextoDaLeitura {
  /**
   * `false` quando o descanso da série não vale (superset, circuito e as outras combinações em que o descanso é
   * depois da volta). Pré e pós-exaustão, e o exercício solto, deixam o padrão `true`.
   */
  descansoPorSerie?: boolean;
  /** Exercício sem carga (elástico, peso corporal): a leitura não pede ajuste de carga. */
  semCarga?: boolean;
}

/**
 * A mesma leitura do Cluster para o editor, o aluno e o PDF. Com a série, o texto abre pelo nome do tipo.
 * O descanso por série sai só quando ele vale; vazio, fica explícito. Carga de trabalho diz que a sugestão é a
 * base do dia, salvo no exercício sem carga.
 */
export function leituraDaTecnica(serie: Serie, config?: Configuracao | null, contexto?: ContextoDaLeitura): string {
  const base = textoTecnicaPorExtenso(serie.tecnica, config);
  if (serie.tecnica?.tipo !== 'CLUSTER' || !blocosValidos(serie.tecnica.blocos)) return base;
  const nomeTipo = nomeDoTipo(config, serie.tipo) || 'Série de trabalho';
  const nome = nomeDaTecnica(config, 'CLUSTER');
  const corpo = base.slice(base.indexOf(':') + 1).trim();
  const partes = [`${nomeTipo} com ${nome}. ${corpo.charAt(0).toUpperCase()}${corpo.slice(1)}`];
  if (contexto?.descansoPorSerie !== false) {
    partes.push(serie.descansoSegundos == null
      ? 'Descanso depois da série: não informado.'
      : `Descanso depois da série: ${serie.descansoSegundos} s.`);
  }
  if (!contexto?.semCarga && serie.carga?.modo === 'CARGA_TRABALHO') {
    partes.push('A sugestão de carga vem da base do dia. Ajuste a carga desta série.');
  }
  return partes.join(' ');
}

/**
 * Resumo do grupo, na língua da planilha: "3x3 - FS 50% · 70% · 85% a 90% da WS", "1x3 a 6 - WS · 1 RIR", "2x6 a 8 - Back
 * off 85% da WS", "1x6 (4+2) - WS com Cluster 15 s". O tipo sai pelo nome da metodologia (a série grava o código).
 * Sem metodologia, o % sai sem "da WS" e a técnica com o nome fixo. `etapasAParte` (PDF): Cluster e Rest-pause
 * ficam só com o nome da técnica, porque os blocos e a pausa vão numa linha própria logo abaixo. `semObservacao` (PDF): a
 * observação da série (`alvoExtra`) sai da linha, porque ganha a dela ("Observação desta série: …").
 */
export function descreverGrupo(grupo: GrupoDeSeries, config?: Configuracao | null, opcoes: { etapasAParte?: boolean; semObservacao?: boolean; unidade?: UnidadeDeCarga } = {}): string {
  const primeira = grupo.series[0];
  if (primeira.cardio) return `${grupo.series.length}x ${textoCardio(primeira.cardio)}`;
  const ws = tipoTrabalho(config);
  // No PDF as etapas (blocos do Cluster, retomadas do Rest-pause) têm linha própria: aqui fica só o nome da técnica.
  const etapasAParte = !!opcoes.etapasAParte && (primeira.tecnica?.tipo === 'CLUSTER' || primeira.tecnica?.tipo === 'REST_PAUSE');
  const tecnica = etapasAParte ? nomeDaTecnica(config, primeira.tecnica!.tipo) : textoTecnica(primeira.tecnica, config, false);
  const blocos = !etapasAParte && primeira.tecnica?.tipo === 'CLUSTER' && primeira.tecnica.blocos?.length ? ` (${textoDeBlocos(primeira.tecnica.blocos)})` : '';
  const nome = nomeDoTipo(config, primeira.tipo);
  const ligacao = primeira.tecnica?.tipo === 'CLUSTER' ? ' com ' : ' + ';
  const quem = nome ? `${nome}${tecnica ? `${ligacao}${tecnica}` : ''}` : tecnica || 'Série';
  const reps = primeira.amrap ? 'AMRAP' : faixa(primeira);
  const partes = [`${grupo.series.length}x${reps}${blocos} - ${quem}`];
  if (modoDoGrupo(grupo) === 'PERCENTUAL_WS') {
    const percentuais = textoDosPercentuaisDoGrupo(grupo, config);
    partes.push(primeira.tecnica ? `· ${percentuais}` : percentuais);
    const esforco = textoEsforcoDoGrupo(grupo);
    if (esforco) partes.push(`· ${esforco}`);
  } else {
    const texto = [textoCarga(primeira.carga, ws, opcoes.unidade), textoEsforcoDoGrupo(grupo)].filter(Boolean).join(' · ');
    if (texto) partes.push(`· ${texto}`);
  }
  if (!opcoes.semObservacao && primeira.alvoExtra?.trim()) partes.push(`· ${primeira.alvoExtra.trim()}`);
  return partes.join(' ');
}

/** Resumo de todas as séries do exercício, um grupo por linha. */
export function descreverSeries(series: Serie[], config?: Configuracao | null, unidade: UnidadeDeCarga = 'kg'): string[] {
  return agrupar(series).map((g) => descreverGrupo(g, config, { unidade }));
}

/** Técnicas do exercício por extenso, sem repetir (o aluno lê uma vez, antes das séries). */
export function textosDeTecnica(series: readonly Serie[], config?: Configuracao | null, contexto?: ContextoDaLeitura): string[] {
  return tecnicasDoExercicio(series, config, contexto).map((t) => t.texto);
}

export interface TecnicaParaOAluno {
  texto: string;
  /** Pausa em segundos entre blocos ou antes da retomada; nulo quando o treinador não informou (ou só em respirações). */
  pausaSegundos: number | null;
}

/**
 * Técnicas do exercício para o aluno, sem repetir, com a pausa: a tela oferece um botão para iniciar o cronômetro
 * dela (opcional; nada começa sozinho e nada prende o aluno, pedido da reunião de 17/10). Pausa só em respirações não
 * liga o botão.
 */
export function tecnicasDoExercicio(series: readonly Serie[], config?: Configuracao | null, contexto?: ContextoDaLeitura): TecnicaParaOAluno[] {
  const vistas = new Map<string, TecnicaParaOAluno>();
  for (const s of series) {
    const texto = leituraDaTecnica(s, config, contexto);
    if (!texto || vistas.has(texto)) continue;
    const pausa = s.tecnica?.pausaSegundos;
    vistas.set(texto, { texto, pausaSegundos: pausa != null && pausa > 0 ? pausa : null });
  }
  return [...vistas.values()];
}

function listaDeNumeros(numeros: number[]): string {
  if (numeros.length === 1) return `na série ${numeros[0]}`;
  return `nas séries ${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}`;
}

/**
 * Resumo do exercício na lista do dia: em que série está cada técnica e o descanso ("Cluster na série 4 · descanso
 * 90 s"). A lista não mostrava nada disso e o aluno só descobria dentro do exercício. Nulo quando não há nenhum dos dois.
 */
export function resumoTecnicasEDescanso(series: readonly Serie[], config?: Configuracao | null): string | null {
  const porTecnica = new Map<Tecnica['tipo'], number[]>();
  series.forEach((s, i) => {
    if (!s.tecnica) return;
    porTecnica.set(s.tecnica.tipo, [...(porTecnica.get(s.tecnica.tipo) ?? []), i + 1]);
  });
  const partes = [...porTecnica].map(([tipo, numeros]) => `${nomeDaTecnica(config, tipo)} ${listaDeNumeros(numeros)}`);
  const descansos = series.map((s) => s.descansoSegundos ?? 0).filter((d) => d > 0);
  if (descansos.length) {
    const menor = Math.min(...descansos),
      maior = Math.max(...descansos);
    partes.push(menor === maior ? `descanso ${menor} s` : `descanso ${menor} a ${maior} s`);
  }
  return partes.length ? partes.join(' · ') : null;
}
