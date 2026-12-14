import type { ConteudoTreino, Exercicio } from '../api/tipos';
import {
  exerciciosForaDaBiblioteca, foraDaBiblioteca, mesmoNomeNaBiblioteca, modalidadeDoNovo, nomeOcupadoNoOutroLado, textoDoVinculo,
  vincularNaBiblioteca,
} from './adicionarNaBiblioteca';
import { exercicio, sessao } from './exemplosDeTreino.apoioTeste';

const doCatalogo = (id: string, nome: string, modalidade: Exercicio['modalidade'] = 'LIVRE'): Exercicio => ({
  id, nome, modalidade, grupoMuscular: 'Costas', equipamento: null, videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null,
});
const BIBLIOTECA = [doCatalogo('b1', 'Remada Curvada'), doCatalogo('b2', 'Esteira', 'CARDIO')];

const conteudo = (): ConteudoTreino => ({
  objetivo: null, orientacoes: null, sessoes: [
    sessao('s1', [
      exercicio('a', { nome: 'remada  curvada ' }),
      exercicio('b', { nome: 'Rosca direta' }),
      exercicio('c', { nome: 'Remada curvada', exercicioId: 'outro' }),
    ]),
    sessao('s2', [exercicio('d', { nome: 'Rémada curváda' }), exercicio('e', { nome: 'Remada curvada', modalidade: 'CARDIO' })]),
    sessao('s3', [exercicio('f', { nome: 'Rosca direta' })]),
  ],
});

describe('adicionarNaBiblioteca', () => {
  it('acha na biblioteca sem diferença de acento, caixa e espaços; cardio só casa com cardio', () => {
    expect(mesmoNomeNaBiblioteca({ nome: '  rémada   CURVADA', modalidade: null }, BIBLIOTECA)?.id).toBe('b1');
    expect(mesmoNomeNaBiblioteca({ nome: 'Remada curvada', modalidade: 'CARDIO' }, BIBLIOTECA)).toBeNull();
    expect(mesmoNomeNaBiblioteca({ nome: 'esteira', modalidade: 'LIVRE' }, BIBLIOTECA)).toBeNull();
    expect(mesmoNomeNaBiblioteca({ nome: 'esteira', modalidade: 'CARDIO' }, BIBLIOTECA)?.id).toBe('b2');
    expect(mesmoNomeNaBiblioteca({ nome: '   ', modalidade: null }, BIBLIOTECA)).toBeNull();
  });

  it('nome ocupado do outro lado: a conta da API (caixa e pontas, não acento), só quando a modalidade difere', () => {
    expect(nomeOcupadoNoOutroLado({ nome: '  ESTEIRA ', modalidade: 'LIVRE' }, BIBLIOTECA)?.id).toBe('b2');
    expect(nomeOcupadoNoOutroLado({ nome: 'remada curvada', modalidade: 'CARDIO' }, BIBLIOTECA)?.id).toBe('b1');
    // Do mesmo lado é o "Vincular agora" (`mesmoNomeNaBiblioteca`); só acento diferente a API aceita criar.
    expect(nomeOcupadoNoOutroLado({ nome: 'Esteira', modalidade: 'CARDIO' }, BIBLIOTECA)).toBeNull();
    expect(nomeOcupadoNoOutroLado({ nome: 'Estéira', modalidade: 'LIVRE' }, BIBLIOTECA)).toBeNull();
    expect(nomeOcupadoNoOutroLado({ nome: ' ', modalidade: null }, BIBLIOTECA)).toBeNull();
  });

  it('vincula todas as ocorrências do mesmo nome fora da biblioteca, em todas as sessões, e só o exercicioId', () => {
    const antes = conteudo();
    const { conteudo: depois, vinculados } = vincularNaBiblioteca(antes, 'Remada curvada', BIBLIOTECA[0]);
    expect(vinculados).toBe(2);
    expect(depois.sessoes[0].exercicios.map((e) => e.exercicioId)).toEqual(['b1', null, 'outro']);
    // O já vinculado a outro exercício e o cardio com o mesmo nome ficam como estavam.
    expect(depois.sessoes[1].exercicios.map((e) => e.exercicioId)).toEqual(['b1', null]);
    // O nome de exibição não muda; a sessão sem nada a vincular é a mesma.
    expect(depois.sessoes[1].exercicios[0].nome).toBe('Rémada curváda');
    expect(depois.sessoes[2]).toBe(antes.sessoes[2]);
  });

  it('sem nada a vincular devolve o mesmo conteúdo', () => {
    const antes = conteudo();
    expect(vincularNaBiblioteca(antes, 'Supino', BIBLIOTECA[0])).toEqual({ conteudo: antes, vinculados: 0 });
    expect(vincularNaBiblioteca(antes, '  ', BIBLIOTECA[0]).conteudo).toBe(antes);
  });

  it('lista os de fora da biblioteca um por nome, na ordem em que aparecem; sem nome não entra', () => {
    const c = conteudo();
    c.sessoes[2].exercicios.push(exercicio('g', { nome: '' }));
    expect(exerciciosForaDaBiblioteca(c.sessoes).map((e) => e.uid)).toEqual(['a', 'b', 'e']);
    expect(foraDaBiblioteca(exercicio('h', { nome: ' ' }))).toBe(false);
  });

  it('modalidade do novo: a do treino quando existe, senão Outro', () => {
    expect(modalidadeDoNovo({ modalidade: 'MAQUINA' })).toBe('MAQUINA');
    expect(modalidadeDoNovo({ modalidade: null })).toBe('OUTRO');
    expect(modalidadeDoNovo({ modalidade: 'toString' })).toBe('OUTRO');
  });

  it('texto do aviso conta as ocorrências e diz se criou', () => {
    expect(textoDoVinculo(1, 'Remada', false)).toBe('“Remada” vinculado à biblioteca.');
    expect(textoDoVinculo(3, 'Remada', true)).toBe('“Remada” adicionado à biblioteca e vinculado em 3 exercícios do treino.');
  });
});
