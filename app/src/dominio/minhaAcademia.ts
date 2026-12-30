/**
 * O formulário de Perfil › Minha academia (`aluno/conta/FolhaMinhaAcademia`) sobre a regra de `dominio/cargasPossiveis`: o que
 * a tela edita, os erros que impedem salvar e a academia que sai dele. Tudo em kg.
 */
import { ANILHAS_SUGERIDAS, faixaDosHalteres, halteresDaFaixa, HALTERES_MAXIMO, normalizarAcademia, pesoDoInventarioValido, type Academia } from './cargasPossiveis';

export interface FormularioDaAcademia {
  anilhas: number[];
  passo: number | null;
  maximo: number | null;
  auxiliares: number[];
  halterMenor: number | null;
  halterMaior: number | null;
  halterPasso: number | null;
}

export type ErrosDaAcademia = Partial<Record<'passo' | 'maximo' | 'halteres', string>>;

export const ERRO_DO_PESO_DO_INVENTARIO = 'Use um peso de 0,01 a 1.000 kg, com até 2 casas.';

/** O formulário de uma academia salva; sem academia, as anilhas citadas na gravação já vêm marcadas (o aluno desmarca). */
export function formularioDaAcademia(a: Academia | null): FormularioDaAcademia {
  const faixa = a ? faixaDosHalteres(a.halteresKg) : null;
  return {
    anilhas: a ? [...a.anilhasKg] : [...ANILHAS_SUGERIDAS],
    passo: a?.pilha.passoKg ?? null,
    maximo: a?.pilha.maximoKg ?? null,
    auxiliares: a ? [...a.pilha.auxiliaresKg] : [],
    halterMenor: faixa?.menorKg ?? null,
    halterMaior: faixa?.maiorKg ?? null,
    halterPasso: faixa?.passoKg ?? null,
  };
}

/** Só o que impede salvar; vazio = pode salvar. Nunca repete o valor digitado. */
export function errosDaAcademia(f: FormularioDaAcademia): ErrosDaAcademia {
  const erros: ErrosDaAcademia = {};
  if (f.passo != null && !pesoDoInventarioValido(f.passo)) erros.passo = ERRO_DO_PESO_DO_INVENTARIO;
  if (f.maximo != null && !pesoDoInventarioValido(f.maximo)) erros.maximo = ERRO_DO_PESO_DO_INVENTARIO;
  else if (f.maximo != null && f.passo == null) erros.passo = 'Informe o passo da pilha (o peso de cada furo).';
  const algumHalter = f.halterMenor != null || f.halterMaior != null || f.halterPasso != null;
  if (algumHalter && !halteresDaFaixa(f.halterMenor, f.halterMaior, f.halterPasso)) {
    erros.halteres = `Preencha o menor, o maior e de quanto em quanto (do menor ao maior, no máximo ${HALTERES_MAXIMO} pesos).`;
  }
  return erros;
}

/** A academia com as anilhas de "Minhas anilhas" (a tela do treino); o resto do cadastro fica como estava. */
export const comAnilhasDaAcademia = (a: Academia | null, anilhasKg: readonly number[]): Academia | null => normalizarAcademia({ ...a, anilhasKg });

/** A academia que o formulário salva; tudo vazio = sem academia (`null`, a sugestão de sempre). */
export function academiaDoFormulario(f: FormularioDaAcademia): Academia | null {
  return normalizarAcademia({
    anilhasKg: f.anilhas,
    pilha: { passoKg: f.passo, maximoKg: f.maximo, auxiliaresKg: f.auxiliares },
    halteresKg: halteresDaFaixa(f.halterMenor, f.halterMaior, f.halterPasso) ?? [],
  });
}
