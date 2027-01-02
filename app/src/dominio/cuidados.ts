import type {
  Alergeno, Cuidado, DadosDoCuidado, LadoDoCorpo, NivelDoCuidado, RegiaoDoCorpo, SituacaoDoCuidado, TipoDeCuidado,
} from '../api/tipos';
import type { TipoSelo } from '../ui/Selo';
import { dataDaTelaNaFaixa } from './datasValidas';
import { dataParaTela, plural, SEM_DADO } from './formatos';

/**
 * Cuidados de saúde (`docs/planos/cuidados-de-saude.md`, A1): rótulos, campos de cada tipo, ordem da ficha, validade da liberação e
 * o formulário. Sem React e sem relógio escondido. O app não diagnostica nem sugere nada: mostra o que foi registrado.
 */

// ---- Rótulos ----

export const TIPOS: readonly { valor: TipoDeCuidado; rotulo: string }[] = [
  { valor: 'ALERGIA_ALIMENTAR', rotulo: 'Alergia alimentar' },
  { valor: 'INTOLERANCIA', rotulo: 'Intolerância' },
  { valor: 'OUTRA_ALERGIA', rotulo: 'Outra alergia' },
  { valor: 'LESAO', rotulo: 'Lesão' },
  { valor: 'DOR', rotulo: 'Dor' },
  { valor: 'CONDICAO_DE_SAUDE', rotulo: 'Condição de saúde' },
  { valor: 'CIRURGIA', rotulo: 'Cirurgia' },
  { valor: 'MEDICAMENTO', rotulo: 'Medicamento' },
  { valor: 'GESTACAO_E_POS_PARTO', rotulo: 'Gestação e pós-parto' },
  { valor: 'OUTRA_RESTRICAO', rotulo: 'Outra restrição' },
];
export const rotuloDoTipo = (t: TipoDeCuidado): string => TIPOS.find((x) => x.valor === t)!.rotulo;

export const NIVEIS: readonly { valor: NivelDoCuidado; rotulo: string }[] = [
  { valor: 'NAO_USAR', rotulo: 'Não usar' },
  { valor: 'COM_CUIDADO', rotulo: 'Com cuidado' },
  { valor: 'SO_INFORMAR', rotulo: 'Só informar' },
];

const ROTULO_DO_ALERGENO: Record<Alergeno, string> = {
  TRIGO: 'Trigo', CENTEIO: 'Centeio', CEVADA: 'Cevada', AVEIA: 'Aveia', CRUSTACEOS: 'Crustáceos', OVOS: 'Ovos', PEIXES: 'Peixes',
  AMENDOIM: 'Amendoim', SOJA: 'Soja', LEITE: 'Leite', AMENDOA: 'Amêndoa', AVELA: 'Avelã', CASTANHA_DE_CAJU: 'Castanha-de-caju',
  CASTANHA_DO_PARA: 'Castanha-do-pará', MACADAMIA: 'Macadâmia', NOZES: 'Nozes', PECA: 'Pecã', PISTACHE: 'Pistache', PINOLI: 'Pinoli',
  CASTANHA_PORTUGUESA: 'Castanha-portuguesa', GERGELIM: 'Gergelim', TREMOCO: 'Tremoço', MOSTARDA: 'Mostarda', AIPO: 'Aipo',
  MOLUSCOS: 'Moluscos', TRIGO_SARRACENO: 'Trigo-sarraceno', LACTOSE: 'Lactose', GLUTEN: 'Glúten',
};
export const rotuloDoAlergeno = (a: Alergeno): string => ROTULO_DO_ALERGENO[a];

/** A lista de cada tipo: lactose e glúten são advertências de intolerância (vêm primeiro lá) e não aparecem em alergia. */
export function alergenosDoTipo(tipo: TipoDeCuidado): { valor: Alergeno; rotulo: string }[] {
  if (tipo !== 'ALERGIA_ALIMENTAR' && tipo !== 'INTOLERANCIA') return [];
  const semAdvertencias = (Object.keys(ROTULO_DO_ALERGENO) as Alergeno[]).filter((a) => a !== 'LACTOSE' && a !== 'GLUTEN');
  const lista: Alergeno[] = tipo === 'INTOLERANCIA' ? ['LACTOSE', 'GLUTEN', ...semAdvertencias] : semAdvertencias;
  return lista.map((valor) => ({ valor, rotulo: ROTULO_DO_ALERGENO[valor] }));
}

// ---- Campos por tipo, região e lado ----

export interface CamposDoTipo {
  /** Lista de alérgenos, alimento ou grupo da biblioteca. */
  alimento: boolean;
  /** Região e lado do corpo. */
  regiao: boolean;
  /** Intensidade de 0 a 10. */
  intensidade: boolean;
  emRecuperacao: boolean;
}

export const camposDoTipo = (tipo: TipoDeCuidado | null): CamposDoTipo => ({
  alimento: tipo === 'ALERGIA_ALIMENTAR' || tipo === 'INTOLERANCIA',
  regiao: tipo === 'LESAO' || tipo === 'DOR',
  intensidade: tipo === 'DOR',
  emRecuperacao: tipo === 'LESAO',
});

export const REGIOES: readonly { valor: RegiaoDoCorpo; rotulo: string }[] = [
  { valor: 'OMBRO', rotulo: 'Ombro' },
  { valor: 'COTOVELO', rotulo: 'Cotovelo' },
  { valor: 'PUNHO', rotulo: 'Punho' },
  { valor: 'CERVICAL', rotulo: 'Cervical' },
  { valor: 'TORACICA', rotulo: 'Torácica' },
  { valor: 'LOMBAR', rotulo: 'Lombar' },
  { valor: 'QUADRIL', rotulo: 'Quadril' },
  { valor: 'JOELHO', rotulo: 'Joelho' },
  { valor: 'TORNOZELO', rotulo: 'Tornozelo' },
  { valor: 'PE', rotulo: 'Pé' },
  { valor: 'OUTRA', rotulo: 'Outra' },
];

export const LADOS: readonly { valor: LadoDoCorpo; rotulo: string }[] = [
  { valor: 'DIREITO', rotulo: 'Direito' },
  { valor: 'ESQUERDO', rotulo: 'Esquerdo' },
  { valor: 'AMBOS', rotulo: 'Ambos' },
];

/** Coluna não tem lado. */
export const temLado = (regiao: RegiaoDoCorpo | null): boolean =>
  regiao !== null && regiao !== 'CERVICAL' && regiao !== 'TORACICA' && regiao !== 'LOMBAR';

/** "Ombro direito", "Joelho (ambos os lados)"; a região escrita leva o lado sem flexionar: "Antebraço (lado direito)". Sem região, `null`. */
export function textoDaRegiao(c: Pick<Cuidado, 'regiao' | 'regiaoTexto' | 'lado'>): string | null {
  if (!c.regiao) return null;
  const outra = c.regiao === 'OUTRA';
  const nome = outra ? c.regiaoTexto ?? 'Outra' : REGIOES.find((r) => r.valor === c.regiao)!.rotulo;
  if (!c.lado || !temLado(c.regiao)) return nome;
  if (c.lado === 'AMBOS') return `${nome} (ambos os lados)`;
  const lado = c.lado === 'DIREITO' ? 'direito' : 'esquerdo';
  return outra ? `${nome} (lado ${lado})` : `${nome} ${lado}`;
}

/**
 * O título da linha: o nome do alimento (sempre, com ou sem detalhe); senão o que foi escrito; senão o alérgeno ou o grupo; senão
 * o tipo (a região vai à parte, `textoDaRegiao`).
 */
export const tituloDoCuidado = (c: Pick<Cuidado, 'tipo' | 'nomeDoAlimento' | 'oQue' | 'codigo' | 'grupoDoAlimento'>): string =>
  c.nomeDoAlimento ?? c.oQue ?? (c.codigo ? rotuloDoAlergeno(c.codigo) : c.grupoDoAlimento ?? rotuloDoTipo(c.tipo));

// ---- Selos, período e ordem ----

/** O nível que vale na tela: o definido; vazio em alergia é Não usar e em intolerância Com cuidado (decisão 2); nos outros, `null`. */
export function nivelEfetivo(c: Pick<Cuidado, 'tipo' | 'nivel'>): NivelDoCuidado | null {
  if (c.nivel) return c.nivel;
  if (c.tipo === 'ALERGIA_ALIMENTAR') return 'NAO_USAR';
  return c.tipo === 'INTOLERANCIA' ? 'COM_CUIDADO' : null;
}

const TOM_DO_NIVEL: Record<NivelDoCuidado, TipoSelo> = { NAO_USAR: 'perigo', COM_CUIDADO: 'atencao', SO_INFORMAR: 'neutro' };

export function seloDoNivel(c: Pick<Cuidado, 'tipo' | 'nivel'>): { texto: string; tipo: TipoSelo } {
  const nivel = nivelEfetivo(c);
  return nivel
    ? { texto: NIVEIS.find((n) => n.valor === nivel)!.rotulo, tipo: TOM_DO_NIVEL[nivel] }
    : { texto: 'Definir nível', tipo: 'atencao' };
}

export function seloDaSituacao(c: { situacao: SituacaoDoCuidado; emRecuperacao: boolean }): { texto: string; tipo: TipoSelo } {
  if (c.situacao === 'INFORMADO') return { texto: 'Falta confirmar', tipo: 'atencao' };
  if (c.situacao === 'RESOLVIDO') return { texto: 'Resolvido', tipo: 'neutro' };
  if (c.situacao === 'DESCARTADO') return { texto: 'Descartado', tipo: 'neutro' };
  return c.emRecuperacao ? { texto: 'Em recuperação', tipo: 'atencao' } : { texto: 'Ativo', tipo: 'atencao' };
}

/** "Desde 01/11/2026" (em aberto), "01/11/2026 a 15/11/2026" (fechado), "Até 15/11/2026" (só o fim); sem datas, "—". */
export function periodoDoCuidado(c: Pick<Cuidado, 'inicio' | 'fim'>): string {
  const inicio = dataParaTela(c.inicio);
  const fim = dataParaTela(c.fim);
  if (inicio && fim) return `${inicio} a ${fim}`;
  if (inicio) return `Desde ${inicio}`;
  return fim ? `Até ${fim}` : SEM_DADO;
}

type CuidadoDaOrdem = Pick<Cuidado, 'tipo' | 'nivel' | 'situacao' | 'emRecuperacao' | 'inicio' | 'fim'>;

/** Ainda vale: nem resolvido nem descartado. */
export const cuidadoAtivo = (c: Pick<Cuidado, 'situacao'>): boolean => c.situacao === 'CONFIRMADO' || c.situacao === 'INFORMADO';

/** Mais recente primeiro; sem data, por último. */
const maisRecente = (a: string | null, b: string | null) => (b ?? '').localeCompare(a ?? '');

/** Não usar, Com cuidado, sem nível, Só informar. */
const peso = (c: Pick<Cuidado, 'tipo' | 'nivel'>) => {
  const n = nivelEfetivo(c);
  return n === 'NAO_USAR' ? 0 : n === 'COM_CUIDADO' ? 1 : n === null ? 2 : 3;
};

/**
 * A ficha: "Falta confirmar" no topo; os ativos pelo nível (em recuperação depois dos outros do mesmo nível) e pelo início mais
 * recente; os resolvidos do que terminou por último. Descartado não aparece.
 */
export function cuidadosNaOrdem<T extends CuidadoDaOrdem>(lista: readonly T[]): { aConfirmar: T[]; ativos: T[]; resolvidos: T[] } {
  return {
    aConfirmar: lista.filter((c) => c.situacao === 'INFORMADO').sort((a, b) => maisRecente(a.inicio, b.inicio)),
    ativos: lista.filter((c) => c.situacao === 'CONFIRMADO').sort((a, b) =>
      peso(a) - peso(b) || Number(a.emRecuperacao) - Number(b.emRecuperacao) || maisRecente(a.inicio, b.inicio)),
    resolvidos: lista.filter((c) => c.situacao === 'RESOLVIDO').sort((a, b) => maisRecente(a.fim ?? a.inicio, b.fim ?? b.inicio)),
  };
}

/** "1 ativo · 3 no total", "Nenhum ativo · 2 no total"; sem cuidados, `null` (o vazio diz). */
export function contagemDeCuidados(lista: readonly Pick<Cuidado, 'situacao'>[]): string | null {
  const validos = lista.filter((c) => c.situacao !== 'DESCARTADO');
  if (validos.length === 0) return null;
  const n = validos.filter(cuidadoAtivo).length;
  return `${n === 0 ? 'Nenhum ativo' : plural(n, 'ativo', 'ativos')} · ${validos.length} no total`;
}

// ---- Liberação médica ----

/** A partir de quantos dias o selo passa a "Vence em N dias". */
export const DIAS_PARA_AVISAR_LIBERACAO = 30;

const emDias = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** "Válida até 10/03/2027", "Vence em 12 dias" (até 30), "Vence hoje" ou "Vencida"; sem validade, `null`. `hoje` em ISO. */
export function seloDaLiberacao(validade: string | null, hoje: string): { texto: string; tipo: TipoSelo } | null {
  if (!validade) return null;
  const dias = emDias(validade) - emDias(hoje);
  if (dias < 0) return { texto: 'Vencida', tipo: 'perigo' };
  if (dias === 0) return { texto: 'Vence hoje', tipo: 'atencao' };
  if (dias <= DIAS_PARA_AVISAR_LIBERACAO) return { texto: `Vence em ${plural(dias, 'dia', 'dias')}`, tipo: 'atencao' };
  return { texto: `Válida até ${dataParaTela(validade)}`, tipo: 'sucesso' };
}

/** Os campos de data da liberação (como o campo mostra: DD/MM/AAAA). Data ou anexo tem de existir. */
export function analisarLiberacao(data: string, validade: string, comArquivo: boolean):
  { corpo: { data: string | null; validade: string | null } | null; motivo: string | null } {
  const d = dataDaTelaNaFaixa(data, 'REGISTRO');
  const v = dataDaTelaNaFaixa(validade, 'DATA_COM_FUTURO');
  const motivo = d === undefined ? 'Corrija a data'
    : v === undefined ? 'Corrija a validade'
    : d === null && !comArquivo ? 'Informe a data ou anexe a liberação'
    : d !== null && v !== null && v < d ? 'A validade não pode ser antes da data'
    : null;
  if (motivo || d === undefined || v === undefined) return { corpo: null, motivo };
  return { corpo: { data: d, validade: v }, motivo: null };
}

// ---- Formulário ----

export const LIMITE_DO_QUE = 500;
export const LIMITE_DO_NOME_DO_ALIMENTO = 160;
export const LIMITE_DA_REGIAO = 80;
export const LIMITE_DA_GRAVIDADE = 80;
export const LIMITE_DA_ORIENTACAO = 1000;
export const LIMITE_DA_ANOTACAO = 1000;

/** Tudo o que a folha digita (datas como o campo mostra). O que não é do tipo fica guardado e não é enviado. */
export interface FormularioDeCuidado {
  tipo: TipoDeCuidado | null;
  codigo: Alergeno | null;
  alimentoId: string | null;
  catalogoAlimentoId: string | null;
  grupoDoAlimento: string | null;
  /** Só o escrito à mão, para o alimento que não está na lista nem na biblioteca. */
  nomeDoAlimento: string;
  oQue: string;
  regiao: RegiaoDoCorpo | null;
  regiaoTexto: string;
  lado: LadoDoCorpo | null;
  gravidadeInformada: string;
  intensidade: number | null;
  inicio: string;
  fim: string;
  situacao: DadosDoCuidado['situacao'];
  emRecuperacao: boolean;
  nivel: NivelDoCuidado | null;
  orientacao: string;
  anotacaoInterna: string;
}

export const CUIDADO_EM_BRANCO: FormularioDeCuidado = {
  tipo: null, codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null, nomeDoAlimento: '', oQue: '', regiao: null, regiaoTexto: '',
  lado: null, gravidadeInformada: '', intensidade: null, inicio: '', fim: '', situacao: 'CONFIRMADO', emRecuperacao: false, nivel: null,
  orientacao: '', anotacaoInterna: '',
};

export function formularioDoCuidado(c: Cuidado | null): FormularioDeCuidado {
  if (!c) return CUIDADO_EM_BRANCO;
  return {
    tipo: c.tipo, codigo: c.codigo, alimentoId: c.alimentoId, catalogoAlimentoId: c.catalogoAlimentoId, grupoDoAlimento: c.grupoDoAlimento,
    nomeDoAlimento: c.alimentoId || c.catalogoAlimentoId || c.codigo || c.grupoDoAlimento ? '' : c.nomeDoAlimento ?? '',
    oQue: c.oQue ?? '', regiao: c.regiao, regiaoTexto: c.regiaoTexto ?? '', lado: c.lado, gravidadeInformada: c.gravidadeInformada ?? '',
    intensidade: c.intensidade, inicio: dataParaTela(c.inicio), fim: dataParaTela(c.fim),
    situacao: c.situacao === 'RESOLVIDO' ? 'RESOLVIDO' : 'CONFIRMADO', emRecuperacao: c.emRecuperacao, nivel: c.nivel,
    orientacao: c.orientacao ?? '', anotacaoInterna: c.anotacaoInterna ?? '',
  };
}

/** Trocar a região: a que não tem lado descarta o escolhido. */
export const escolherRegiao = (f: FormularioDeCuidado, regiao: RegiaoDoCorpo): FormularioDeCuidado =>
  ({ ...f, regiao, lado: temLado(regiao) ? f.lado : null });

export type AlvoAlimentar =
  { codigo: Alergeno } | { alimentoId: string } | { catalogoAlimentoId: string } | { grupoDoAlimento: string } | null;

/** Um alvo só (lista, alimento ou grupo). Trocar ou tirar não mexe no que a pessoa escreveu. */
export function escolherAlvo(f: FormularioDeCuidado, alvo: AlvoAlimentar): FormularioDeCuidado {
  return { ...f, codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null, ...alvo };
}

export const AVISO_FIM_ANTES_DO_INICIO = 'O fim não pode ser antes do início.';

export interface AnaliseDoCuidado {
  /** O corpo do envio (a edição soma a `versao`); `null` enquanto algo impede de salvar. */
  corpo: DadosDoCuidado | null;
  /** A primeira coisa que falta; `null` quando pode salvar. */
  motivo: string | null;
  erroDoFim: string | null;
}

export function analisarCuidado(f: FormularioDeCuidado): AnaliseDoCuidado {
  const inicio = dataDaTelaNaFaixa(f.inicio, 'REGISTRO');
  const fim = dataDaTelaNaFaixa(f.fim, 'REGISTRO');
  const fimAntes = typeof inicio === 'string' && typeof fim === 'string' && fim < inicio;
  const erroDoFim = fimAntes ? AVISO_FIM_ANTES_DO_INICIO : null;
  const campos = camposDoTipo(f.tipo);
  const regiao = campos.regiao ? f.regiao : null;
  const regiaoTexto = regiao === 'OUTRA' ? f.regiaoTexto.trim() || null : null;
  const alvo = campos.alimento
    ? { codigo: f.codigo, alimentoId: f.alimentoId, catalogoAlimentoId: f.catalogoAlimentoId, grupoDoAlimento: f.grupoDoAlimento }
    : { codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null };
  const oQue = f.oQue.trim() || null;
  const semAlvo = Object.values(alvo).every((v) => v === null);
  const nomeDoAlimento = campos.alimento && semAlvo ? f.nomeDoAlimento.trim() || null : null;
  const faltaONome = f.tipo === 'ALERGIA_ALIMENTAR' && semAlvo && !nomeDoAlimento;
  const faltaOQue = !campos.regiao && f.tipo !== 'GESTACAO_E_POS_PARTO' && !oQue && !nomeDoAlimento && semAlvo;
  const motivo = f.tipo === null ? 'Escolha o tipo'
    : campos.regiao && regiao === null ? 'Escolha a região do corpo'
    : regiao === 'OUTRA' && !regiaoTexto ? 'Escreva qual é a região'
    : faltaONome ? 'Escolha na lista ou escreva o nome do alimento'
    : faltaOQue ? (campos.alimento ? 'Escolha na lista ou escreva o que é' : 'Escreva o que é')
    : inicio === undefined ? 'Corrija a data de início'
    : fim === undefined || fimAntes ? 'Corrija a data de fim'
    : null;
  if (motivo || f.tipo === null || inicio === undefined || fim === undefined) return { corpo: null, motivo, erroDoFim };
  return {
    corpo: {
      tipo: f.tipo,
      ...alvo,
      nomeDoAlimento,
      oQue,
      regiao,
      regiaoTexto,
      lado: temLado(regiao) ? f.lado : null,
      gravidadeInformada: f.gravidadeInformada.trim() || null,
      intensidade: campos.intensidade ? f.intensidade : null,
      inicio,
      fim,
      situacao: f.situacao,
      emRecuperacao: campos.emRecuperacao && f.situacao === 'CONFIRMADO' && f.emRecuperacao,
      nivel: f.nivel,
      orientacao: f.orientacao.trim() || null,
      anotacaoInterna: f.anotacaoInterna.trim() || null,
    },
    motivo: null,
    erroDoFim,
  };
}

/** Algo diferente do que a folha abriu? Só com isso o fechar pergunta "Sair sem salvar?". */
export const cuidadoAlterado = (inicial: FormularioDeCuidado, atual: FormularioDeCuidado): boolean =>
  (Object.keys(inicial) as (keyof FormularioDeCuidado)[]).some((k) => inicial[k] !== atual[k]);

/**
 * Colunas das grades de região e de lado (3 por linha, alinhadas uma sob a outra), pela largura medida da grade: a célula
 * precisa caber "Tornozelo" (o nome mais largo, ~66 px a 14 px em semi-negrito, medido) mais o recuo; o ✓ desce para cima
 * do nome quando não cabe ao lado. Abaixo disso (o texto ampliado aumenta a conta) cai para `reserva` colunas; nunca menos de 1.
 */
const NOME_MAIS_LARGO = 68;
const RECUO_DA_CELULA = 16;
export function colunasDaGrade(largura: number, fatorTexto: number, reserva: 1 | 2, vao: number): 1 | 2 | 3 {
  const cabe = (n: number) => largura >= n * (NOME_MAIS_LARGO * fatorTexto + RECUO_DA_CELULA) + (n - 1) * vao;
  if (cabe(3)) return 3;
  return reserva === 2 && cabe(2) ? 2 : 1;
}
