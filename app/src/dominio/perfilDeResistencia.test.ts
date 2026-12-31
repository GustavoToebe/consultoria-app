import { alternativasDepoisDaTroca } from './alternativasDoExercicio';
import { agrupar } from './agrupamento';
import { comModalidade, comUidsNovos, mudarQuantidade, normalizarTreino, seriesParaReceita } from './editorTreino';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';
import { exercicioDoDia } from './exercicioDoDia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { herdarDoDeCima, motivosAvancados } from './modoSimples';
import { obsDoExercicio, seriesDoPdf } from '../pdf/pdfTreino';
import {
  comPerfil, comPontoMovido, comPontoNovo, comUmPasso, divisaoPronta, divisaoVazia, errosDoPerfil, faltaNaDivisao, limparPerfil, linhaDoPerfilDoExercicio, linhaDoPerfilNaSerie, pedeDivisao, pedidoParaOAluno, perfilDaSerie, PERFIS_PRONTOS, regiaoDaPosicao, resumoDoPerfilDoExercicio,
  semPerfilDoExercicio, semPonto, somaDaDivisao, temDesenho, textoDoPerfil,
} from './perfilDeResistencia';
import { trocarEmTodasAsSessoes } from './trocarEmTodasAsSessoes';
import type { ExercicioPlano, PerfilPrescrito } from '../api/tipos';
import { problemasDaSerie } from './validacaoDeSerie';

jest.mock('./uid', () => {
  let n = 0;
  return { novoUid: () => `novo-${++n}` };
});

const divisao = (a: number | null, m: number | null, e: number | null): PerfilPrescrito => ({
  divisao: [{ nome: 'Em cima', percentual: a }, { nome: 'No meio', percentual: m }, { nome: 'Embaixo', percentual: e }],
});
const P = divisao(70, 0, 30);
const Q = divisao(0, 100, 0);

const semOPerfilDaSegunda = (e: ExercicioPlano): ExercicioPlano => ({ ...e, series: e.series.map((s, i) => (i === 1 ? comPerfil(s, null) : s)) });
const comDois = (): ExercicioPlano => exercicio('e1', {
  exercicioId: 'x1', perfilDeResistencia: P, series: [serie('s1'), serie('s2', { perfilDeResistencia: Q })],
});

describe('perfil de resistência prescrito', () => {
  it('nasce sem número nenhum', () => {
    expect(divisaoVazia()).toEqual(divisao(null, null, null).divisao);
    expect(textoDoPerfil({ divisao: divisaoVazia() })).toBeNull();
  });

  it('cada atalho põe 100% num ponto; a posição do ponto diz a parte do movimento', () => {
    expect(PERFIS_PRONTOS.map((p) => [p.nome, textoDoPerfil({ divisao: divisaoPronta(p.regiao) })])).toEqual([
      ['Descendente', '100%\u00a0em cima'], ['U invertido', '100%\u00a0no meio'], ['Ascendente', '100%\u00a0embaixo'],
    ]);
    expect(PERFIS_PRONTOS.every((p) => !Object.keys(errosDoPerfil({ divisao: divisaoPronta(p.regiao) })).length)).toBe(true);
    expect([0, 1, 2].map((i) => regiaoDaPosicao(i, 3))).toEqual(['COMECO', 'MEIO', 'FINAL']);
    expect(regiaoDaPosicao(0, 2)).toBeNull();
    // Renomeados: o atalho vale pela posição e mantém os nomes.
    const meus = [{ nome: 'Alto' }, { nome: 'Centro' }, { nome: 'Base' }];
    expect(divisaoPronta('FINAL', meus)).toEqual([{ nome: 'Alto', percentual: 0 }, { nome: 'Centro', percentual: 0 }, { nome: 'Base', percentual: 100 }]);
    expect(textoDoPerfil({ divisao: divisaoPronta('COMECO', meus) })).toBe('100%\u00a0alto');
  });

  it('resume a divisão sem o ponto em 0%', () => {
    expect(textoDoPerfil(P)).toBe('70%\u00a0em cima · 30%\u00a0embaixo');
    expect(textoDoPerfil({ ...P, recado: 'x' })).toBe('70%\u00a0em cima · 30%\u00a0embaixo');
    expect(textoDoPerfil({ recado: 'x' })).toBeNull();
  });

  it('desenho para a máquina de três pontos, quaisquer que sejam os nomes', () => {
    const d = divisaoPronta('MEIO');
    expect([temDesenho(d), temDesenho([...d].reverse()), temDesenho(d.slice(1)), temDesenho([{ nome: 'A' }, ...d.slice(1)])]).toEqual([true, true, false, true]);
  });

  it('o que o aluno lê: tudo, ou só o recado quando a divisão já está nos pesos', () => {
    const p = { ...P, recado: ' devagar ' };
    expect(pedidoParaOAluno(p)).toEqual(['Perfil de resistência: 70%\u00a0em cima · 30%\u00a0embaixo', 'Recado do ajuste: devagar']);
    expect(pedidoParaOAluno(p, true)).toEqual(['Recado do ajuste: devagar']);
    expect([pedidoParaOAluno(P, true), pedidoParaOAluno(null)]).toEqual([[], []]);
  });

  it('valida como o servidor', () => {
    expect(errosDoPerfil(P)).toEqual({});
    expect(errosDoPerfil(divisao(70, null, 30))).toEqual({});
    expect(Object.keys(errosDoPerfil(divisao(70, 0, 20)))).toEqual(['divisao']);
    expect(Object.keys(errosDoPerfil(divisao(null, null, null)))).toEqual(['divisao']);
    expect(errosDoPerfil(divisao(110, -10, 0))).toHaveProperty(['divisao[0].percentual']);
    expect(errosDoPerfil({ divisao: [{ nome: 'Meio', percentual: 50 }, { nome: 'meio', percentual: 50 }] }))
      .toEqual({ 'divisao[1].nome': 'Nome de ponto repetido.' });
    expect(Object.keys(errosDoPerfil({ recado: 'r'.repeat(121) }))).toEqual(['recado']);
    expect(errosDoPerfil({ divisao: [{ nome: 'n'.repeat(21), percentual: 100 }] })).toHaveProperty(['divisao[0].nome']);
    expect(errosDoPerfil({ divisao: [{ nome: 'Em\tcima', percentual: 100 }] })).toHaveProperty(['divisao[0].nome']);
    expect(Object.keys(errosDoPerfil({ divisao: Array.from({ length: 7 }, (_, i) => ({ nome: `p${i}`, percentual: 0 })) }))).toEqual(['divisao']);
    expect(problemasDaSerie(serie('s', { perfilDeResistencia: divisao(1, 0, 0) }), false)).toHaveProperty(['perfilDeResistencia.divisao']);
  });

  it('o da série vence, o objeto inteiro', () => {
    const e = comDois();
    expect(perfilDaSerie(e, e.series[0])).toBe(P);
    expect(perfilDaSerie(e, e.series[1])).toEqual(Q);
    expect(resumoDoPerfilDoExercicio(e)).toBe('Perfil de resistência diferente por série');
    expect(resumoDoPerfilDoExercicio(comPerfil(semOPerfilDaSegunda(e), P))).toBe('70%\u00a0em cima · 30%\u00a0embaixo');
    expect(resumoDoPerfilDoExercicio(comPerfil(semOPerfilDaSegunda(e), null))).toBeNull();
    expect(resumoDoPerfilDoExercicio(comPerfil(e, null))).toBe('100%\u00a0no meio (1 de 2 séries)');
  });

  it('só com recado, a linha mostra o recado; sem nada, não aparece', () => {
    const e = exercicio('e', { series: [serie('s1'), serie('s2')] });
    expect(linhaDoPerfilDoExercicio(e)).toBeNull();
    expect(linhaDoPerfilDoExercicio(comPerfil(e, { recado: 'suporte de cima' }))).toBe('Recado: suporte de cima');
    expect(linhaDoPerfilDoExercicio(comPerfil(e, { ...P, recado: 'x' }))).toBe('70%\u00a0em cima · 30%\u00a0embaixo');
    const { series } = comDois();
    expect(series.map((s) => linhaDoPerfilNaSerie(P, series, s))).toEqual(['70%\u00a0em cima · 30%\u00a0embaixo', '100%\u00a0no meio']);
    expect(linhaDoPerfilNaSerie(P, e.series, e.series[0])).toBeNull();
  });

  it('acrescenta no fim, sem nome nem número, até 6', () => {
    const quatro = comPontoNovo(P.divisao!);
    expect(quatro).toEqual([...P.divisao!, { nome: '', percentual: null }]);
    expect(errosDoPerfil({ divisao: quatro })).toEqual({ 'divisao[3].nome': 'Dê um nome ao ponto.' });
    const seis = comPontoNovo(comPontoNovo(quatro));
    expect(seis).toHaveLength(6);
    expect(comPontoNovo(seis)).toEqual(seis);
  });

  it('remover não redistribui: a soma diz quanto falta; nunca fica com menos de 2', () => {
    const dois = semPonto(P.divisao!, 0);
    expect(dois).toEqual([{ nome: 'No meio', percentual: 0 }, { nome: 'Embaixo', percentual: 30 }]);
    expect(faltaNaDivisao(somaDaDivisao(dois))).toBe('Faltam 70%');
    expect(semPonto(dois, 0)).toEqual(dois);
    // O pedido de antes (plano publicado, versão anterior) não muda junto.
    expect(P).toEqual(divisao(70, 0, 30));
  });

  it('mudar a ordem leva o nome e o número; fora da ponta não anda', () => {
    expect(comPontoMovido(P.divisao!, 0, 1).map((p) => [p.nome, p.percentual])).toEqual([['No meio', 0], ['Em cima', 70], ['Embaixo', 30]]);
    expect(comPontoMovido(P.divisao!, 0, -1)).toEqual(P.divisao);
    expect(comPontoMovido(P.divisao!, 2, 1)).toEqual(P.divisao);
  });

  it.each([2, 3, 4, 6])('com %i pontos: vale igual, e só com três há desenho e parte do movimento', (n) => {
    const d = Array.from({ length: n }, (_, i) => ({ nome: `Ponto de vinte letr${i}`, percentual: i ? 10 : 110 - n * 10 }));
    expect(errosDoPerfil({ divisao: d })).toEqual({});
    expect(textoDoPerfil({ divisao: d })!.split(' · ')).toHaveLength(n);
    expect([temDesenho(d), d.some((_, i) => regiaoDaPosicao(i, n))]).toEqual([n === 3, n === 3]);
  });

  it('a série pede a divisão pelo pedido dela ou pelo do exercício; só recado não é divisão', () => {
    const e = comDois();
    expect(e.series.map((s) => pedeDivisao(e, s))).toEqual([true, true]);
    expect(pedeDivisao(e, comPerfil(e.series[1], { recado: 'devagar' }))).toBe(false);
    expect(pedeDivisao({}, e.series[0])).toBe(false);
  });

  it('quanto falta (ou passou) para os 100%', () => {
    expect([100, 70, 99, 0, 110].map(faltaNaDivisao)).toEqual([null, 'Faltam 30%', 'Falta 1%', 'Faltam 100%', 'Passou 10%']);
  });

  it('o passo é de 5, sem sair de 0 a 100', () => {
    expect([comUmPasso(null, 1), comUmPasso(33, 1), comUmPasso(98, 1), comUmPasso(null, -1), comUmPasso(5, -1)]).toEqual([5, 38, 100, 0, 0]);
  });

  it('desligado tira a chave; escolhido e vazio fica para a publicação cobrar', () => {
    expect(comPerfil(comDois(), null)).not.toHaveProperty('perfilDeResistencia');
    expect(limparPerfil({ divisao: [], recado: '' })).toBeNull();
    expect(limparPerfil({ divisao: divisaoVazia() })).toEqual({ divisao: divisaoVazia() });
    const sem = exercicio('e2');
    expect(semPerfilDoExercicio(sem)).toBe(sem);
  });

  it('abrir, copiar e mudar a quantidade mantêm o campo; plano sem ele não ganha a chave', () => {
    const c = normalizarTreino({ sessoes: [sessao('a', [comDois()])] });
    const [e] = c.sessoes[0].exercicios;
    expect(e.perfilDeResistencia).toEqual(P);
    expect(e.series[1].perfilDeResistencia).toEqual(Q);
    const [copia] = comUidsNovos(c).sessoes[0].exercicios;
    expect(copia.perfilDeResistencia).toEqual(P);
    expect(copia.series[1].perfilDeResistencia).toEqual(Q);
    const mais = mudarQuantidade(e.series, { inicio: 1, series: [e.series[1]] }, 2, CONFIGURACAO_PADRAO);
    expect(mais[2].perfilDeResistencia).toEqual(Q);
    expect(seriesParaReceita(e.series).series[1].perfilDeResistencia).toEqual(Q);
    const antigo = normalizarTreino({ sessoes: [sessao('a', [exercicio('e', { series: [serie('s')] })])] });
    expect(JSON.stringify(antigo)).not.toContain('perfilDeResistencia');
  });

  it('séries com pedidos diferentes não viram um grupo só', () => {
    expect(agrupar([serie('s1'), serie('s2')])).toHaveLength(1);
    expect(agrupar([serie('s1'), serie('s2', { perfilDeResistencia: P })])).toHaveLength(2);
  });

  it('outro exercício nunca leva o pedido: alternativa do dia, troca, cardio e herança no Simples', () => {
    const e = { ...comDois(), alternativas: [{ exercicioId: 'x2', nome: 'Outra', videoUrl: null }] };
    const doDia = exercicioDoDia(e, { data: '2026-01-01', registros: [], escolhida: 'x2' } as never);
    expect(JSON.stringify(doDia)).not.toContain('perfilDeResistencia');
    expect(exercicioDoDia(e, { data: '2026-01-01', registros: [] } as never)).toBe(e);
    expect(JSON.stringify(alternativasDepoisDaTroca(e, e.modalidade))).not.toContain('perfilDeResistencia');
    const todas = trocarEmTodasAsSessoes({ objetivo: null, orientacoes: null, sessoes: [sessao('a', [e])] }, 'x1', { exercicioId: 'x2', nome: 'Outra' } as never);
    expect(JSON.stringify(todas.conteudo)).not.toContain('perfilDeResistencia');
    expect(JSON.stringify(comModalidade(e, 'CARDIO'))).not.toContain('perfilDeResistencia');
    expect(motivosAvancados(e, CONFIGURACAO_PADRAO)).toContain('Perfil de resistência por série');
    const deCima = exercicio('d', { series: [serie('s1'), serie('s2')], perfilDeResistencia: P });
    expect(JSON.stringify(herdarDoDeCima(deCima, exercicio('n', { series: [] }), CONFIGURACAO_PADRAO))).not.toContain('perfilDeResistencia');
  });

  it('PDF: o pedido do exercício nas observações, o da série nela, sem o ponto em 0% e com o recado', () => {
    const e = exercicio('e', { observacao: null, progressao: true, perfilDeResistencia: { ...P, recado: 'o suporte de cima' }, series: [serie('s1'), serie('s2', { perfilDeResistencia: Q })] });
    expect(obsDoExercicio(e)).toEqual(['Perfil de resistência: 70%\u00a0em cima · 30%\u00a0embaixo', 'Recado: o suporte de cima']);
    const [doExercicio, daSerie] = seriesDoPdf(e, CONFIGURACAO_PADRAO);
    expect(doExercicio.detalhes).toEqual([]);
    expect(daSerie.detalhes).toContain('Perfil desta série: 100%\u00a0no meio');
    expect(obsDoExercicio({ ...e, perfilDeResistencia: null, series: e.series.map((s) => comPerfil(s, Q)) })).toEqual([]);
  });
});
