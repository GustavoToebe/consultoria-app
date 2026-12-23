import type { ConteudoDieta, ItemDieta, PrescricaoDaAtualizacao, Refeicao, Serie, Sessao, TipoPlano } from '../api/tipos';
import { totaisSemTrabalho, partesDaSessao } from './abasDasSessoes';
import { dataEmBrasilia, juntarComE } from './agendaPresencial';
import {
  agrupar, descreverGrupo, faixa, modoDoGrupo, textoCardio, textoCarga, textoDosPercentuaisDoGrupo, textoEsforcoDoGrupo, textoTecnica,
} from './agrupamento';
import { textoDeBlocos } from './blocos';
import type { CorDoTipoDeSerie } from './coresDeSerie';
import { corDoTipoDeSerie } from './corDaSerie';
import { dataRelativa, dataSemAnoCorrente } from './datasRelativas';
import { ehRotuloPadrao, letraDaPosicao, normalizarDieta, somar, type TotaisComFibra } from './dieta';
import { doseNaTela } from './doseDoSuplemento';
import { DIAS_CURTOS, DIAS_SEMANA, normalizarTreino } from './editorTreino';
import { ergogenicosPreenchidos } from './ergogenicos';
import { hojeIso } from './formatos';
import { nomeCurtoDoTipo, nomesCurtosDosTipos } from './inspetorDoTreino';
import { quantidadeParaTela } from './listaDeCompras';
import { nomeDoTipo, tipoPorCodigo } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { mobilidadeSemItens, normalizarMobilidade } from './mobilidade';
import type { Preferencias } from './preferencias';
import { todasAsSessoes } from './semanasDoTreino';
import { textoDoSubstituto } from './substitutos';
import { secoesDaDieta, textoDosDiasCurtos } from './variacoesDaDieta';

/**
 * "Prescrição no envio" na revisão da atualização (bloco D de `docs/planos/atualizacao-pasta-e-questionarios.md`; painel
 * reorganizado em `docs/planos/prescricao-no-envio-10-12.md`; cartões em colunas em
 * `docs/planos/prescricao-no-envio-22-12.md`): o treino, a dieta e a mobilidade da pasta desta atualização, só leitura,
 * para o treinador comparar com as respostas sem sair da tela. Pura: decide as abas pela permissão, a contagem de cada
 * aba, o treino por dia com as séries em selos, as refeições e os suplementos agrupados pelo momento. O conteúdo sai dos
 * mesmos formatadores do editor, do PDF e do aluno (`descreverGrupo`, `quantidadeParaTela`); aqui só muda a arrumação.
 */

export type AbaDoPrescrito = 'treino' | 'dieta' | 'suplementos' | 'medicacao' | 'mobilidade';

export const ROTULO_DA_ABA_DO_PRESCRITO: Record<AbaDoPrescrito, string> = {
  treino: 'Treino', dieta: 'Dieta', suplementos: 'Suplementos', medicacao: 'Medicação e ergogênicos', mobilidade: 'Mobilidade',
};

/** As abas da dieta leem o mesmo plano: trocar entre Dieta, Suplementos e Medicação não busca de novo. */
export const TIPO_DA_ABA: Record<AbaDoPrescrito, TipoPlano> = { treino: 'treino', dieta: 'dieta', suplementos: 'dieta', medicacao: 'dieta', mobilidade: 'mobilidade' };

/**
 * As abas que a pessoa pode ver, na ordem da tela. Sem a permissão a aba SOME (não fica desabilitada). Suplementos e
 * Medicação moram na dieta (`DIETA_LER`); Medicação e ergogênicos pede também `ERGOGENICO_LER`, sem a qual a API nem os envia.
 * Mobilidade segue o `TREINO_LER` e só aparece com a funcionalidade no plano da consultoria (`comMobilidade`).
 */
export function abasDoPrescrito(pode: (codigo: string) => boolean, comMobilidade = false): AbaDoPrescrito[] {
  const abas: AbaDoPrescrito[] = [];
  if (pode('TREINO_LER')) abas.push('treino');
  if (pode('DIETA_LER')) abas.push('dieta', 'suplementos');
  if (pode('DIETA_LER') && pode('ERGOGENICO_LER')) abas.push('medicacao');
  if (pode('TREINO_LER') && comMobilidade) abas.push('mobilidade');
  return abas;
}

/** Título do cartão: com envio, a versão que o aluno via ao enviar; sem envio (aguardando), a de agora. */
export function tituloDoPrescrito(enviadaEm: string | null): string {
  return enviadaEm ? 'Prescrição no envio' : 'Prescrição atual';
}

/**
 * A linha de explicação do cartão: "Prevista para 21/12 · enviada ontem" (hoje, ontem, há 3 dias; mais longe, "em 20/11"). O
 * dia do envio é o de Brasília (o instante à noite não vira o dia seguinte em UTC).
 */
export function descricaoDoPrescrito(a: { dataAtualizacao?: string | null; enviadaEm: string | null }, hoje: string = hojeIso()): string {
  if (!a.enviadaEm) return 'O que o aluno tem agora: ele ainda não enviou esta atualização.';
  const dia = dataRelativa(dataEmBrasilia(a.enviadaEm), hoje);
  const enviada = `enviada ${/^\d/.test(dia) ? 'em ' : ''}${dia}`;
  return a.dataAtualizacao ? `Prevista para ${dataSemAnoCorrente(a.dataAtualizacao, hoje)} · ${enviada}` : `E${enviada.slice(1)}`;
}

/**
 * O plano da pasta mudou depois do envio: a versão publicada agora (`atual`) é outra que não a do envio (ou não havia
 * nenhuma). Devolve a de agora, para o "Ver a versão atual"; `null` = igual, sem envio ou API sem o campo.
 */
export function versaoMudouDepoisDoEnvio(enviadaEm: string | null, p: Pick<PrescricaoDaAtualizacao<unknown>, 'versao' | 'atual'> | null | undefined) {
  if (!enviadaEm || !p?.atual) return null;
  return p.versao?.planoId === p.atual.planoId && p.versao.numero === p.atual.numero ? null : p.atual;
}

/**
 * Quantas colunas de cartões cabem na largura medida da área (não da janela: o menu e o feedback ao lado mudam a sobra):
 * 1 no celular, 2 em 1280 e 1366, 3 de 1920 a 2560, 4 em 3440. Nunca mais colunas que cartões.
 */
export function colunasDoPrescrito(largura: number, cartoes: number): number {
  const cabem = largura < 500 ? 1 : largura < 900 ? 2 : largura < 2200 ? 3 : 4;
  return Math.max(1, Math.min(cabem, cartoes));
}

/**
 * Contagem no selo ao lado do nome da aba ("Treino 7"; 11/12, antes "Treino · 7 dias", que não cabia); `vazia` = a aba não
 * tem nada a mostrar (fica apagada, mas abre).
 */
export interface ContagemDaAba { numero: number | null; vazia: boolean }

/**
 * Contagem da aba pelo conteúdo da versão do tipo dela: `undefined` = ainda buscando (sem contagem), `null` = nada
 * publicado (apagada, sem número). Treino: só as sessões de treino, sem as folgas (22/12). Dieta: as refeições ou, com
 * variações por dia, as variações. Suplementos e Medicação: quantos itens preenchidos. Mobilidade: as seções.
 */
export function contagemDaAba(aba: AbaDoPrescrito, conteudo: unknown): ContagemDaAba | null {
  if (conteudo === undefined) return null;
  if (conteudo === null) return { numero: null, vazia: true };
  if (aba === 'treino') {
    const sessoes = todasAsSessoes(normalizarTreino(conteudo));
    return { numero: sessoes.filter((s) => !ehFolga(s)).length, vazia: sessoes.length === 0 };
  }
  if (aba === 'mobilidade') {
    const n = mobilidadeDoPrescrito(conteudo).length;
    return { numero: n, vazia: n === 0 };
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
export interface ExercicioDoPrescrito {
  chave: string;
  nome: string;
  selos: SeloDaSerie[];
  /** Só na mobilidade: a prescrição e a observação que o treinador escreveu, no lugar dos selos. */
  textos?: string[];
}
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
  /** "6 exercícios · 18 séries". */
  totais: string;
  exercicios: ExercicioDoPrescrito[];
}
/** O treino da versão: os cartões das sessões e, à parte, as folgas numa linha por tipo ("Off ativo: sexta e domingo"). */
export interface TreinoDoPrescrito { dias: DiaDoPrescrito[]; folgas: string[] }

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
 * (técnica, blocos do Cluster, cardio, AMRAP, carga, esforço e observação), mas curto e com o tipo na frente (22/12):
 * "Feeder 3× 3–5 · 50/70/85–90%", "Working 3× 8–12 · falha". O tipo sai por `nomesDosTiposNoSelo` (por extenso no PC, sem o
 * "set" do Feeder e do Working; abreviado no celular); a dica é o texto inteiro (com o "da WS" dos percentuais).
 */
export function selosDasSeries(series: Serie[], config: Parameters<typeof descreverGrupo>[1], curto: boolean, preferencias?: PreferenciasDaCor): SeloDaSerie[] {
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const nomes = cfg.tipos.map((t) => t.nome.trim());
  const doSelo = nomesDosTiposNoSelo(nomes, curto);
  const doTipo = (nome: string) => (doSelo[nomes.indexOf(nome.trim())] ?? (curto ? nomeCurtoDoTipo(nome) : nome.trim())).replace(/^(feeder|working) set$/i, '$1');
  return agrupar(series).map((g) => {
    const p = g.series[0];
    const n = g.series.length;
    const base = { chave: p.uid || `grupo-${g.inicio}`, dica: descreverGrupo(g, cfg) };
    if (p.cardio) return { ...base, texto: `${n}× ${textoCardio(p.cardio)}`, cor: null };
    const tecnica = textoTecnica(p.tecnica, cfg, false);
    const blocos = p.tecnica?.tipo === 'CLUSTER' && p.tecnica.blocos?.length ? ` (${textoDeBlocos(p.tecnica.blocos)})` : '';
    const nome = nomeDoTipo(cfg, p.tipo);
    const reps = p.amrap ? 'AMRAP' : comTravessao(faixa(p));
    const quem = nome ? doTipo(nome) : tecnica ? '' : 'Série';
    const carga = modoDoGrupo(g) === 'PERCENTUAL_WS'
      // "50% · 70% · 85–90%" → "50/70/85–90%"
      ? comTravessao(textoDosPercentuaisDoGrupo(g, cfg, null)).replace(/%? · /g, '/')
      : comTravessao(textoCarga(p.carga, null));
    const texto = [
      [quem, `${n}×`, reps].filter(Boolean).join(' ') + blocos,
      tecnica, carga, textoEsforcoDoGrupo(g).replace('até a falha', 'falha'), p.alvoExtra?.trim(),
    ].filter(Boolean).join(' · ');
    const tipo = tipoPorCodigo(cfg, p.tipo);
    return { ...base, texto, cor: corDoTipoDeSerie(p.tipo, tipo?.papel, tipo?.cor, { modoDaltonico: preferencias?.modoDaltonico }) };
  });
}

/** Folga = `DESCANSO`, ou `DESCANSO_ATIVO` sem exercício ou só com cardio; descanso ativo com musculação é uma sessão. */
const ehFolga = (s: Sessao) => s.tipo === 'DESCANSO'
  || (s.tipo === 'DESCANSO_ATIVO' && s.exercicios.every((e) => e.modalidade === 'CARDIO' || (e.series.length > 0 && e.series.every((x) => x.cardio))));

/**
 * Treino por dia, na ordem do plano, e as folgas juntas (`ehFolga`): uma linha por nome e cardio iguais, com os dias por
 * extenso ("Off ativo: sexta e domingo · Cardio 1× 50 min"). Sem metodologia na versão vale a padrão (como no editor).
 * `curto` = celular (o tipo da série abreviado nos selos; ver `nomesDosTiposNoSelo`).
 */
export function treinoDoPrescrito(conteudo: unknown, curto: boolean, preferencias?: PreferenciasDaCor): TreinoDoPrescrito {
  const treino = normalizarTreino(conteudo);
  const cfg = treino.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  const dias: DiaDoPrescrito[] = [];
  const folgas = new Map<string, { nome: string; dias: Set<string>; cardio: string }>();
  todasAsSessoes(treino).forEach((s, i) => {
    const exercicios = s.exercicios.map((e, j) => ({
      chave: e.uid || `${i}-${j}`, nome: e.nome.trim() || 'Exercício', selos: selosDasSeries(e.series, cfg, curto, preferencias),
    }));
    if (ehFolga(s)) {
      // Sem dia fixo, o dia no começo do nome ("Sexta - Off") também conta.
      const curtoDoNome = diaNoComecoDoNome(s.nome);
      const dia = s.diaSemana ?? (curtoDoNome ? DIAS_CURTOS.indexOf(curtoDoNome) + 1 : null);
      const { nome } = partesDaSessao({ ...s, diaSemana: dia }, i);
      const cardio = exercicios.map((e) => [e.nome, ...e.selos.map((x) => x.texto)].join(' ')).join(' · ');
      const chave = semAcento(`${nome}|${cardio}`);
      const folga = folgas.get(chave) ?? { nome, dias: new Set(), cardio };
      if (dia) folga.dias.add(DIAS_SEMANA[dia - 1].toLocaleLowerCase('pt-BR'));
      folgas.set(chave, folga);
      return;
    }
    const partes = partesDaSessao(s, i);
    dias.push({
      chave: s.uid || `sessao-${i}`,
      titulo: s.diaSemana ? `${DIAS_SEMANA[s.diaSemana - 1]} · ${partes.nome}` : partes.nome,
      atalho: partes.dia ?? diaNoComecoDoNome(s.nome) ?? partes.nome,
      tipo: s.tipo,
      dia: partes.dia,
      nome: partes.nome,
      totais: totaisSemTrabalho({ exercicios: s.exercicios.length, series: s.exercicios.reduce((t, e) => t + e.series.length, 0) }),
      exercicios,
    });
  });
  return {
    dias,
    folgas: [...folgas.values()].map((f) => [f.dias.size ? `${f.nome}: ${juntarComE([...f.dias])}` : f.nome, f.cardio].filter(Boolean).join(' · ')),
  };
}

/** Mobilidade: cada seção num cartão igual ao da sessão de treino, com a prescrição escrita no lugar dos selos. */
export function mobilidadeDoPrescrito(conteudo: unknown): DiaDoPrescrito[] {
  const m = normalizarMobilidade(conteudo);
  if (mobilidadeSemItens(m)) return [];
  return m.secoes.map((s, i) => {
    const nome = s.titulo.trim() || `Seção ${i + 1}`;
    return {
      chave: s.uid, titulo: nome, atalho: nome, tipo: 'DESCANSO_ATIVO', dia: null, nome,
      totais: s.itens.length === 1 ? '1 item' : `${s.itens.length} itens`,
      exercicios: s.itens.map((it) => ({
        chave: it.uid, nome: it.nome.trim() || 'Item', selos: [], textos: [it.prescricao, it.observacao].map((t) => t.trim()).filter(Boolean),
      })),
    };
  });
}

// ---------------------------------------------------------------- dieta

export interface LinhaDoPrescrito {
  chave: string;
  nome: string;
  /** Quantidade ou dose, ao lado do nome. */
  detalhe: string | null;
  /** Prescrição e observação que o treinador escreveu (suplementos e medicação), embaixo. */
  observacao?: string | null;
  /** Substitutos do alimento ("Batata · 120 g"), abertos no popover. */
  substitutos?: string[];
}

/** Uma opção da refeição: "A", "B" ou o rótulo do treinador; `totais` = `somar` dos itens dela, `null` sem itens. */
export interface OpcaoDoPrescrito { chave: string; rotulo: string; itens: LinhaDoPrescrito[]; totais: TotaisComFibra | null }

export interface RefeicaoDoPrescrito {
  chave: string;
  nome: string;
  /** Atalho no topo da aba: "R1". */
  atalho: string;
  horario: string | null;
  /** As opções na ordem do plano (o aluno escolhe uma; o total do dia soma só a primeira). */
  opcoes: OpcaoDoPrescrito[];
}
export interface SecaoDoPrescrito {
  chave: string;
  /** Variação por dia da semana ("Dia de treino · Seg, Qua e Sex"); `null` sem variação. */
  rotulo: string | null;
  refeicoes: RefeicaoDoPrescrito[];
  /** Para o total do dia (`totalDoDia`), calculado na tela com a peça dos valores. */
  paraOTotal: Refeicao[];
}

const linhaDoAlimento = (it: ItemDieta, chave: string): LinhaDoPrescrito => ({
  chave: it.uid || chave,
  nome: it.nome.trim() || 'Item',
  detalhe: it.quantidade == null ? null : quantidadeParaTela(it.quantidade, it.unidade),
  substitutos: (it.substitutos ?? []).map((s) => textoDoSubstituto(s)),
});

/** Dieta: uma seção por variação (ou uma só), refeições com todas as opções; a quantidade ausente fica `null`. */
export function dietaDoPrescrito(c: ConteudoDieta): SecaoDoPrescrito[] {
  return secoesDaDieta(c).map((s, i) => ({
    chave: s.uid ?? `secao-${i}`,
    rotulo: s.rotulo === null ? null : `${s.rotulo.trim() || `Variação ${i + 1}`} · ${textoDosDiasCurtos(s.dias)}`,
    paraOTotal: s.refeicoes,
    refeicoes: s.refeicoes.map((r, j) => ({
      chave: r.uid || `${i}-${j}`,
      nome: r.nome.trim() || `Refeição ${j + 1}`,
      atalho: `R${j + 1}`,
      horario: r.horario?.trim() || null,
      opcoes: r.opcoes.map((o, k) => ({
        chave: o.uid || `${i}-${j}-${k}`,
        rotulo: ehRotuloPadrao(o.rotulo) ? o.rotulo.trim() || letraDaPosicao(k) : o.rotulo.trim(),
        itens: o.itens.map((it, n) => linhaDoAlimento(it, `${i}-${j}-${k}-${n}`)),
        totais: o.itens.length ? somar(o.itens) : null,
      })),
    })),
  }));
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

/** "10.000ui (2 caps)" → "10.000 UI (2 cápsulas)": a mesma dose da tela do aluno (`doseNaTela`), numa linha. */
const doseNumaLinha = (dose: string) => {
  const { principal, detalhe } = doseNaTela(dose);
  return detalhe ? `${principal} (${detalhe})` : principal;
};

/**
 * Suplementos pelo momento (o horário que o treinador escreveu); cada item com o nome, a dose e a observação. O cadastro
 * não tem frequência ("2× por semana"): ela só aparece se o treinador a escreveu num desses textos.
 */
export const suplementosDoPrescrito = (c: ConteudoDieta): GrupoPorMomento[] =>
  porMomento(c.suplementacao.filter((s) => s.nome.trim()), (s) => s.horario ?? '',
    (s, i) => ({ chave: s.uid || `sup-${i}`, nome: s.nome.trim(), detalhe: juntar([doseNumaLinha(s.dose)]), observacao: juntar([s.observacao]) }));

/** Medicação e ergogênicos (dado sensível): só as linhas preenchidas, pelo momento; nome, concentração, dose e o que foi escrito. */
export const medicacaoDoPrescrito = (c: ConteudoDieta): GrupoPorMomento[] =>
  porMomento(ergogenicosPreenchidos(c.ergogenicos), (e) => e.horario ?? '', (e, i) => ({
    chave: e.uid || `erg-${i}`,
    nome: e.nome.trim() || e.principioAtivo.trim() || 'Item',
    detalhe: juntar([doseNumaLinha(e.concentracao), doseNumaLinha(e.dose)]),
    observacao: juntar([e.prescricao, e.observacao]),
  }));

/** O conteúdo da versão da dieta como as regras acima o leem (versão antiga sem campos novos fica completa). */
export const dietaLida = (conteudo: unknown): ConteudoDieta => normalizarDieta(conteudo);
