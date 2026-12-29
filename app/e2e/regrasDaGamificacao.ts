import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { EmblemaDasRegras, PatenteDasRegras, Raridade, RegrasDaGamificacao, Temporada } from '../src/api/gamificacaoTipos';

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

const inteiros = (lista: string) => lista.split(',').map(Number);
const DEGRAUS = [...ler('Patente').matchAll(/^ {4}([A-Z]+)\("([^"]+)", new long\[\] \{([\d, ]+)\}, new long\[\] \{([\d, ]+)\}\)/gm)]
  .map(([, codigo, nome, permanente, temporada]) => ({ codigo: codigo as PatenteDasRegras['codigo'], nome, permanente: inteiros(permanente), temporada: inteiros(temporada) }));

const patentes = (escala: 'permanente' | 'temporada', xpDaSemana: number): PatenteDasRegras[] => DEGRAUS.map((p) => ({
  codigo: p.codigo, nome: p.nome, semanasEstimadas: Math.ceil(p[escala][0] / xpDaSemana), total: null, alunos: null,
  divisoes: p[escala].map((xp, i) => ({ divisao: p[escala].length === 1 ? null : 3 - i, xp })),
}));

export const PATENTES = patentes('permanente',
  constante('TREINOS_DA_SEMANA_DE_EXEMPLO') * constante('XP_TREINO_COMPLETO') + constante('XP_SEMANA_CUMPRIDA') + constante('XP_RECORDE'));
export const PATENTES_DA_TEMPORADA = patentes('temporada',
  constante('XP_TREINOS_NA_SEMANA') + constante('XP_SEMANA_CUMPRIDA') + constante('XP_RECORDE_NA_TEMPORADA'));

export const EMBLEMAS_DAS_REGRAS: EmblemaDasRegras[] = [
  ...ler('Emblema').matchAll(/^ {4}([A-Z0-9_]+)\((?:Familia\.)?([A-Z_]+), (?:Criterio\.)?[A-Z_]+, \d+, (\d+), ([A-Z]+), "([^"]+)", "([^"]+)"\)/gm),
].map(([, codigo, familia, grau, raridade, nome, comoGanha]) => ({
  codigo, nome, comoGanha, familia: familia as EmblemaDasRegras['familia'], familiaNome: FAMILIA[familia], nivel: Number(grau),
  raridade: raridade as Raridade, raridadeNome: RARIDADE[raridade as Raridade].nome, xp: familia === 'DIARIO' || familia === 'CARDIO' ? 0 : RARIDADE[raridade as Raridade].xp,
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
  modo: 'PERMANENTE', temporada: null, semDataDeNascimento: null,
};

/** Alunos fictícios em cada elo, do Ferro à Lenda. */
const comContagem = (elos: PatenteDasRegras[]) => elos.map((p, i) => ({ ...p, total: [12, 8, 5, 3, 2, 1, 1, 0][i] }));

/** O que o aluno recebe: sem secretos, sem nomes e com a contagem por elo. */
export const REGRAS_DO_ALUNO: RegrasDaGamificacao = { ...BASE, patentes: comContagem(PATENTES), emblemas: EMBLEMAS_DAS_REGRAS.filter((e) => !e.secreto) };

/** Uma temporada fictícia em andamento, como a API manda. */
export const TEMPORADA_ATUAL: Temporada = { codigo: 20272, nome: 'Temporada 2 · 2027', inicio: '2027-04-05', fim: '2027-07-04', diasRestantes: 23 };

/** O que o aluno recebe com as temporadas valendo: outra escala, outros pontos e emblema sem XP. */
export const REGRAS_DA_TEMPORADA: RegrasDaGamificacao = {
  ...BASE, modo: 'TEMPORADA', temporada: TEMPORADA_ATUAL, patentes: comContagem(PATENTES_DA_TEMPORADA),
  emblemas: REGRAS_DO_ALUNO.emblemas.map((e) => ({ ...e, xp: 0 })),
  ranking: { ...BASE.ranking, xpDeEmblemaConta: false },
  xp: {
    semanaCumprida: constante('XP_SEMANA_CUMPRIDA'), recorde: constante('XP_RECORDE_NA_TEMPORADA'), emblema: { COMUM: 0, RARO: 0, EPICO: 0, LENDARIO: 0 },
    treinosNaSemana: constante('XP_TREINOS_NA_SEMANA'), recordesPorSemana: constante('RECORDES_COM_XP_POR_SEMANA'),
    maximoNaSemana: constante('XP_TREINOS_NA_SEMANA') + constante('XP_SEMANA_CUMPRIDA') + constante('RECORDES_COM_XP_POR_SEMANA') * constante('XP_RECORDE_NA_TEMPORADA'),
  },
};

/** O que a equipe recebe. `alunos`: nomes fictícios por elo; sem nenhum, tudo zero. */
export function regrasDaEquipe(alunos: Partial<Record<PatenteDasRegras['codigo'], { id: string; nome: string; xp: number }[]>> = {}, participantes = 0, semDataDeNascimento = 0): RegrasDaGamificacao {
  const ha = Object.values(alunos).flat().length > 0;
  return {
    ...BASE,
    semDataDeNascimento,
    ranking: { ...BASE.ranking, participantes },
    patentes: PATENTES.map((p) => ({ ...p, total: alunos[p.codigo]?.length ?? 0, alunos: alunos[p.codigo] ?? [] })),
    emblemas: EMBLEMAS_DAS_REGRAS.map((e, i) => ({ ...e, ganharam: e.privado ? null : ha ? (i * 7) % 5 : 0 })),
  };
}
