/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import type { Fonte } from '../../dominio/painelDoInicio';
import { CartaoNotasNoTreino } from './CartaoNotasNoTreino';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Cartao', () => ({
  Cartao: ({ titulo, descricao, children }: { titulo: string; descricao?: string; children?: ReactNode }) =>
    require('react').createElement(require('react-native').View, { testID: 'cartao' },
      require('react').createElement(require('react-native').Text, { testID: 'titulo' }, titulo),
      require('react').createElement(require('react-native').Text, { testID: 'descricao' }, descricao), children),
}));
jest.mock('../../ui/Estados', () => ({
  MensagemErro: ({ texto, tentarDeNovo }: { texto: string; tentarDeNovo?: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: 'erro', accessibilityLabel: texto, onPress: tentarDeNovo }),
}));
jest.mock('../../ui/LinhaDaLista', () => ({
  ListaDeLinhas: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children),
  LinhaDaLista: ({ titulo, metadados, descricao, href, rotulo }: { titulo: string; metadados?: string; descricao?: string; href: string; rotulo?: string }) =>
    require('react').createElement(require('react-native').View, { testID: 'linha', href, accessibilityLabel: rotulo },
      require('react').createElement(require('react-native').Text, null, [titulo, metadados, descricao].filter(Boolean).join(' | '))),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const HOJE = '2026-11-30';

function aviso(id: string, alunoId: string, alunoNome: string, exercicioNome: string | null, criadoEm: string): AvisoDeNotaNoTreino {
  return { id, alunoId, alunoNome, exercicioNome, data: criadoEm.slice(0, 10), criadoEm, vistoEm: null };
}

const pronta = (avisos: AvisoDeNotaNoTreino[]): Fonte<AvisosDeNotaNoTreino> => ({ situacao: 'pronta', dados: { avisos } });

function montar(fonte: Fonte<AvisosDeNotaNoTreino>, extra: { meus?: boolean; regraLigada?: boolean; aoTentarDeNovo?: () => void } = {}) {
  let r!: ReactTestRenderer;
  Renderer.act(() => {
    r = Renderer.create(<CartaoNotasNoTreino fonte={fonte} hoje={HOJE} meus={extra.meus ?? false} regraLigada={extra.regraLigada}
      aoTentarDeNovo={extra.aoTentarDeNovo ?? (() => undefined)} />);
  });
  return r;
}

const textos = (r: ReactTestRenderer) => r.root.findAllByType(require('react-native').Text).map((t) => [t.props.children].flat().join(''));

describe('CartaoNotasNoTreino', () => {
  test('agrupa por aluno, cada linha abre a ficha na aba Acompanhamento, sem texto de nota', () => {
    const r = montar(pronta([
      aviso('a1', 'ana', 'Ana', 'Agachamento livre', '2026-11-30T12:00:00Z'),
      aviso('b1', 'bruno', 'Bruno', 'Supino reto', '2026-11-29T12:00:00Z'),
      aviso('a2', 'ana', 'Ana', 'Remada', '2026-11-28T12:00:00Z'),
    ]), { meus: true });
    expect(r.root.findByProps({ testID: 'titulo' }).props.children).toBe('Notas no treino');
    expect(r.root.findByProps({ testID: 'descricao' }).props.children).toBe('3 notas de 2 alunos nos últimos 14 dias. · Só os meus alunos');
    // O renderer acha a mesma linha duas vezes (componente e nativo): conta os endereços sem repetir.
    expect([...new Set(r.root.findAllByProps({ testID: 'linha' }).map((l) => l.props.href))]).toEqual(['/treinador/alunos/ana?aba=acompanhamento', '/treinador/alunos/bruno?aba=acompanhamento']);
    expect(textos(r)).toEqual(expect.arrayContaining([
      'Ana · 2 notas | Última hoje | Agachamento livre, Remada',
      'Bruno escreveu uma nota em Supino reto | Ontem',
    ]));
  });

  test('some enquanto carrega, com o recurso desligado e sem avisos (regra não informada)', () => {
    expect(montar({ situacao: 'carregando' }).toJSON()).toBeNull();
    expect(montar({ situacao: 'desligada' }).toJSON()).toBeNull();
    expect(montar(pronta([])).toJSON()).toBeNull();
  });

  test('com a regra ligada e nenhum aviso, mostra o vazio', () => {
    const r = montar(pronta([]), { regraLigada: true });
    expect(textos(r)).toContain('Nenhuma nota no treino nos últimos 14 dias.');
    expect(r.root.findAllByProps({ testID: 'linha' })).toHaveLength(0);
  });

  test('falhou: erro com "Tentar de novo"', () => {
    const tentar = jest.fn();
    const r = montar({ situacao: 'falhou' }, { aoTentarDeNovo: tentar });
    const erro = r.root.findByProps({ testID: 'erro' });
    expect(erro.props.accessibilityLabel).toBe('As notas no treino não carregaram.');
    Renderer.act(() => erro.props.onPress());
    expect(tentar).toHaveBeenCalled();
  });

  test('mais de 5 alunos: mostra 5 e diz quantos sobraram', () => {
    const avisos = Array.from({ length: 6 }, (_, i) => aviso(`x${i}`, `al${i}`, `Aluno ${i}`, 'Remada', `2026-11-30T0${i}:00:00Z`));
    const r = montar(pronta(avisos));
    expect(new Set(r.root.findAllByProps({ testID: 'linha' }).map((l) => l.props.href)).size).toBe(5);
    expect(textos(r)).toContain('E mais 1 aluno com notas.');
  });
});
