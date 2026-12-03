import type { ExercicioPlano, Serie } from '../api/tipos';
import { novaSerieDeCardio } from './editorTreino';
import { exercicio, grupo, serie } from './exemplosDeTreino.apoioTeste';
import { linhaDoExercicio } from './inspetorDoTreino';
import { indiceDeDestinoValido, linhaDaPendencia, linhaDeGrupo, moverNoSimples, podeArrastarNoSimples, resumoDaLinhaAvancada, rotuloDoGrupoSimples } from './listaSimples';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { deOndeHerdar, herdarDoDeCima } from './modoSimples';

let mockContador = 0;
jest.mock('./uid', () => ({ novoUid: () => `uid-${++mockContador}` }));

const CONFIG = CONFIGURACAO_PADRAO;
const solto = (uid: string) => exercicio(uid, { series: [serie(`${uid}-1`, { repsMin: 8, repsMax: 10, descansoSegundos: 90 })] });
const membro = (uid: string, g: string) => ({ ...solto(uid), grupoUid: g });

/** a, [g1 g2 g3], b, [h1 h2], c */
const lista = (): ExercicioPlano[] => [solto('a'), membro('g1', 'G'), membro('g2', 'G'), membro('g3', 'G'), solto('b'), membro('h1', 'H'), membro('h2', 'H'), solto('c')];
const uids = (l: readonly ExercicioPlano[]) => l.map((e) => e.uid);

/** Cada grupo continua junto e com os membros na mesma ordem. */
function gruposIntactos(antes: readonly ExercicioPlano[], depois: readonly ExercicioPlano[]) {
  for (const g of new Set(antes.flatMap((e) => (e.grupoUid ? [e.grupoUid] : [])))) {
    const membrosAntes = uids(antes.filter((e) => e.grupoUid === g));
    const inicio = depois.findIndex((e) => e.grupoUid === g);
    expect(uids(depois.slice(inicio, inicio + membrosAntes.length))).toEqual(membrosAntes);
    expect(depois.filter((e) => e.grupoUid === g)).toHaveLength(membrosAntes.length);
  }
}

describe('linha de grupo', () => {
  it('linhaDeGrupo e podeArrastarNoSimples', () => {
    expect(linhaDeGrupo(solto('a'))).toBe(false);
    expect(linhaDeGrupo(membro('g', 'G'))).toBe(true);
    expect(podeArrastarNoSimples(solto('a'))).toBe(true);
    expect(podeArrastarNoSimples(membro('g', 'G'))).toBe(false);
  });

  it('rotuloDoGrupoSimples: "Avançado · <combinação>"; só "Avançado" sem o grupo; nulo fora de grupo', () => {
    const grupos = [grupo('G', 'SUPERSET'), grupo('H', 'CIRCUITO', { voltas: 3 })];
    expect(rotuloDoGrupoSimples(membro('g1', 'G'), grupos, CONFIG)).toBe('Avançado · Superset');
    expect(rotuloDoGrupoSimples(membro('h1', 'H'), grupos)).toBe('Avançado · Circuito');
    expect(rotuloDoGrupoSimples(membro('x', 'X'), grupos, CONFIG)).toBe('Avançado');
    expect(rotuloDoGrupoSimples(solto('a'), grupos, CONFIG)).toBeNull();
  });
});

describe('linhaDaPendencia', () => {
  it('o exercício da pendência; pendência só do grupo vai ao primeiro membro dele; nada achado, nulo', () => {
    const l = lista();
    expect(linhaDaPendencia(l, ['b'])).toBe('b');
    expect(linhaDaPendencia(l, ['H'])).toBe('h1');
    expect(linhaDaPendencia(l, ['G', 'g3'])).toBe('g3');
    expect(linhaDaPendencia(l, ['X'])).toBeNull();
  });
});

describe('indiceDeDestinoValido e moverNoSimples', () => {
  it('linha de grupo não se move: nulo e a mesma lista', () => {
    const l = lista();
    for (const de of [1, 2, 3, 5, 6]) {
      for (let para = 0; para < l.length; para++) {
        expect(indiceDeDestinoValido(l, de, para)).toBeNull();
        expect(moverNoSimples(l, de, para)).toBe(l);
      }
    }
  });

  it('soltar entre dois membros do mesmo grupo é recusado; antes do primeiro e depois do último vale', () => {
    const l = lista();
    // "a" (0) solto: no resto [g1 g2 g3 b h1 h2 c], os índices 1 e 2 caem dentro de G, 5 dentro de H.
    expect([0, 1, 2, 3, 4, 5, 6].map((p) => indiceDeDestinoValido(l, 0, p))).toEqual([0, null, null, 3, 4, null, 6]);
    expect(uids(moverNoSimples(l, 0, 3))).toEqual(['g1', 'g2', 'g3', 'a', 'b', 'h1', 'h2', 'c']);
    expect(moverNoSimples(l, 0, 2)).toBe(l);
    // "c" (7) sobe: antes de H (5) vale, dentro de H (6) não, antes de G (1) vale.
    expect(indiceDeDestinoValido(l, 7, 6)).toBeNull();
    expect(uids(moverNoSimples(l, 7, 5))).toEqual(['a', 'g1', 'g2', 'g3', 'b', 'c', 'h1', 'h2']);
    expect(uids(moverNoSimples(l, 7, 1))).toEqual(['a', 'c', 'g1', 'g2', 'g3', 'b', 'h1', 'h2']);
    // Entre dois grupos diferentes vale.
    const juntos = [membro('g1', 'G'), membro('g2', 'G'), membro('h1', 'H'), membro('h2', 'H'), solto('c')];
    expect(uids(moverNoSimples(juntos, 4, 2))).toEqual(['g1', 'g2', 'c', 'h1', 'h2']);
  });

  it('fora da lista ajusta à ponta; sem mudança devolve a mesma lista', () => {
    const l = lista();
    expect(indiceDeDestinoValido(l, 0, 99)).toBe(7);
    expect(uids(moverNoSimples(l, 0, 99)).at(-1)).toBe('a');
    expect(indiceDeDestinoValido(l, 7, -3)).toBe(0);
    expect(moverNoSimples(l, 4, 4)).toBe(l);
    expect(indiceDeDestinoValido(l, 42, 0)).toBeNull();
    expect(indiceDeDestinoValido([], 0, 0)).toBeNull();
  });

  it('qualquer movimento, válido ou não, mantém os grupos juntos e na mesma ordem, sem mudar a lista original', () => {
    const l = lista();
    const antes = JSON.parse(JSON.stringify(l));
    for (let de = 0; de < l.length; de++) {
      for (let para = -1; para <= l.length; para++) {
        const depois = moverNoSimples(l, de, para);
        expect(depois).toHaveLength(l.length);
        expect(new Set(uids(depois))).toEqual(new Set(uids(l)));
        gruposIntactos(l, depois);
      }
    }
    expect(l).toEqual(antes);
  });

  it('herdar no Simples não mexe em grupo: a base nunca é linha de grupo e a sessão não muda', () => {
    const l = lista();
    const antes = JSON.parse(JSON.stringify(l));
    const novo = exercicio('novo', { nome: 'Crucifixo' });
    const base = deOndeHerdar(l.slice(0, 4), novo, CONFIG);
    expect(base?.uid).toBe('a');
    const r = herdarDoDeCima(base, novo, CONFIG);
    expect(r.grupoUid).toBeNull();
    expect(l).toEqual(antes);
  });
});

describe('resumoDaLinhaAvancada', () => {
  it('força usa a linha da lista do Avançado; cardio, o resumo da lista; sem séries, a pendência', () => {
    const series: Serie[] = [serie('w', { tipo: 'WARM_UP' }), serie('s1', { descansoSegundos: 90 }), serie('s2', { descansoSegundos: 90 })];
    const forca = exercicio('f', { series });
    expect(resumoDaLinhaAvancada(forca, CONFIG)).toBe(linhaDoExercicio(forca, CONFIG));
    expect(resumoDaLinhaAvancada(forca, CONFIG)).toMatch(/^3 séries · /);
    const cardio = exercicio('c', { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), cardio: { duracaoMin: 30, distanciaKm: 5 } }] });
    expect(resumoDaLinhaAvancada(cardio, CONFIG)).toBe('Contínuo · 30 min · 5 km');
    expect(resumoDaLinhaAvancada(exercicio('v'), null)).toBe('Sem séries');
    expect(resumoDaLinhaAvancada(exercicio('vc', { modalidade: 'CARDIO' }), null)).toBe('Sem prescrição');
  });
});
