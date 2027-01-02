import type { AvaliacaoDoAluno, PaginaDaConsultoria, PaginaDaEquipe } from '../api/paginaDaConsultoria';
import {
  abaDoEndereco, abasDaEntrada, alunosDaPagina, avaliacaoMudou, barrasDasNotas, contagemDeConsultorias, corpoDaPagina, depoisDe, erroDoAno,
  faltaParaPublicarPagina, intervaloEmTexto, linkDaConsultoria, moverNaLista, notaEmTexto, opcoesDeExibicao, paginaMudou, parDeFotos,
  rascunhoDaAvaliacao, rascunhoDaPagina, recursoDesligado, secoesVisiveis, tempoDeAluno,
} from './paginaDaConsultoria';

const EQUIPE: PaginaDaEquipe = {
  publicada: false, codigo: null, apresentacao: null, especialidades: null, atendeOnline: false, atendePresencial: false, cidade: null, uf: null,
  atendeDesde: null, mostrarAlunos: false, mostrarPreco: false, secoes: ['RESULTADOS', 'AVALIACOES', 'EQUIPE'], temCapa: false,
  capaAtualizadaEm: null, versao: null,
};
const ALUNO: AvaliacaoDoAluno = {
  paginaPublicada: true, nomeCurto: 'Ana F.', iniciais: 'A. F.', avaliacao: null, podeAvaliar: true, podeAutorizarFotos: true, fotosNaPagina: false,
  rostoNaPagina: false, resultados: [],
};

describe('página da consultoria', () => {
  test('endereço, link e contagem', () => {
    expect(abaDoEndereco('consultorias')).toBe('consultorias');
    expect(abaDoEndereco('loja')).toBe('loja');
    expect(abaDoEndereco('outra')).toBe('profissionais');
    expect(abaDoEndereco(undefined)).toBe('profissionais');
    expect(linkDaConsultoria('abc', 'http://localhost:8088/')).toBe('http://localhost:8088/consultorias/abc');
    expect(contagemDeConsultorias(1, 1)).toBe('1 consultoria');
    expect(contagemDeConsultorias(24, 30)).toBe('24 de 30 consultorias');
  });

  test('entrada: aba sem ninguém não aparece, e quem a pediu cai na primeira que tem algo', () => {
    expect(abasDaEntrada('loja', { profissionais: 3, consultorias: 1, loja: 2 })).toEqual({ abas: ['profissionais', 'consultorias', 'loja'], ativa: 'loja' });
    expect(abasDaEntrada('profissionais', { profissionais: 0, consultorias: 1, loja: 2 })).toEqual({ abas: ['consultorias', 'loja'], ativa: 'consultorias' });
    expect(abasDaEntrada('loja', { profissionais: 3, consultorias: 0, loja: 0 })).toEqual({ abas: ['profissionais'], ativa: 'profissionais' });
    // A leitura falhou: não é lista vazia.
    expect(abasDaEntrada('loja', { profissionais: 3, consultorias: 0, loja: null })).toEqual({ abas: ['profissionais', 'loja'], ativa: 'loja' });
    expect(abasDaEntrada('consultorias', { profissionais: 0, consultorias: 0, loja: 0 })).toEqual({ abas: [], ativa: 'consultorias' });
  });

  test('chave desligada não é falha: só os dois códigos do servidor contam', () => {
    expect(recursoDesligado('MARKETPLACE_INDISPONIVEL')).toBe(true);
    expect(recursoDesligado('VITRINE_INDISPONIVEL')).toBe(true);
    expect(recursoDesligado('ERRO_INTERNO')).toBe(false);
    expect(recursoDesligado(null)).toBe(false);
  });

  test('alunos: "120+" de 10 em diante, exato abaixo, nada quando não mostra ou não há', () => {
    expect(alunosDaPagina(120)).toBe('120+ alunos');
    expect(alunosDaPagina(10)).toBe('10+ alunos');
    expect(alunosDaPagina(1)).toBe('1 aluno');
    expect(alunosDaPagina(0)).toBeNull();
    expect(alunosDaPagina(null)).toBeNull();
  });

  test('nota e barras de 5 a 1', () => {
    expect(notaEmTexto({ media: 4.9, total: 83 })).toBe('Nota 4,9 de 5, 83 avaliações');
    expect(notaEmTexto({ media: 5, total: 1 })).toBe('Nota 5,0 de 5, 1 avaliação');
    expect(barrasDasNotas({ media: 4.5, total: 2, porNota: [1, 1, 0, 0, 0] })[0]).toEqual({ nota: 5, quantas: 1, texto: '5 estrelas: 1 de 2' });
  });

  test('tempo e intervalo não arredondam para cima', () => {
    expect(tempoDeAluno(null)).toBeNull();
    expect(tempoDeAluno(0)).toBe('Aluno há menos de 1 mês');
    expect(tempoDeAluno(14)).toBe('Aluno há 1 ano e 2 meses');
    expect(intervaloEmTexto(1)).toBe('1 dia');
    expect(intervaloEmTexto(89)).toBe('89 dias');
    expect(intervaloEmTexto(90)).toBe('3 meses');
    expect(intervaloEmTexto(115)).toBe('3 meses');
    expect(intervaloEmTexto(180)).toBe('6 meses');
    expect(depoisDe(365)).toBe('Depois de 1 ano');
  });

  test('seções na ordem da consultoria, sem as vazias', () => {
    const p = {
      secoes: ['EQUIPE', 'AVALIACOES', 'RESULTADOS'], resultados: [{ id: 'r', intervaloDias: 90 }], notas: null, equipe: [{ codigo: 'e' }],
    } as unknown as PaginaDaConsultoria;
    expect(secoesVisiveis(p)).toEqual(['EQUIPE', 'RESULTADOS']);
    expect(moverNaLista(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moverNaLista(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  test('avaliação nova nasce sem publicar e anônima; menor só anônimo, mesmo com nome guardado', () => {
    expect(rascunhoDaAvaliacao(ALUNO)).toEqual({ nota: null, texto: '', publicar: false, exibicao: 'ANONIMO' });
    const comNome = { ...ALUNO, avaliacao: { nota: 5, texto: 'Bom', publicar: true, exibicao: 'NOME' as const } };
    expect(rascunhoDaAvaliacao(comNome).exibicao).toBe('NOME');
    expect(avaliacaoMudou(rascunhoDaAvaliacao(comNome), comNome)).toBe(false);
    const menor = { ...comNome, podeAutorizarFotos: false };
    expect(rascunhoDaAvaliacao(menor).exibicao).toBe('ANONIMO');
    expect(opcoesDeExibicao(menor).map((o) => o.valor)).toEqual(['ANONIMO']);
    expect(avaliacaoMudou(rascunhoDaAvaliacao(menor), menor)).toBe(true);
    expect(opcoesDeExibicao(ALUNO).map((o) => o.rotulo)).toEqual(['Ana F.', 'A. F.', 'Anônimo']);
  });

  test('edição: corpo, mudança, ano e o que falta para publicar', () => {
    const r = { ...rascunhoDaPagina(EQUIPE), atendeDesde: '2019' };
    expect(paginaMudou(rascunhoDaPagina(EQUIPE), EQUIPE)).toBe(false);
    expect(paginaMudou(r, EQUIPE)).toBe(true);
    expect(corpoDaPagina(r, null)).toMatchObject({ atendeDesde: 2019, versao: undefined });
    expect(erroDoAno('', 2026)).toBeNull();
    expect(erroDoAno('2027', 2026)).toBe('Informe um ano de 1950 a 2026.');
    expect(erroDoAno('19', 2026)).not.toBeNull();
    expect(faltaParaPublicarPagina(EQUIPE)).toBe('Salve a página antes de publicar.');
    expect(faltaParaPublicarPagina({ ...EQUIPE, versao: 1 })).toMatch(/^Marque atendimento/);
    expect(faltaParaPublicarPagina({ ...EQUIPE, versao: 1, atendePresencial: true })).toMatch(/^Informe a cidade/);
    expect(faltaParaPublicarPagina({ ...EQUIPE, versao: 1, atendeOnline: true })).toBeNull();
  });

  test('par de fotos: primeira e última por padrão, o antes sempre mais antigo', () => {
    const foto = (fotoId: string, data: string) => ({ fotoId, data, origem: 'ATUALIZACAO' as const, origemId: 'a', perguntaId: 'p', posicao: 'Frente', ordem: 0, pesoKg: null });
    const fotos = [foto('a', '2026-01-01'), foto('b', '2026-02-01'), foto('c', '2026-03-01')];
    const ids = (p: ReturnType<typeof parDeFotos>) => p && [p.antes.fotoId, p.depois.fotoId, p.paraAntes.length, p.paraDepois.length];
    expect(ids(parDeFotos(fotos))).toEqual(['a', 'c', 2, 2]);
    expect(ids(parDeFotos(fotos, 'b', 'c'))).toEqual(['b', 'c', 2, 1]);
    expect(ids(parDeFotos(fotos, 'c', 'a'))).toEqual(['a', 'c', 2, 2]);
    expect(parDeFotos([fotos[0], foto('d', '2026-01-01')])).toBeNull();
    expect(parDeFotos([])).toBeNull();
  });
});
