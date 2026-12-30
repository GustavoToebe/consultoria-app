import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { FatoDosPrimeirosPassos, PrimeirosPassosDaApi } from '../api/tipos';
import {
  chavePrimeirosPassos, dispensar, ESTADO_INICIAL, estadoDaLeitura, lerEstado, montarPrimeirosPassos, montarPassosDoTeste, mostrarDeNovo, PASSOS, PASSOS_DO_TESTE, resumoDosFeitos,
  serializarEstado, temPrimeirosPassos, type ContextoDosPassos,
} from './primeirosPassos';
import { itemDoCaminho, ehItemEmbutido } from './rotasDasConfiguracoes';

/** Todas as permissões que os passos citam e as de leitura que as telas pedem. */
const LER = ['ALUNO_LER', 'TREINO_LER', 'DIETA_LER', 'MODELO_LER', 'QUESTIONARIO_LER', 'FINANCEIRO_LER', 'CONTRATO_LER', 'AGENDA_LER', 'EQUIPE_LER', 'BIBLIOTECA_LER', 'INSCRICAO_LER'];
const TODAS = [...LER, ...new Set([...PASSOS.flatMap((p) => p.acoes), ...PASSOS_DO_TESTE.map((p) => p.acao)].flatMap((a) => a.permissoes.flat()))];

const dono = (sobre: Partial<ContextoDosPassos> = {}): ContextoDosPassos => ({
  pode: (c) => TODAS.includes(c), administrador: true, soAlunosProprios: false, pagamentosHabilitados: true, contratosHabilitados: true, funcionalidades: undefined, ...sobre,
});
const membro = (permissoes: string[], sobre: Partial<ContextoDosPassos> = {}) => dono({ pode: (c) => permissoes.includes(c), administrador: false, ...sobre });
const api = (feitos: FatoDosPrimeirosPassos[] = [], sobre: Partial<PrimeirosPassosDaApi> = {}): PrimeirosPassosDaApi => ({ feitos, dispensado: false, alunoId: null, plano: null, ...sobre });
const ids = (l: readonly { id: string }[]) => l.map((p) => p.id);

describe('destinos', () => {
  const raiz = join(__dirname, '..', 'app');
  /** O arquivo da rota: segmento fixo ou `[algo]`, com `index.tsx` ou sem. */
  const rotaExiste = (caminho: string): boolean => {
    const andar = (pasta: string, resto: string[]): boolean => {
      if (!resto.length) return existsSync(join(pasta, 'index.tsx')) || existsSync(`${pasta}.tsx`);
      const [s, ...fim] = resto;
      if (s === '{id}') return ['[id]', '[item]'].some((d) => andar(join(pasta, d), fim));
      return andar(join(pasta, s), fim) || (existsSync(pasta) && s !== undefined && fim.length === 0 && existsSync(join(pasta, '[item].tsx')) && ehItemEmbutido(s));
    };
    return andar(raiz, caminho.split('/').filter(Boolean));
  };
  const rotasDe = (destino: string) => (destino.includes('{plano}')
    ? ['/treinador/treinos/{id}', '/treinador/dietas/{id}', '/treinador/mobilidades/{id}'] : [destino.replace('{aluno}', '{id}')]).map((r) => r.split('?')[0]);

  it.each([
    ...PASSOS.flatMap((p) => p.acoes.map((a) => [`${p.id}: ${a.rotulo}`, a.destino] as const)),
    ...PASSOS_DO_TESTE.map((p) => [`teste: ${p.titulo}`, p.acao.destino] as const),
  ])('%s abre uma rota que existe (%s)', (_, destino) => {
    for (const rota of rotasDe(destino)) expect({ rota, existe: rotaExiste(rota) }).toEqual({ rota, existe: true });
  });

  it('a conferência pega rota errada', () => {
    for (const errada of ['/treinador/alunos/{id}/planos', '/treinador/nao-existe', '/treinador/configuracoes/nao-existe']) expect(rotaExiste(errada)).toBe(false);
    expect(itemDoCaminho('/treinador/configuracoes/reengajamento')).toBe('reengajamento');
  });

  it('cada passo tem frase e, para o dono, aparece com todas as ações possíveis', () => {
    const r = montarPrimeirosPassos(dono(), api([], { alunoId: 'a1', plano: { tipo: 'treino', id: 'p1' } }));
    expect([...ids(r.comecar.faltam), ...ids(r.aproveite.faltam)]).toEqual(ids(PASSOS));
    for (const p of PASSOS) expect(p.frase).toMatch(/\.$/);
  });
});

describe('para começar', () => {
  it('consultoria nova: seis passos numerados, o primeiro aberto e o que depende de outro com o motivo', () => {
    const r = montarPrimeirosPassos(dono(), api());
    expect(r.comecar.faltam.map((p) => [p.numero, p.id])).toEqual([[1, 'marca'], [2, 'alunos'], [3, 'plano'], [4, 'acompanhamento'], [5, 'ver'], [6, 'acesso']]);
    expect(r.proximo).toBe('marca');
    expect(r.progresso).toBe('0 de 6');
    expect(r.comecar.faltam.map((p) => p.bloqueio)).toEqual([null, null, 'Cadastre um aluno primeiro.', null, 'Publique um plano primeiro.', 'Cadastre um aluno primeiro.']);
    expect(r.comecar.faltam[1].botoes.map((b) => b.rotulo)).toEqual(['Importar', 'Cadastrar o primeiro']);
  });

  it('no meio do caminho: os números seguem o que falta e o destino já traz o aluno e o plano', () => {
    const r = montarPrimeirosPassos(dono(), api(['MARCA', 'ALUNO', 'PLANO', 'ANAMNESE'], { alunoId: 'a1', plano: { tipo: 'dieta', id: 'd1' } }));
    expect(ids(r.comecar.feitos)).toEqual(['marca', 'alunos', 'plano']);
    expect(r.comecar.faltam.map((p) => [p.numero, p.id])).toEqual([[1, 'acompanhamento'], [2, 'ver'], [3, 'acesso']]);
    // A anamnese já existe: o acompanhamento abre direto na frequência.
    expect(r.comecar.faltam[0].botoes).toEqual([{ rotulo: 'Definir a frequência', destino: '/treinador/configuracoes/padroes-do-acompanhamento', marca: 'FREQUENCIA' }]);
    expect(r.comecar.faltam[1].botoes[0].destino).toBe('/treinador/dietas/d1?ver=aluno');
    expect(r.comecar.faltam[2].botoes[0].destino).toBe('/treinador/alunos/a1?aba=ficha&secao=acesso');
    expect([r.progresso, r.concluido]).toEqual(['3 de 6', false]);
  });

  it('completa: só "Para começar" conta; os opcionais que faltam não impedem o fim', () => {
    const r = montarPrimeirosPassos(dono(), api(['MARCA', 'ALUNO', 'PLANO', 'ANAMNESE', 'FREQUENCIA', 'VER_COMO_ALUNO', 'ACESSO', 'RECEBER', 'PLANO_COMERCIAL']));
    expect([r.progresso, r.concluido, r.proximo]).toEqual(['6 de 6', true, null]);
    expect(ids(r.aproveite.feitos)).toEqual(['receber']);
    expect(r.aproveite.faltam).toHaveLength(8);
    expect(r.aproveite.faltam.every((p) => p.numero === null)).toBe(true);
  });

  it('aluno cadastrado mas inativo: o motivo não manda cadastrar de novo', () => {
    const r = montarPrimeirosPassos(dono(), api(['ALUNO']));
    expect(r.comecar.faltam.find((p) => p.id === 'plano')?.bloqueio).toBe('Precisa de um aluno ativo.');
  });

  it('o "Já conferi" antigo do aparelho continua valendo na metodologia', () => {
    expect(ids(montarPrimeirosPassos(dono(), api(), ['metodologia']).aproveite.feitos)).toEqual(['modelos']);
  });
});

describe('quem vê', () => {
  it('membro sem financeiro nem administração: nada de marca, frequência, cobrança ou equipe', () => {
    const c = membro(['ALUNO_LER', 'ALUNO_ALTERAR', 'ALUNO_CONVITE', 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR', 'AGENDA_LER', 'AGENDA_ALTERAR']);
    const r = montarPrimeirosPassos(c, api(['ANAMNESE']));
    expect([...ids(r.comecar.feitos), ...ids(r.comecar.faltam)]).toEqual(['acompanhamento', 'alunos', 'plano', 'ver', 'acesso']);
    expect(ids(r.aproveite.faltam)).toEqual(['agenda']);
  });

  it('só a parte que a pessoa pode fazer decide o feito: sem o Financeiro, os lembretes ficam com o aviso de quem sumiu', () => {
    const r = montarPrimeirosPassos(dono({ pagamentosHabilitados: false }), api());
    expect(ids(r.aproveite.faltam)).not.toContain('receber');
    expect(r.aproveite.faltam.find((p) => p.id === 'lembretes')?.botoes.map((b) => b.rotulo)).toEqual(['Avisar quem sumiu']);
  });

  it('chave ou plano sem o recurso esconde o passo', () => {
    expect(ids(montarPrimeirosPassos(dono({ contratosHabilitados: false, funcionalidades: ['PDF'] }), api()).aproveite.faltam)).toEqual(['receber', 'lembretes', 'agenda', 'modelos', 'alimentos', 'comunidade', 'link']);
  });

  it('com a trava "só os próprios alunos" não oferece a importação, que a API nega', () => {
    const r = montarPrimeirosPassos(dono({ soAlunosProprios: true }), api());
    expect(r.comecar.faltam.find((p) => p.id === 'alunos')?.botoes.map((b) => b.rotulo)).toEqual(['Cadastrar o primeiro']);
  });

  it('perfil sem nenhum passo de "Para começar" não tem o bloco', () => {
    expect(temPrimeirosPassos(dono())).toBe(true);
    expect(temPrimeirosPassos(membro(['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR']))).toBe(false);
    expect(montarPrimeirosPassos(membro([]), api()).concluido).toBe(false);
  });
});

describe('guardado no aparelho', () => {
  it('a chave é por usuário', () => {
    expect(chavePrimeirosPassos('u1')).toBe('treinos:u1:primeirosPassos');
  });

  it('quem já tinha dispensado, ou fechado o "Concluídos", continua sem o bloco', () => {
    expect(lerEstado('{"conferidos":["metodologia"],"linkDepois":true,"dispensado":true,"fechado":false}')).toEqual({ conferidos: ['metodologia'], dispensado: true, reaberto: false });
    expect(lerEstado('{"conferidos":[],"dispensado":false,"fechado":true}').dispensado).toBe(true);
  });

  it('dado estragado vira o estado inicial, sem lançar', () => {
    for (const bruto of [null, '', 'x{', '[]', '3', 'null', '{"dispensado":"sim","conferidos":7}']) expect(lerEstado(bruto)).toEqual(ESTADO_INICIAL);
    expect(estadoDaLeitura('lendo')).toBeNull();
    expect(estadoDaLeitura('falhou')).toEqual(ESTADO_INICIAL);
  });

  it('dispensar e trazer de volta, com ida e volta pelo aparelho', () => {
    const fora = dispensar(ESTADO_INICIAL);
    expect(lerEstado(serializarEstado(fora))).toEqual({ conferidos: [], dispensado: true, reaberto: false });
    expect(lerEstado(serializarEstado(mostrarDeNovo(fora)))).toEqual({ conferidos: [], dispensado: false, reaberto: true });
  });
});

it('singular e plural dos feitos', () => {
  expect([resumoDosFeitos(1), resumoDosFeitos(4)]).toEqual(['1 feito', '4 feitos']);
});

describe('passos do teste grátis', () => {
  it('consultoria nova: só o cadastro leva a algum lugar; o resto diz o motivo', () => {
    const r = montarPassosDoTeste(dono(), api());
    expect(r.map((p) => [p.titulo, p.feito, p.destino, p.bloqueio])).toEqual([
      ['Cadastrar o primeiro aluno', false, '/treinador/alunos/novo', null],
      ['Montar um treino', false, null, 'Cadastre um aluno primeiro.'],
      ['Montar uma dieta', false, null, 'Cadastre um aluno primeiro.'],
      ['Chamar o aluno para o app', false, null, 'Cadastre um aluno primeiro.'],
    ]);
  });

  it('marca pelo que existe e leva à ficha do aluno', () => {
    const r = montarPassosDoTeste(dono(), api(['ALUNO', 'TREINO'], { alunoId: 'a1' }));
    expect(r.map((p) => p.feito)).toEqual([true, true, false, false]);
    expect(r[2].destino).toBe('/treinador/alunos/a1?aba=planos');
    expect(r[3]).toMatchObject({ destino: '/treinador/alunos/a1?aba=ficha&secao=acesso', marca: 'ACESSO' });
  });

  it('passo sem permissão não aparece', () => {
    const r = montarPassosDoTeste(membro(['ALUNO_LER', 'ALUNO_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR']), api());
    expect(r.map((p) => p.titulo)).toEqual(['Cadastrar o primeiro aluno', 'Montar um treino']);
  });
});
