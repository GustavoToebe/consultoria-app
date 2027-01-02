import type { AlergenosDaDieta } from '../api/tipos';
import { juntarComE } from './agendaPresencial';

/**
 * Alerta de alérgeno na dieta (`docs/planos/alergenos-na-dieta.md`). O servidor manda o que cada alimento contém; o que não
 * veio é "não conferido". O app nunca diz que um alimento não contém, é liberado ou é seguro.
 */
/** `grupo` só vale no item escrito à mão (sem alimento); `suplemento`: a linha leva a marca junto do nome. */
export interface AlimentoNoPlano { alimentoId: string | null; nome: string; grupo?: string | null; suplemento?: boolean }
export interface AvisoDeAlergeno { tom: 'perigo' | 'atencao' | 'neutro'; texto: string }

/** Suplemento escrito à mão e medicação não têm alimento: nunca estão conferidos. Um aviso para o cartão inteiro. */
export const SUPLEMENTO_ESCRITO: readonly AlimentoNoPlano[] = [{ alimentoId: null, nome: '' }];

/** As linhas da suplementação no cruzamento: a da biblioteca tem alimento; a escrita à mão, não. */
export const suplementoNoPlano = (s: { alimentoId?: string | null; nome: string }): AlimentoNoPlano =>
  ({ alimentoId: s.alimentoId ?? null, nome: s.nome, suplemento: true });

/** Campo reservado do 422 `CONFIRMAR_AVISOS`: o resumo dos alertas, que a confirmação devolve. Nunca aparece na tela. */
const CAMPO_DA_ASSINATURA = 'assinaturaDosAlertas';
export function separarAssinatura<T extends { field: string; message: string }>(campos: readonly T[]): { assinatura: string | undefined; campos: T[] } {
  return { assinatura: campos.find((c) => c.field === CAMPO_DA_ASSINATURA)?.message, campos: campos.filter((c) => c.field !== CAMPO_DA_ASSINATURA) };
}

export const TEXTO_DA_RESTRICAO = 'Há uma restrição para este item. Fale com o responsável.';
/** A dieta guardada no aparelho antes dos alertas, aberta sem internet: o silêncio pareceria "pode comer". */
export const TEXTO_DA_DIETA_SEM_CONFERIR = 'Não foi possível conferir os alérgenos desta dieta. Conecte à internet para atualizar e veja os rótulos.';
/** Só a equipe sem acesso ao dado sensível recebe `restrito`: sabe que há restrição, sem o motivo. */
export const TEXTO_DO_ALUNO_RESTRITO = 'Este aluno tem uma restrição alimentar. Confira o rótulo e fale com o responsável.';

const chave = (nome: string) => nome.trim().toLocaleLowerCase('pt-BR');
const emFrase = (rotulos: readonly string[]) => juntarComE(rotulos.map((r) => r.toLocaleLowerCase('pt-BR')));

/**
 * Os avisos de um alimento ou, com vários itens, do prato (a opção da refeição): um item contém, o prato contém; um não
 * conferido, o prato não conferido. A classificação vale para o alimento com o nome dele: renomeado no plano, deixa de estar
 * conferido (a alergia ao próprio alimento ou ao grupo continua valendo). O que já saiu como "Cuidado registrado" não volta
 * como "Não conferido".
 */
export function avisosDeAlergeno(itens: readonly AlimentoNoPlano[], dados: AlergenosDaDieta | null | undefined): AvisoDeAlergeno[] {
  if (!dados || !itens.length) return [];
  const achados = itens.map((item) => ({ item, alimento: item.alimentoId ? dados.alimentos.find((a) => a.alimentoId === item.alimentoId) : undefined }));
  if (dados.restrito) return achados.some((a) => a.alimento) ? [{ tom: 'atencao', texto: TEXTO_DA_RESTRICAO }] : [];
  const contem = new Set<string>();
  const cuidados = new Set<string>();
  const faltam = new Set<string>();
  let naoUsar = false;
  for (const { item, alimento } of achados) {
    const mesmoNome = !!alimento?.nome && (chave(item.nome) === chave(alimento.nome)
      || (!!item.suplemento && chave(item.nome).startsWith(`${chave(alimento.nome)} (`)));
    const doItem = alimento && mesmoNome ? alimento.contem : [];
    // Escrito à mão não tem alimento: o grupo dele é o que há para cruzar.
    // Pode haver dois cuidados no mesmo grupo (alergia e intolerância): vale o mais forte.
    const doGrupo = !item.alimentoId && item.grupo ? dados.grupos?.filter((g) => chave(g.grupo) === chave(item.grupo!)) ?? [] : [];
    doGrupo.forEach((g) => cuidados.add(g.grupo));
    naoUsar ||= doGrupo.some((g) => g.naoUsar);
    doItem.forEach((r) => contem.add(r));
    dados.alergias.filter((r) => !doItem.includes(r)).forEach((r) => faltam.add(r));
    alimento?.sempre.forEach((c) => cuidados.add(c));
    naoUsar ||= !!alimento?.naoUsar;
  }
  const tom = naoUsar ? 'perigo' : 'atencao';
  const avisos: AvisoDeAlergeno[] = [];
  if (contem.size) avisos.push({ tom, texto: `Contém ${emFrase([...contem])}` });
  if (cuidados.size) avisos.push({ tom, texto: `Cuidado registrado: ${juntarComE([...cuidados])}` });
  const semConferir = [...faltam].filter((r) => !contem.has(r) && !cuidados.has(r));
  if (semConferir.length) avisos.push({ tom: 'neutro', texto: `Não conferido para ${emFrase(semConferir)}, veja o rótulo` });
  return avisos;
}

/** O aviso do alto da dieta: a restrição sem motivo ou os cuidados só escritos, que não geram alerta no alimento. */
export function avisoGeralDeAlergeno(dados: AlergenosDaDieta | null | undefined): string | null {
  if (!dados) return null;
  if (dados.restrito) return TEXTO_DO_ALUNO_RESTRITO;
  return dados.semAlerta.length ? `Cuidado sem alerta automático: ${juntarComE(dados.semAlerta)}. Veja o rótulo.` : null;
}
