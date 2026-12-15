import type { ConteudoQuestionario } from '../api/tipos';
import {
  apareceNaInscricao, ID_DA_PERGUNTA_DO_PLANO, modeloDaPagina, mostraOPreco, perguntaOPlano, planosDaPagina, resumoDoPlanoNoLink, seloDoPlanoNaInscricao,
} from './planosDaInscricao';

const modelo: ConteudoQuestionario = {
  instrucoes: [],
  secoes: [
    { titulo: 'Plano combinado', perguntas: [{ id: ID_DA_PERGUNTA_DO_PLANO, tipo: 'TEXTO', rotulo: 'Qual plano combinou?', obrigatoria: false }] },
    { titulo: 'Rotina', perguntas: [{ id: 'treina', tipo: 'TEXTO', rotulo: 'Já treina?', obrigatoria: false }] },
  ],
};
const planos = [{ id: 'p1', nome: 'Mensal', periodicidade: 'MENSAL' as const, valorCentavos: 19990 }];

describe('perguntar o plano', () => {
  it('ausente vale como ligada (link antigo); só `false` desliga', () => {
    expect(perguntaOPlano({})).toBe(true);
    expect(perguntaOPlano({ perguntarPlano: true })).toBe(true);
    expect(perguntaOPlano({ perguntarPlano: false })).toBe(false);
  });
  it('desligada, nenhum plano aparece mesmo que a lista venha preenchida', () => {
    expect(planosDaPagina({ planos })).toEqual(planos);
    expect(planosDaPagina({ perguntarPlano: false, planos })).toEqual([]);
  });
  it('desligada, a pergunta da Ficha rápida sai do modelo (a seção que fica vazia some)', () => {
    expect(modeloDaPagina(modelo, true)).toBe(modelo);
    const sem = modeloDaPagina(modelo, false);
    expect(sem?.secoes.map((s) => s.titulo)).toEqual(['Rotina']);
    expect(modeloDaPagina({ instrucoes: [], secoes: [modelo.secoes[0]] }, false)).toBeNull();
    expect(modeloDaPagina(null, true)).toBeNull();
  });
  it('o preço só vale com a pergunta ligada', () => {
    expect(mostraOPreco({ perguntarPlano: false, mostrarPrecoDosPlanos: true })).toBe(false);
    expect(mostraOPreco({ mostrarPrecoDosPlanos: true })).toBe(true);
    expect(mostraOPreco({ mostrarPrecoDosPlanos: false })).toBe(false);
  });
  it('resumo do link', () => {
    expect(resumoDoPlanoNoLink({ perguntarPlano: false, mostrarPrecoDosPlanos: true })).toBe('Não pergunta o plano');
    expect(resumoDoPlanoNoLink({ mostrarPrecoDosPlanos: true })).toBe('Pergunta o plano, com o preço');
    expect(resumoDoPlanoNoLink({})).toBe('Pergunta o plano, sem o preço');
  });
});

describe('plano interno', () => {
  it('ausente aparece ("Na inscrição", verde); `false` leva o selo neutro "Interno"', () => {
    expect(apareceNaInscricao({})).toBe(true);
    expect(apareceNaInscricao({ mostrarNaInscricao: false })).toBe(false);
    expect(seloDoPlanoNaInscricao({ mostrarNaInscricao: true })).toEqual({ texto: 'Na inscrição', tipo: 'sucesso' });
    expect(seloDoPlanoNaInscricao({})).toEqual({ texto: 'Na inscrição', tipo: 'sucesso' });
    expect(seloDoPlanoNaInscricao({ mostrarNaInscricao: false })).toEqual({ texto: 'Interno', tipo: 'neutro' });
  });
});
