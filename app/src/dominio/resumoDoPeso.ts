import type { MetaDoPeso, RegistroPeso } from '../api/tipos';
import { tomDaVariacaoDoPeso, type TomDoPeso } from './corDaVariacaoDoPeso';
import { dataCurta, dataParaTela, numeroParaTela } from './formatos';
import { pesoComCasas, textoDaDiferenca, variacaoDoPeso, type SetaDoPeso } from './variacaoDoPeso';

/**
 * Regras do resumo, da escala do gráfico e da linha do histórico do Peso (plano peso-visual, D3 a D6). Só texto e
 * número: sem React, sem I/O. Peso corporal é sempre kg (não muda com a unidade da carga). A cor é de
 * `corDaVariacaoDoPeso` (meta do treinador) e a frase da meta é `linhaDaMeta` (`metaDoPesoNaFicha`): nada daqui opina.
 *
 * Mesmo dia: a API guarda uma medida por data (`registro_peso` único por aluno e data; registrar de novo substitui),
 * então dois registros na mesma data não chegam ao app. Se chegarem, vale o que já existe: a data igual nunca é
 * "anterior" (`variacaoDoPeso`), o ponto fica no mesmo lugar do eixo (`fracaoNoEixo`) e, no empate, o último da lista
 * recebida é o mais recente (a ordenação estável de `CartaoPeso`). Nenhum horário é inventado.
 */

export const ROTULO_ULTIMO_REGISTRO = 'Último registro';
export const ROTULO_DESDE_ANTERIOR = 'Desde o registro anterior';
export const ROTULO_DESDE_COMECO = 'Desde o começo';
export const SEM_REGISTRO_ANTERIOR = 'Sem registro anterior';

export interface PesoEmData {
  kg: number;
  /** Data ISO do registro. */
  data: string;
}

// As duas moram em `variacaoDoPeso` (a variação do PDF e a da tela usam a mesma regra); quem já importava daqui segue igual.
export { pesoComCasas, textoDaDiferenca };

const valido = (r: RegistroPeso) => Number.isFinite(r.pesoKg) && !!r.data;
const emData = (r: RegistroPeso): PesoEmData => ({ kg: r.pesoKg, data: r.data });

/** O de data mais recente; no empate, o último da lista recebida. */
function maisRecente(registros: readonly RegistroPeso[]): RegistroPeso | null {
  let achado: RegistroPeso | null = null;
  for (const r of registros) if (!achado || r.data >= achado.data) achado = r;
  return achado;
}

/** O de data imediatamente anterior a `data` (mesma regra de `variacaoDoPeso`: data igual não é anterior). */
function anteriorA(data: string, registros: readonly RegistroPeso[]): RegistroPeso | null {
  let achado: RegistroPeso | null = null;
  for (const r of registros) if (r.data < data && (!achado || r.data > achado.data)) achado = r;
  return achado;
}

export interface DesdeAnterior {
  /** Último menos a referência (o anterior ou o primeiro), arredondado a duas casas (o peso tem duas). */
  diferenca: number;
  seta: SetaDoPeso;
  /** `+0,6 kg`, `−0,6 kg` ou `0,0 kg · sem alteração`. */
  texto: string;
  kgReferencia: number;
  dataReferencia: string;
  /** `51,0 kg em 19/08/2026`. */
  referencia: string;
}

export interface ResumoDoPeso {
  vazio: false;
  rotuloUltimo: typeof ROTULO_ULTIMO_REGISTRO;
  ultimo: PesoEmData & { texto: string; dataTexto: string };
  rotuloDiferenca: typeof ROTULO_DESDE_ANTERIOR;
  /** `null` com um registro só (ou sem data anterior): a tela diz `SEM_REGISTRO_ANTERIOR` e mantém o peso real. */
  desdeAnterior: DesdeAnterior | null;
  /**
   * Último menos o PRIMEIRO registro recebido (nunca a soma das variações). `null` quando seria igual ao "desde o
   * anterior", isto é, sem um registro antes do anterior (menos de 3 datas).
   */
  desdeComeco: DesdeAnterior | null;
}

/** Zero registros: estado vazio explícito, nunca "0 kg". */
export interface ResumoVazio {
  vazio: true;
}

function diferencaDesde(ultimo: RegistroPeso, ref: RegistroPeso): DesdeAnterior {
  const diferenca = Math.round((ultimo.pesoKg - ref.pesoKg) * 100) / 100;
  return {
    diferenca,
    seta: diferenca > 0 ? 'sobe' : diferenca < 0 ? 'desce' : 'igual',
    texto: diferenca === 0 ? `${textoDaDiferenca(0)} · sem alteração` : textoDaDiferenca(diferenca),
    kgReferencia: ref.pesoKg,
    dataReferencia: ref.data,
    referencia: `${pesoComCasas(ref.pesoKg)} kg em ${dataParaTela(ref.data)}`,
  };
}

/** Último registro e as diferenças desde o anterior e desde o primeiro, com os registros em qualquer ordem. */
export function resumoDoPeso(registros: readonly RegistroPeso[]): ResumoDoPeso | ResumoVazio {
  const lista = registros.filter(valido);
  const ultimo = maisRecente(lista);
  if (!ultimo) return { vazio: true };
  const ref = anteriorA(ultimo.data, lista);
  const primeiro = lista.reduce((p, r) => (r.data < p.data ? r : p), ultimo);
  return {
    vazio: false,
    rotuloUltimo: ROTULO_ULTIMO_REGISTRO,
    ultimo: { ...emData(ultimo), texto: `${pesoComCasas(ultimo.pesoKg)} kg`, dataTexto: dataParaTela(ultimo.data) },
    rotuloDiferenca: ROTULO_DESDE_ANTERIOR,
    desdeAnterior: ref ? diferencaDesde(ultimo, ref) : null,
    desdeComeco: ref && primeiro.data < ref.data ? diferencaDesde(ultimo, primeiro) : null,
  };
}

export interface LinhaDoHistorico {
  /** `+0,6 kg`, `−0,6 kg`, `0,0 kg` ou `Sem registro anterior`. */
  texto: string;
  /** `null` sem anterior. */
  seta: SetaDoPeso | null;
  /** `desde 19/08` (o registro de comparação precisa estar na lista); `null` sem ele. */
  desde: string | null;
  /** Cor pela meta (`tomDaVariacaoDoPeso`). */
  tom: TomDoPeso;
}

/** Variação de um registro na tabela: o número é o da API (`variacaoDoPeso`), o "desde dd/mm" é do registro anterior por data. */
export function linhaDoHistorico(registro: RegistroPeso, registros: readonly RegistroPeso[]): LinhaDoHistorico {
  const v = variacaoDoPeso(registro, registros);
  if (!v || registro.variacao === null || registro.variacao === undefined) {
    return { texto: SEM_REGISTRO_ANTERIOR, seta: null, desde: null, tom: 'neutro' };
  }
  return {
    texto: textoDaDiferenca(registro.variacao),
    seta: v.seta,
    desde: v.desde ? `desde ${v.desde}` : null,
    tom: tomDaVariacaoDoPeso(registro.variacao, registro.metaDoPeso),
  };
}

/** "Subiu 1,2 kg", "Desceu 0,7 kg", "Sem alteração" (sem o sinal: o verbo diz a direção ao leitor de tela). */
export function direcaoFalada(seta: SetaDoPeso, texto: string): string {
  if (seta === 'igual') return 'Sem alteração';
  return `${seta === 'sobe' ? 'Subiu' : 'Desceu'} ${texto.replace(/^[+−]/, '')}`;
}

const META_FALADA: Record<TomDoPeso, string> = { positivo: ', a favor da meta', problema: ', contra a meta', neutro: '' };

/**
 * O que o leitor de tela ouve da variação de um registro no balão do gráfico: "Subiu 1,3 kg desde 16/03, contra a
 * meta", "Sem alteração desde 16/03" ou "Sem registro anterior". A meta só entra quando pintou a variação (`tom`).
 */
export function variacaoFalada(linha: LinhaDoHistorico): string {
  if (!linha.seta) return linha.texto;
  return `${direcaoFalada(linha.seta, linha.texto)} ${linha.desde ?? 'desde o registro anterior'}${META_FALADA[linha.tom]}`;
}

/** Variação zero no Histórico do aluno: "0,0 kg" em branco parecia erro (04/12). */
export const SEM_MUDANCA = 'Sem mudança';

export interface ResumoCurtoDoPeso {
  /** `90,0 kg`. */
  peso: string;
  /** Dia e mês do último registro (`11/11`). */
  data: string;
  /** `null` sem registro anterior. `texto`: `sem mudança`, `+0,5 kg` ou `−1,1 kg` (a seta é da tela). */
  variacao: { seta: SetaDoPeso; texto: string; desde: string; tom: TomDoPeso } | null;
  /** A frase inteira para o leitor de tela, com a data completa e a meta quando ela pinta. */
  falado: string;
  /** Linha "−2,4 kg desde 18/11" (3 registros ou mais); ausente sem ela. `falado` é só dela. */
  comeco?: { seta: SetaDoPeso; texto: string; desde: string; tom: TomDoPeso; falado: string };
}

/**
 * Resumo do Histórico do aluno (04/12): o último peso grande e, numa linha, a data e a diferença desde o anterior
 * ("11/11 · sem mudança desde 05/08", "05/08 · ▼ −1,1 kg desde 16/06"), mais a linha do total desde o primeiro
 * registro quando ele existe. As contas são as de `resumoDoPeso` e o tom é o
 * da meta (`tomDaVariacaoDoPeso`): nada novo é calculado. Sem registro válido, `null`.
 */
export function resumoCurtoDoPeso(registros: readonly RegistroPeso[], meta: MetaDoPeso | null | undefined): ResumoCurtoDoPeso | null {
  const r = resumoDoPeso(registros);
  if (r.vazio) return null;
  const base = { peso: r.ultimo.texto, data: dataCurta(r.ultimo.data) };
  const inicio = `${ROTULO_ULTIMO_REGISTRO}: ${r.ultimo.texto} em ${r.ultimo.dataTexto}.`;
  const d = r.desdeAnterior;
  if (!d) return { ...base, variacao: null, falado: `${inicio} ${SEM_REGISTRO_ANTERIOR}.` };
  const curta = (v: DesdeAnterior) => {
    const igual = v.seta === 'igual';
    const texto = igual ? SEM_MUDANCA.toLowerCase() : textoDaDiferenca(v.diferenca);
    return {
      variacao: { seta: v.seta, texto, desde: `desde ${dataCurta(v.dataReferencia)}`, tom: tomDaVariacaoDoPeso(v.diferenca, meta) },
      direcao: igual ? SEM_MUDANCA : direcaoFalada(v.seta, texto),
    };
  };
  const { variacao, direcao } = curta(d);
  const resumo = { ...base, variacao, falado: `${inicio} ${direcao} ${variacao.desde}${META_FALADA[variacao.tom]}.` };
  const t = r.desdeComeco;
  if (!t) return resumo;
  const total = curta(t);
  const falado = `${ROTULO_DESDE_COMECO}: ${total.direcao.toLowerCase()}, comparado a ${t.referencia}${META_FALADA[total.variacao.tom]}`;
  return { ...resumo, comeco: { ...total.variacao, falado } };
}

export interface CelulaDaVariacao {
  /** `—` sem anterior, `Sem mudança` no zero, senão o número com sinal. */
  texto: string;
  /** Só com subida ou queda (o zero e o primeiro não têm seta nem cor). */
  seta: Exclude<SetaDoPeso, 'igual'> | null;
  tom: TomDoPeso;
  /** O que o leitor de tela ouve, com o "desde dd/mm" que saiu da linha (fica uma vez, no título da coluna). */
  falado: string;
}

/** Célula "vs. anterior" da lista do Histórico do aluno, a partir da linha de sempre (`linhaDoHistorico`). */
export function celulaDaVariacao(linha: LinhaDoHistorico): CelulaDaVariacao {
  if (!linha.seta) return { texto: '—', seta: null, tom: 'neutro', falado: SEM_REGISTRO_ANTERIOR };
  const desde = linha.desde ?? 'desde o registro anterior';
  if (linha.seta === 'igual') return { texto: SEM_MUDANCA, seta: null, tom: 'neutro', falado: `${SEM_MUDANCA} ${desde}` };
  return { texto: linha.texto, seta: linha.seta, tom: linha.tom, falado: `${direcaoFalada(linha.seta, linha.texto)} ${desde}` };
}

/** Pontos do gráfico do mais antigo ao mais novo; o eixo horizontal os distribui pela data (`fracaoNoEixo`). */
export function pontosDoPeso(registros: readonly RegistroPeso[]): { rotulo: string; valor: number; data: string }[] {
  return registros.filter(valido)
    .sort((a, b) => a.data.localeCompare(b.data)) // `filter` já copiou; a ordenação é estável (mesmo dia mantém a ordem recebida)
    .map((r) => ({ rotulo: dataCurta(r.data), valor: r.pesoKg, data: r.data }));
}

/** Passos "redondos" do eixo, em kg. */
const PASSOS = [0.5, 1, 2, 2.5, 5, 10];

/**
 * Escala vertical do gráfico: do menor ao maior peso com margem pequena, pontas em número redondo (`50` a `52,5`).
 * Nunca zero artificial: a margem não leva o mínimo abaixo da metade do menor peso (o arredondamento seguinte, para o passo
 * do eixo, pode descer mais: 30 e 250 kg dão mínimo 10, e abaixo de ~20 kg chega a 0). Pesos iguais dão um intervalo
 * válido (a linha horizontal fica no meio). Sem registro válido, `null`.
 * shortcut: passo máximo de 10 kg e peso abaixo de ~20 kg pode arredondar o mínimo para 0; não é peso de aluno, trocar se virar.
 */
export function escalaDoPeso(registros: readonly RegistroPeso[]): { min: number; max: number } | null {
  const valores = registros.filter(valido).map((r) => r.pesoKg);
  if (valores.length === 0) return null;
  const menor = Math.min(...valores);
  const maior = Math.max(...valores);
  const margem = Math.max((maior - menor) * 0.08, 0.25);
  const baixo = Math.max(menor - margem, menor / 2);
  const alto = maior + margem;
  const passo = PASSOS.find((p) => p >= (alto - baixo) / 6) ?? 10;
  return { min: Math.floor(baixo / passo) * passo, max: Math.ceil(alto / passo) * passo };
}

/** `Escala vertical: 50 a 52,5 kg · pontos = registros`. */
export function legendaDaEscala(escala: { min: number; max: number }): string {
  return `Escala vertical: ${numeroParaTela(escala.min)} a ${numeroParaTela(escala.max)} kg · pontos = registros`;
}
