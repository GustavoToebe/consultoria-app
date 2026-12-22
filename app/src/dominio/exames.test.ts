import type { Exame, LeituraProposta, SerieDoMarcador } from '../api/exames';
import {
  analisarRascunho, avisoDaFaixa, contagemDeMarcadores, linhaVazia, nomeDoArquivoBaixado, podeAlterarOExame, podeConferirOExame, pontosDoGrafico,
  rascunhoAlterado, rascunhoDaProposta, rascunhoDoExame, rascunhoVazio, serieTemGrafico, seriesNaOrdem, seloDoExame, textoDaFaixa, textoDoResultado,
  tituloDoExame, unidadeDaSerie, AVISOS_DA_LEITURA_POR_IA, COMO_FUNCIONA_DOS_EXAMES, erroDoPdfDoExame, MENSAGEM_DO_ARQUIVO_NAO_PDF,
  MENSAGEM_DO_PDF_GRANDE, TEXTO_FORA_DA_FAIXA,
} from './exames';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const HOJE = '2026-12-21';

const exame = (extra: Partial<Exame> = {}): Exame => ({
  id: 'e1', dataColeta: '2026-11-10', laboratorio: 'Laboratório Fictício', origem: 'ALUNO', situacao: 'ENVIADO_PELO_ALUNO', conferidoEm: null,
  temArquivo: false, arquivoTipo: null, criadoEm: '2026-11-11T10:00:00Z',
  marcadores: [
    { id: 'm1', nome: 'Glicose', valor: '92', valorNumerico: 92, unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: false },
    { id: 'm2', nome: 'Colesterol total', valor: '215', valorNumerico: 215, unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: true },
  ],
  ...extra,
});

describe('texto do resultado', () => {
  it('mostra o valor do laudo e a unidade, sem conta', () => {
    const [glicose, colesterol] = exame().marcadores;
    expect(textoDoResultado(glicose)).toBe('92 mg/dL');
    expect(textoDoResultado({ valor: 'Ausente', unidade: null })).toBe('Ausente');
    expect(textoDaFaixa(glicose)).toBe('Faixa do laudo: 70 a 99');
    expect(textoDaFaixa(colesterol)).toBeNull();
  });

  it('"fora da faixa" só quando o laudo marcou e nunca escreve alto, baixo ou normal', () => {
    const [glicose, colesterol] = exame().marcadores;
    expect(avisoDaFaixa(glicose)).toBeNull();
    expect(avisoDaFaixa(colesterol)).toBe(TEXTO_FORA_DA_FAIXA);
    const tudo = JSON.stringify([TEXTO_FORA_DA_FAIXA, COMO_FUNCIONA_DOS_EXAMES, AVISOS_DA_LEITURA_POR_IA, seloDoExame(exame()), seloDoExame(exame({ situacao: 'CONFERIDO' }))]);
    expect(tudo).not.toMatch(/\b(alto|baixo|normal|elevado|reduzido)\b/i);
  });
});

describe('situação e permissão sobre o exame', () => {
  it('selos: pendência de conferir é âmbar e o conferido é verde', () => {
    expect(seloDoExame(exame())).toEqual({ texto: 'Enviado pelo aluno', tipo: 'atencao' });
    expect(seloDoExame(exame({ situacao: 'CONFERIDO' }))).toEqual({ texto: 'Conferido', tipo: 'sucesso' });
  });

  it('o aluno só altera antes da conferência; a equipe sempre, e só ela confere', () => {
    const enviado = exame();
    const conferido = exame({ situacao: 'CONFERIDO' });
    expect(podeAlterarOExame(enviado, false)).toBe(true);
    expect(podeAlterarOExame(conferido, false)).toBe(false);
    expect(podeAlterarOExame(conferido, true)).toBe(true);
    expect(podeConferirOExame(enviado, true)).toBe(true);
    expect(podeConferirOExame(conferido, true)).toBe(false);
    expect(podeConferirOExame(enviado, false)).toBe(false);
  });

  it('título, contagem e nome do arquivo', () => {
    expect(tituloDoExame(exame())).toBe('10/11/2026 · Laboratório Fictício');
    expect(tituloDoExame(exame({ laboratorio: null }))).toBe('10/11/2026');
    expect(contagemDeMarcadores(exame())).toBe('2 marcadores');
    expect(contagemDeMarcadores(exame({ marcadores: [] }))).toBe('Sem valores cadastrados');
    expect(nomeDoArquivoBaixado('PDF')).toBe('exame.pdf');
    expect(nomeDoArquivoBaixado('JPEG')).toBe('exame.jpg');
  });
});

describe('formulário do exame', () => {
  const valido = () => ({ ...rascunhoVazio('20/12/2026'), linhas: [{ ...linhaVazia(), nome: ' Glicose ', valor: ' 92 ', unidade: 'mg/dL', faixa: '', foraDaFaixa: false }] });

  it('monta o corpo da API sem espaços e com nulo no que ficou vazio', () => {
    const a = analisarRascunho(valido(), HOJE);
    expect(a.motivo).toBeNull();
    expect(a.corpo).toEqual({
      dataColeta: '2026-12-20', laboratorio: null,
      marcadores: [{ nome: 'Glicose', valor: '92', unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false }],
    });
  });

  it('exame só com o arquivo (sem nenhum marcador) vale', () => {
    expect(analisarRascunho(rascunhoVazio('20/12/2026'), HOJE).corpo?.marcadores).toEqual([]);
  });

  it('recusa data vazia, impossível, futura e anterior a 1990', () => {
    expect(analisarRascunho({ ...valido(), data: '' }, HOJE).erroDaData).toBe('Informe a data da coleta.');
    expect(analisarRascunho({ ...valido(), data: '31/02/2026' }, HOJE).erroDaData).toBe('Data inválida.');
    expect(analisarRascunho({ ...valido(), data: '22/12/2026' }, HOJE).erroDaData).toBe('A data da coleta não pode ser no futuro.');
    expect(analisarRascunho({ ...valido(), data: '31/12/1989' }, HOJE).erroDaData).toBe('Informe uma data a partir de 1990.');
    expect(analisarRascunho({ ...valido(), data: '22/12/2026' }, HOJE).corpo).toBeNull();
  });

  it('linha com nome ou valor faltando trava; linha em branco some', () => {
    const r = valido();
    const meia = { ...linhaVazia(), nome: 'Ferritina' };
    const branca = linhaVazia();
    const a = analisarRascunho({ ...r, linhas: [...r.linhas, meia, branca] }, HOJE);
    expect(a.corpo).toBeNull();
    expect(a.erroDasLinhas[meia.chave]).toEqual({ valor: 'Informe o valor como está no laudo.' });
    expect(a.erroDasLinhas[branca.chave]).toBeUndefined();
    expect(a.motivo).toBe('Complete o nome e o valor de cada marcador.');
    const sem = analisarRascunho({ ...r, linhas: [...r.linhas, branca] }, HOJE);
    expect(sem.corpo?.marcadores).toHaveLength(1);
  });

  it('o limite de marcadores é o da API', () => {
    const muitas = Array.from({ length: 81 }, (_, i) => ({ ...linhaVazia(), nome: `M${i}`, valor: '1' }));
    expect(analisarRascunho({ ...rascunhoVazio('20/12/2026'), linhas: muitas }, HOJE).motivo).toBe('Use até 80 marcadores por exame.');
  });

  it('abre a edição com o gravado e só considera alterado o que mudou', () => {
    const aberto = rascunhoDoExame(exame());
    expect(aberto.data).toBe('10/11/2026');
    expect(aberto.linhas.map((l) => l.nome)).toEqual(['Glicose', 'Colesterol total']);
    expect(rascunhoAlterado(aberto, rascunhoDoExame(exame()))).toBe(false);
    expect(rascunhoAlterado(aberto, { ...aberto, linhas: [...aberto.linhas, linhaVazia()] })).toBe(false);
    expect(rascunhoAlterado(aberto, { ...aberto, laboratorio: 'Outro' })).toBe(true);
    expect(rascunhoAlterado(aberto, { ...aberto, linhas: aberto.linhas.map((l, i) => (i === 0 ? { ...l, valor: '95' } : l)) })).toBe(true);
  });
});

describe('proposta da leitura por IA', () => {
  const proposta: LeituraProposta = {
    dataColeta: '2026-03-10', laboratorio: 'Lab da IA',
    marcadores: [{ nome: 'Glicose', valor: '92', unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: true }],
  };

  it('substitui as linhas e preenche só o que a pessoa não digitou', () => {
    const atual = { data: '01/12/2026', laboratorio: '', linhas: [{ ...linhaVazia(), nome: 'Velha', valor: '1' }] };
    const r = rascunhoDaProposta(atual, proposta);
    expect(r.data).toBe('10/03/2026');
    expect(r.laboratorio).toBe('Lab da IA');
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0]).toMatchObject({ nome: 'Glicose', valor: '92', foraDaFaixa: true });
    expect(rascunhoDaProposta({ ...atual, laboratorio: 'Meu lab' }, proposta).laboratorio).toBe('Meu lab');
    expect(rascunhoDaProposta(atual, { ...proposta, dataColeta: null }).data).toBe('01/12/2026');
  });
});

describe('histórico por marcador', () => {
  const serie = (pontos: SerieDoMarcador['pontos']): SerieDoMarcador => ({ chave: 'glicose', nome: 'Glicose', pontos });
  const ponto = (dataColeta: string, valor: string, valorNumerico: number | null, unidade: string | null = 'mg/dL') =>
    ({ exameId: dataColeta, dataColeta, valor, valorNumerico, unidade, faixaDoLaudo: null, foraDaFaixaNoLaudo: false });

  it('o gráfico usa só os números e conta os que ficam na lista', () => {
    const s = serie([ponto('2026-01-10', '90', 90), ponto('2026-06-10', 'Ausente', null), ponto('2026-11-10', '101,5', 101.5)]);
    expect(pontosDoGrafico(s)).toEqual({
      pontos: [{ rotulo: '10/01/2026', valor: 90, data: '2026-01-10' }, { rotulo: '10/11/2026', valor: 101.5, data: '2026-11-10' }],
      semNumero: 1,
    });
    expect(serieTemGrafico(s)).toBe(true);
    expect(serieTemGrafico(serie([ponto('2026-01-10', '90', 90)]))).toBe(false);
  });

  it('a unidade é a do ponto mais novo que a tem e a ordem põe a série mais longa primeiro', () => {
    expect(unidadeDaSerie(serie([ponto('2026-01-10', '90', 90, 'mg/dL'), ponto('2026-11-10', '91', 91, null)]))).toBe('mg/dL');
    const curta = { chave: 'b', nome: 'B', pontos: [ponto('2026-01-10', '1', 1)] };
    const longa = serie([ponto('2026-01-10', '90', 90), ponto('2026-11-10', '91', 91)]);
    expect(seriesNaOrdem([curta, longa]).map((s) => s.nome)).toEqual(['Glicose', 'B']);
  });
});

describe('PDF do exame', () => {
  const pdf = new TextEncoder().encode('%PDF-1.7 ficticio');
  it('aceita PDF até 10 MiB e recusa o grande ou o que não tem a assinatura', () => {
    expect(erroDoPdfDoExame({ tamanho: 500_000, inicio: pdf })).toBeNull();
    expect(erroDoPdfDoExame({ tamanho: null, inicio: pdf })).toBeNull();
    expect(erroDoPdfDoExame({ tamanho: 1_000_001, inicio: pdf })).toBeNull();
    expect(erroDoPdfDoExame({ tamanho: 10 * 1024 * 1024, inicio: pdf })).toBeNull();
    expect(erroDoPdfDoExame({ tamanho: 10 * 1024 * 1024 + 1, inicio: null })).toBe(MENSAGEM_DO_PDF_GRANDE);
    expect(erroDoPdfDoExame({ tamanho: 10, inicio: new TextEncoder().encode('<html>') })).toBe(MENSAGEM_DO_ARQUIVO_NAO_PDF);
  });
});
