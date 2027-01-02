import type { AlvoDaOrientacao, MarcaDeExercicio, OrientacaoDeCuidado, TipoDeCuidado } from '../api/tipos';
import { alergenosDoTipo, NIVEIS, REGIOES, TIPOS } from './cuidados';

/**
 * Orientações da consultoria (`docs/planos/cuidados-de-saude.md`, A4): para quais alvos existem e o corpo do envio. Começam
 * vazias; o texto é da consultoria. Regra pura.
 */
export interface FormDaOrientacao {
  texto: string;
  nivelPadrao: OrientacaoDeCuidado['nivelPadrao'];
  evitar: string;
  preferir: string;
  evitarMarcas: MarcaDeExercicio[];
  evitarExercicios: string[];
  preferirExercicios: string[];
}

export const LIMITE_DA_LISTA_DA_ORIENTACAO = 500;
export const MAXIMO_DE_EXERCICIOS_LIGADOS = 20;

export const MARCAS: readonly { valor: MarcaDeExercicio; rotulo: string }[] = [
  { valor: 'IMPACTO', rotulo: 'Impacto' },
  { valor: 'ACIMA_DA_CABECA', rotulo: 'Acima da cabeça' },
  { valor: 'CARGA_NA_COLUNA', rotulo: 'Carga na coluna' },
];

const CONDICOES: readonly TipoDeCuidado[] = [
  'OUTRA_ALERGIA', 'CONDICAO_DE_SAUDE', 'CIRURGIA', 'MEDICAMENTO', 'GESTACAO_E_POS_PARTO', 'OUTRA_RESTRICAO',
];

/** Os alvos de cada aba: alérgeno, região (a escrita à mão não tem orientação) ou tipo sem região nem alimento. */
export function alvosDaOrientacao(tipo: AlvoDaOrientacao): { codigo: string; rotulo: string }[] {
  if (tipo === 'ALERGENO') return alergenosDoTipo('INTOLERANCIA').map((a) => ({ codigo: a.valor, rotulo: a.rotulo }));
  if (tipo === 'REGIAO') return REGIOES.filter((r) => r.valor !== 'OUTRA').map((r) => ({ codigo: r.valor, rotulo: r.rotulo }));
  return TIPOS.filter((t) => CONDICOES.includes(t.valor)).map((t) => ({ codigo: t.valor, rotulo: t.rotulo }));
}

export const formDaOrientacao = (o: OrientacaoDeCuidado | undefined): FormDaOrientacao => ({
  texto: o?.texto ?? '', nivelPadrao: o?.nivelPadrao ?? null, evitar: o?.evitar ?? '', preferir: o?.preferir ?? '', evitarMarcas: o?.evitarMarcas ?? [],
  evitarExercicios: o?.evitarExercicios ?? [], preferirExercicios: o?.preferirExercicios ?? [],
});

/** Tudo vazio apaga a orientação no servidor. Alérgeno não cruza com exercício: sem marcas nem exercícios ligados. */
export const corpoDaOrientacao = (alvoTipo: AlvoDaOrientacao, alvoCodigo: string, f: FormDaOrientacao, versao: number | null) => ({
  alvoTipo, alvoCodigo, texto: f.texto.trim() || null, nivelPadrao: f.nivelPadrao, evitar: f.evitar.trim() || null,
  preferir: f.preferir.trim() || null, evitarMarcas: alvoTipo === 'ALERGENO' ? [] : f.evitarMarcas, versao,
  evitarExercicios: alvoTipo === 'ALERGENO' ? [] : f.evitarExercicios, preferirExercicios: alvoTipo === 'ALERGENO' ? [] : f.preferirExercicios,
});

/** "Não usar · Orientação escrita · Evitar: Impacto"; nulo sem nada escrito. */
export function resumoDaOrientacao(o: OrientacaoDeCuidado | undefined): string | null {
  if (!o) return null;
  const marcas = MARCAS.filter((m) => o.evitarMarcas.includes(m.valor)).map((m) => m.rotulo);
  return [
    o.nivelPadrao ? NIVEIS.find((n) => n.valor === o.nivelPadrao)!.rotulo : null,
    o.texto || o.evitar || o.preferir ? 'Orientação escrita' : null,
    marcas.length ? `Marcas: ${marcas.join(', ')}` : null,
    o.evitarExercicios?.length ? `Exercícios a evitar: ${o.evitarExercicios.length}` : null,
    o.preferirExercicios?.length ? `Exercícios a preferir: ${o.preferirExercicios.length}` : null,
  ].filter(Boolean).join(' · ') || null;
}
