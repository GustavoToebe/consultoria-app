/**
 * O formulário de Perfil › Minha academia (`aluno/conta/FolhaMinhaAcademia`) sobre a regra de `dominio/cargasPossiveis`: o que
 * a tela edita, os erros que impedem salvar e a academia que sai dele. Tudo em kg.
 */
import { ANILHAS_SUGERIDAS, faixaDosHalteres, halteresDaFaixa, HALTERES_MAXIMO, normalizarAcademia, type Academia } from './cargasPossiveis';
import { numeroParaTela } from './formatos';

export interface FormularioDaAcademia {
  anilhas: number[];
  auxiliares: number[];
  halterMenor: number | null;
  halterMaior: number | null;
  halterPasso: number | null;
}

export type ErrosDaAcademia = Partial<Record<'halteres', string>>;

export const ERRO_DO_PESO_DO_INVENTARIO = 'Use um peso de 0,01 a 1.000 kg, com até 2 casas.';

/** O formulário de uma academia salva; sem academia, as anilhas citadas na gravação já vêm marcadas (o aluno desmarca). */
export function formularioDaAcademia(a: Academia | null): FormularioDaAcademia {
  const faixa = a ? faixaDosHalteres(a.halteresKg) : null;
  return {
    anilhas: a ? [...a.anilhasKg] : [...ANILHAS_SUGERIDAS],
    auxiliares: a ? [...a.pilha.auxiliaresKg] : [],
    halterMenor: faixa?.menorKg ?? null,
    halterMaior: faixa?.maiorKg ?? null,
    halterPasso: faixa?.passoKg ?? null,
  };
}

/** Só o que impede salvar; vazio = pode salvar. Nunca repete o valor digitado. */
export function errosDaAcademia(f: FormularioDaAcademia): ErrosDaAcademia {
  const erros: ErrosDaAcademia = {};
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
    pilha: { auxiliaresKg: f.auxiliares },
    halteresKg: halteresDaFaixa(f.halterMenor, f.halterMaior, f.halterPasso) ?? [],
  });
}

const emLista = (kg: readonly number[]) => {
  const n = kg.map((p) => numeroParaTela(p, 2));
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n.at(-1)} kg` : `${n[0]} kg`;
};

/** O resumo da linha "Anilhas" (e "Anilhas em cima da pilha"): "20, 10, 5 e 2,5 kg". */
export const textoDosPesos = (kg: readonly number[] | undefined): string => (kg?.length ? emLista(kg) : 'Nenhuma informada');

/** O resumo da linha "Halteres": "De 2 a 40 kg, de 2 em 2". */
export function textoDosHalteres(kg: readonly number[] | undefined): string {
  if (!kg?.length) return 'Nenhum informado';
  const faixa = faixaDosHalteres(kg);
  return faixa && kg.length > 1 ? `De ${numeroParaTela(faixa.menorKg, 2)} a ${numeroParaTela(faixa.maiorKg, 2)} kg, de ${numeroParaTela(faixa.passoKg, 2)} em ${numeroParaTela(faixa.passoKg, 2)}` : emLista(kg);
}
