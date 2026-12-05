import type { ConteudoQuestionario, PerguntaAtualizacao } from '../api/tipos';
import {
  acoesRapidas, ACOES_RAPIDAS, adicionarRapido, corpoDoNovoQuestionario, modelosProntos, MODELOS_PRONTOS, ROTULO_MAIS_TIPOS,
} from './editorQuestionario';
import { LIMITES_QUESTIONARIO } from './questionario';

const pergunta = (id: string): PerguntaAtualizacao => ({ id, tipo: 'TEXTO', rotulo: id, obrigatoria: false });
const conteudo = (n = 0): ConteudoQuestionario => ({
  formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Seção', perguntas: Array.from({ length: n }, (_, i) => pergunta(`p${i}`)) }],
});

describe('modelos prontos', () => {
  it('cada finalidade tem os seus, com nome e descrição', () => {
    expect(modelosProntos('ANAMNESE').map((m) => m.codigo)).toEqual(['ANAMNESE_COMPLETA', 'ANAMNESE_ESSENCIAL']);
    expect(modelosProntos('INSCRICAO').map((m) => m.codigo)).toEqual(['INSCRICAO_CAPTACAO', 'INSCRICAO_FICHA_RAPIDA']);
    expect(modelosProntos('ATUALIZACAO').map((m) => m.codigo)).toEqual(['PADRAO']);
    expect(MODELOS_PRONTOS.every((m) => m.nome && m.descricao)).toBe(true);
    expect(new Set(MODELOS_PRONTOS.map((m) => m.codigo)).size).toBe(MODELOS_PRONTOS.length);
  });
  it('corpo: em branco é VAZIO sem código; com modelo é FABRICA com o código; textos sem espaços nas pontas', () => {
    expect(corpoDoNovoQuestionario({ nome: ' Anamnese ', descricao: '  ', finalidade: 'ANAMNESE' }, null))
      .toEqual({ nome: 'Anamnese', descricao: null, finalidade: 'ANAMNESE', origem: 'VAZIO' });
    expect(corpoDoNovoQuestionario({ nome: 'Ficha', descricao: ' curta ', finalidade: 'INSCRICAO' }, 'INSCRICAO_FICHA_RAPIDA'))
      .toEqual({ nome: 'Ficha', descricao: 'curta', finalidade: 'INSCRICAO', origem: 'FABRICA', modeloFabrica: 'INSCRICAO_FICHA_RAPIDA' });
  });
});

describe('adição rápida', () => {
  it('a faixa tem os cinco botões e o "Mais tipos…" é à parte', () => {
    expect(ACOES_RAPIDAS.map((a) => a.rotulo)).toEqual(['+ Texto', '+ Escolha única', '+ Múltipla', '+ Sim/Não', '+ Fotos']);
    expect(ROTULO_MAIS_TIPOS).toBe('Mais tipos…');
  });
  it('na inscrição não há "+ Fotos"; na anamnese há', () => {
    expect(acoesRapidas('INSCRICAO', conteudo(), 0).map((a) => a.tipo)).toEqual(['TEXTO', 'ESCOLHA_UNICA', 'MULTIPLA_ESCOLHA', 'SIM_NAO']);
    expect(acoesRapidas('ANAMNESE', conteudo(), 0).map((a) => a.tipo)).toContain('FOTOS');
  });
  it('seção cheia desabilita os botões com o motivo', () => {
    const cheia = acoesRapidas('ANAMNESE', conteudo(LIMITES_QUESTIONARIO.perguntasPorSecao), 0);
    expect(cheia.every((a) => !a.pode && a.motivo)).toBe(true);
    expect(acoesRapidas('ANAMNESE', conteudo(1), 0).every((a) => a.pode)).toBe(true);
  });
  it('adiciona no fim da seção e diz onde ficou; seção inexistente ou cheia, nada', () => {
    const r = adicionarRapido(conteudo(2), 0, 'SIM_NAO');
    expect(r?.indice).toBe(2);
    expect(r?.conteudo.secoes[0].perguntas).toHaveLength(3);
    expect(r?.conteudo.secoes[0].perguntas[2].tipo).toBe('SIM_NAO');
    expect(adicionarRapido(conteudo(2), 5, 'TEXTO')).toBeNull();
    expect(adicionarRapido(conteudo(LIMITES_QUESTIONARIO.perguntasPorSecao), 0, 'TEXTO')).toBeNull();
  });
});
