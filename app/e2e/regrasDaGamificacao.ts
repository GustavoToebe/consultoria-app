import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { EmblemaDasRegras, PatenteDasRegras, Raridade, RegrasDaGamificacao } from '../src/api/gamificacaoTipos';

/**
 * A resposta de `GET .../gamificacao/regras` montada com os valores do Java que calcula (`gamificacao/regras/*.java`), para os
 * testes da tela: mudou o ponto, a patente ou o emblema lá, muda aqui sem ninguém digitar. Playwright e jest rodam em `app/`.
 */
const ler = (classe: string) =>
  readFileSync(resolve(process.cwd(), `../api/src/main/java/br/com/treinos/api/gamificacao/regras/${classe}.java`), 'utf8');

const calculo = ler('Calculo');
export function constante(nome: string): number {
  const achada = new RegExp(`int ${nome} = (\\d+);`).exec(calculo);
  if (!achada) throw new Error(`Constante ${nome} não encontrada no Calculo.java`);
  return Number(achada[1]);
}

const RARIDADE = Object.fromEntries(
  [...ler('Raridade').matchAll(/([A-Z]+)\("([^"]+)", (\d+)\)/g)].map(([, codigo, nome, xp]) => [codigo, { nome, xp: Number(xp) }]),
) as Record<Raridade, { nome: string; xp: number }>;
const FAMILIA = Object.fromEntries([...ler('Familia').matchAll(/([A-Z_]+)\("([^"]+)"\)/g)].map(([, codigo, nome]) => [codigo, nome]));

const SEMANA = constante('TREINOS_DA_SEMANA_DE_EXEMPLO') * constante('XP_TREINO_COMPLETO') + constante('XP_SEMANA_CUMPRIDA') + constante('XP_RECORDE');

export const PATENTES: PatenteDasRegras[] = [...ler('Patente').matchAll(/^ {4}([A-Z]+)\("([^"]+)", ([\d, ]+)\)/gm)].map(([, codigo, nome, inicios]) => {
  const xps = inicios.split(',').map(Number);
  return {
    codigo: codigo as PatenteDasRegras['codigo'], nome, semanasEstimadas: Math.ceil(xps[0] / SEMANA), total: null, alunos: null,
    divisoes: xps.map((xp, i) => ({ divisao: xps.length === 1 ? null : 3 - i, xp })),
  };
});

export const EMBLEMAS_DAS_REGRAS: EmblemaDasRegras[] = [
  ...ler('Emblema').matchAll(/^ {4}([A-Z0-9_]+)\((?:Familia\.)?([A-Z_]+), (?:Criterio\.)?[A-Z_]+, \d+, (\d+), ([A-Z]+), "([^"]+)", "([^"]+)"\)/gm),
].map(([, codigo, familia, grau, raridade, nome, comoGanha]) => ({
  codigo, nome, comoGanha, familia: familia as EmblemaDasRegras['familia'], familiaNome: FAMILIA[familia], nivel: Number(grau),
  raridade: raridade as Raridade, raridadeNome: RARIDADE[raridade as Raridade].nome, xp: familia === 'DIARIO' ? 0 : RARIDADE[raridade as Raridade].xp,
  secreto: familia === 'SECRETO', privado: familia === 'DIARIO', ganharam: null,
}));

const BASE: Omit<RegrasDaGamificacao, 'patentes' | 'emblemas'> = {
  xp: {
    treinoCompleto: constante('XP_TREINO_COMPLETO'), treinoParcial: constante('XP_TREINO_PARCIAL'), semanaCumprida: constante('XP_SEMANA_CUMPRIDA'),
    recorde: constante('XP_RECORDE'), recordesPorDia: constante('RECORDES_COM_XP_POR_DIA'),
    emblema: Object.fromEntries(Object.entries(RARIDADE).map(([r, v]) => [r, v.xp])) as Record<Raridade, number>,
  },
  sequencia: {
    tetoDiasSemDiaFixo: constante('TETO_DE_DIAS_SEM_DIA_FIXO'), semanasPorFolga: constante('SEMANAS_POR_FOLGA'), maximoDeFolgas: constante('MAXIMO_DE_FOLGAS'),
  },
  ranking: { tamanho: 10, xpDeEmblemaConta: true, participantes: null },
};

/** O que o aluno recebe: sem secretos e sem contagem nenhuma. */
export const REGRAS_DO_ALUNO: RegrasDaGamificacao = { ...BASE, patentes: PATENTES, emblemas: EMBLEMAS_DAS_REGRAS.filter((e) => !e.secreto) };

/** O que a equipe recebe. `alunos`: nomes fictícios por patente; sem nenhum, tudo zero. */
export function regrasDaEquipe(alunos: Partial<Record<PatenteDasRegras['codigo'], { id: string; nome: string; xp: number }[]>> = {}, participantes = 0): RegrasDaGamificacao {
  const ha = Object.values(alunos).flat().length > 0;
  return {
    ...BASE,
    ranking: { ...BASE.ranking, participantes },
    patentes: PATENTES.map((p) => ({ ...p, total: alunos[p.codigo]?.length ?? 0, alunos: alunos[p.codigo] ?? [] })),
    emblemas: EMBLEMAS_DAS_REGRAS.map((e, i) => ({ ...e, ganharam: e.privado ? null : ha ? (i * 7) % 5 : 0 })),
  };
}
