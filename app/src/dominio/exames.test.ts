import type { Exame, ColetaLida, SerieDoMarcador } from '../api/exames';
import {
  analisarRascunho, anteriorDoMarcador, avisoDaFaixa, avisoDaUnidade, avisoDeExameRepetido, comMarcadores, contagemDeMarcadores, exameRepetido, GRUPOS_DE_MARCADORES,
  laboratoriosConhecidos, linhaVazia, marcadoresConhecidos, marcadorPeloNome, nomeDoArquivoBaixado, nomeDoArquivoGravado, podeAlterarOExame, podeConferirOExame, pontosDoGrafico,
  rascunhoAlterado, outraDataNoLaudo, rascunhoDaProposta, rascunhoDoExame, rotuloDaColeta, rascunhoVazio, serieTemGrafico, seriesNaOrdem, seloDoExame, sugestoesPara, textoDaFaixa, textoDoAnterior, textoDoResultado,
  erroDoTamanhoDaLeitura, textoDosArquivos, tipoDoArquivoEscolhido, tituloDoExame, ultimoComMarcadores, unidadeDaSerie, AVISO_DOS_VALORES, AVISOS_DA_LEITURA_POR_IA, COMO_FUNCIONA_DOS_EXAMES,
  PRIVACIDADE_DO_EXAME, TEXTO_FORA_DA_FAIXA,
} from './exames';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const HOJE = '2026-12-21';

const exame = (extra: Partial<Exame> = {}): Exame => ({
  id: 'e1', dataColeta: '2026-11-10', laboratorio: 'Laboratório Fictício', origem: 'ALUNO', situacao: 'ENVIADO_PELO_ALUNO', conferidoEm: null,
  arquivos: [], criadoEm: '2026-11-11T10:00:00Z',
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
    expect(textoDaFaixa(glicose)).toBe('Referência do laudo: 70 a 99');
    expect(textoDaFaixa(colesterol)).toBeNull();
  });

  it('"fora da faixa" só quando o laudo marcou e nunca escreve alto, baixo ou normal', () => {
    const [glicose, colesterol] = exame().marcadores;
    expect(avisoDaFaixa(glicose)).toBeNull();
    expect(avisoDaFaixa(colesterol)).toBe(TEXTO_FORA_DA_FAIXA);
    const tudo = JSON.stringify([TEXTO_FORA_DA_FAIXA, COMO_FUNCIONA_DOS_EXAMES, AVISOS_DA_LEITURA_POR_IA, AVISO_DOS_VALORES, PRIVACIDADE_DO_EXAME, GRUPOS_DE_MARCADORES, seloDoExame(exame()), seloDoExame(exame({ situacao: 'CONFERIDO' }))]);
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
    expect(nomeDoArquivoBaixado('JPEG', 'liberacao-medica')).toBe('liberacao-medica.jpg');
    expect(nomeDoArquivoBaixado('JPEG')).toBe('exame.jpg');
    const arquivos = [{ id: 'a', tipo: 'PDF' as const, tamanho: 1 }, { id: 'b', tipo: 'JPEG' as const, tamanho: 1 }, { id: 'c', tipo: 'JPEG' as const, tamanho: 1 }];
    expect(arquivos.map((a) => nomeDoArquivoGravado(arquivos, a.id))).toEqual(['PDF', 'Foto 1', 'Foto 2']);
    expect([arquivos, arquivos.slice(0, 1), arquivos.slice(1, 2), []].map((a) => textoDosArquivos({ arquivos: a }))).toEqual(['3 arquivos anexados', 'PDF anexado', 'Foto anexada', null]);
  });
});

describe('formulário do exame', () => {
  const SEM_ARQUIVO = { arquivos: 0, arquivoHabilitado: true };
  const analisar = (r: Parameters<typeof analisarRascunho>[0], com = SEM_ARQUIVO) => analisarRascunho(r, HOJE, com);
  const valido = () => ({ ...rascunhoVazio(), data: '20/12/2026', linhas: [{ ...linhaVazia(), nome: ' Glicose ', valor: ' 92 ', unidade: 'mg/dL', faixa: '', foraDaFaixa: false }] });

  it('monta o corpo da API sem espaços e com nulo no que ficou vazio', () => {
    const a = analisar(valido());
    expect(a.motivo).toBeNull();
    expect(a.corpo).toEqual({
      dataColeta: '2026-12-20', laboratorio: null,
      marcadores: [{ nome: 'Glicose', valor: '92', unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false }],
    });
  });

  it('o mínimo é a data e o laudo ou um valor: exame vazio não passa e o motivo diz o que falta', () => {
    const soData = { ...rascunhoVazio(), data: '20/12/2026' };
    expect(rascunhoVazio().data).toBe('');
    expect(analisar(rascunhoVazio())).toMatchObject({ corpo: null, erroDaData: null, motivo: 'Falta: data da coleta' });
    expect(analisar({ ...valido(), data: '' }).motivo).toBe('Falta: data da coleta');
    expect(analisar(soData)).toMatchObject({ corpo: null, motivo: 'Anexe o laudo ou digite um valor' });
    expect(analisar(soData, { arquivos: 0, arquivoHabilitado: false }).motivo).toBe('Digite um valor');
    expect(analisar(soData, { arquivos: 1, arquivoHabilitado: true }).corpo?.marcadores).toEqual([]);
  });

  it('recusa data impossível, futura e anterior a 1990; pela metade não é erro no campo', () => {
    expect(analisar({ ...valido(), data: '20/1' })).toMatchObject({ corpo: null, erroDaData: null, motivo: 'Falta: data da coleta' });
    expect(analisar({ ...valido(), data: '21/12/2026' }).corpo?.dataColeta).toBe(HOJE);
    expect(analisar({ ...valido(), data: '31/02/2026' }).erroDaData).toBe('Data inválida.');
    expect(analisar({ ...valido(), data: '22/12/2026' }).erroDaData).toBe('A data da coleta não pode ser no futuro.');
    expect(analisar({ ...valido(), data: '31/12/1989' }).erroDaData).toBe('Informe uma data a partir de 1990.');
    expect(analisar({ ...valido(), data: '22/12/2026' }).corpo).toBeNull();
  });

  it('linha sem valor não é salva (e a tela sabe quantas); valor sem nome trava', () => {
    const r = valido();
    const a = analisar({ ...r, linhas: [...r.linhas, { ...linhaVazia(), nome: 'Ferritina', unidade: 'ng/mL' }, linhaVazia()] });
    expect(a.corpo?.marcadores.map((m) => m.nome)).toEqual(['Glicose']);
    expect(a.semValor).toBe(1);
    const semNome = { ...linhaVazia(), valor: '10' };
    const b = analisar({ ...r, linhas: [...r.linhas, semNome] });
    expect(b.corpo).toBeNull();
    expect(b.erroDasLinhas).toEqual({ [semNome.chave]: 'Informe o nome do marcador.' });
    expect(b.motivo).toBe('Informe o nome de cada marcador com valor');
  });

  it('o valor vai como está no laudo: vírgula, "<", ">" e texto', () => {
    const valores = ['101,5', '<0,01', '> 60', 'não reagente'];
    const linhas = valores.map((valor, i) => ({ ...linhaVazia(), nome: `M${i}`, valor }));
    expect(analisar({ ...valido(), linhas }).corpo?.marcadores.map((m) => m.valor)).toEqual(valores);
  });

  it('o limite de marcadores é o da API', () => {
    const muitas = Array.from({ length: 81 }, (_, i) => ({ ...linhaVazia(), nome: `M${i}`, valor: '1' }));
    expect(analisar({ ...valido(), linhas: muitas }).motivo).toBe('Use até 80 marcadores por exame.');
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

describe('coleta lida do laudo', () => {
  const coleta: ColetaLida = {
    dataColeta: '2026-03-10', laboratorio: 'Lab do laudo',
    marcadores: [{ nome: 'Glicose', valor: '92', unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: true, conferirNoLaudo: true }],
  };
  const atual = { data: '01/12/2026', laboratorio: '', linhas: [{ ...linhaVazia(), nome: 'Velha', valor: '1' }, { ...linhaVazia(), nome: 'glicose', valor: '1' }] };

  it('nunca troca a data nem o laboratório digitados e avisa da outra data', () => {
    const r = rascunhoDaProposta(atual, coleta);
    expect(r.data).toBe('01/12/2026');
    expect(r.laboratorio).toBe('Lab do laudo');
    expect(rascunhoDaProposta({ ...atual, laboratorio: 'Meu lab' }, coleta).laboratorio).toBe('Meu lab');
    expect(outraDataNoLaudo(atual, coleta)).toBe('10/03/2026');
    expect(rascunhoDaProposta({ ...atual, data: '' }, coleta).data).toBe('10/03/2026');
    expect(outraDataNoLaudo({ ...atual, data: '' }, coleta)).toBeNull();
  });

  it('o lido substitui o mesmo marcador, o resto do digitado continua e o que não está no laudo vem marcado', () => {
    const r = rascunhoDaProposta(atual, coleta);
    expect(r.linhas.map((l) => [l.nome, l.valor])).toEqual([['Glicose', '92'], ['Velha', '1']]);
    expect(r.linhas[0]).toMatchObject({ foraDaFaixa: true, conferirNoLaudo: true });
    expect(rotuloDaColeta(coleta)).toBe('10/03/2026 · 1 valor');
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

describe('digitação rápida dos marcadores', () => {
  const ponto = (exameId: string, dataColeta: string, valor: string, unidade: string | null = 'mg/dL') =>
    ({ exameId, dataColeta, valor, valorNumerico: null, unidade, faixaDoLaudo: null, foraDaFaixaNoLaudo: false });
  const SERIES: SerieDoMarcador[] = [{ chave: 'glicose', nome: 'Glicose', pontos: [ponto('e0', '2025-03-05', '88'), ponto('e1', '2026-09-10', '92')] }];

  it('grupo entra só com o nome, sem repetir o que já está na tabela e sem deixar linha em branco', () => {
    const lipidios = GRUPOS_DE_MARCADORES.find((g) => g.nome === 'Lipídios')!.marcadores.map((nome) => ({ nome, unidade: null }));
    const digitada = { ...linhaVazia(), nome: 'hdl', valor: '50' };
    const r = comMarcadores([digitada, linhaVazia()], lipidios);
    expect(r.linhas.map((l) => l.nome)).toEqual(['hdl', 'Colesterol total', 'LDL', 'VLDL', 'Não-HDL', 'Triglicerídeos']);
    expect(r.linhas.slice(1).every((l) => !l.valor && !l.unidade && !l.faixa)).toBe(true);
    expect(r.novas).toHaveLength(5);
    expect(comMarcadores(r.linhas, lipidios).novas).toEqual([]);
  });

  it('para no limite de marcadores do exame', () => {
    const cheias = Array.from({ length: 78 }, (_, i) => ({ ...linhaVazia(), nome: `M${i}` }));
    expect(comMarcadores(cheias, [{ nome: 'A', unidade: null }, { nome: 'B', unidade: null }, { nome: 'C', unidade: null }]).linhas).toHaveLength(80);
  });

  it('nenhum grupo tem marcador repetido', () => {
    const nomes = GRUPOS_DE_MARCADORES.flatMap((g) => g.marcadores);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('o último exame é o mais recente com marcadores, fora o aberto', () => {
    const lista = [exame({ id: 'vazio', dataColeta: '2026-12-01', marcadores: [] }), exame({ id: 'novo', dataColeta: '2026-11-10' }), exame({ id: 'velho', dataColeta: '2026-01-10' })];
    expect(ultimoComMarcadores(lista, null)?.id).toBe('novo');
    expect(ultimoComMarcadores(lista, 'novo')?.id).toBe('velho');
    expect(ultimoComMarcadores([], null)).toBeUndefined();
  });

  it('o anterior é o registro mais novo antes da data da coleta, sem o próprio exame', () => {
    expect(anteriorDoMarcador(SERIES, 'glicose ', null, null)?.valor).toBe('92');
    expect(anteriorDoMarcador(SERIES, 'Glicose', '2026-09-10', null)?.valor).toBe('88');
    expect(anteriorDoMarcador(SERIES, 'Glicose', null, 'e1')?.valor).toBe('88');
    expect(anteriorDoMarcador(SERIES, 'Ureia', null, null)).toBeNull();
    expect(textoDoAnterior(SERIES[0].pontos[1], HOJE)).toBe('Anterior: 92 · 10/09');
    expect(textoDoAnterior(SERIES[0].pontos[0], HOJE)).toBe('Anterior: 88 · 05/03/2025');
  });

  it('unidade diferente da anterior só avisa; caixa e espaço não contam', () => {
    const anterior = SERIES[0].pontos[1];
    expect(avisoDaUnidade('mmol/L', anterior)).toBe('Unidade diferente do último exame (mg/dL)');
    expect(avisoDaUnidade('MG / dl', anterior)).toBeNull();
    expect(avisoDaUnidade('', anterior)).toBeNull();
    expect(avisoDaUnidade('mmol/L', null)).toBeNull();
  });

  it('a busca junta o aluno, a consultoria e os grupos, com a unidade do aluno na frente', () => {
    const sugestoes = { laboratorios: ['Lab B', 'laboratório fictício'], marcadores: [{ nome: 'GLICOSE', unidade: 'mmol/L' }, { nome: 'Ferritina', unidade: 'ng/mL' }] };
    const conhecidos = marcadoresConhecidos(SERIES, sugestoes);
    expect(conhecidos.slice(0, 2)).toEqual([{ nome: 'Glicose', unidade: 'mg/dL' }, { nome: 'Ferritina', unidade: 'ng/mL' }]);
    expect(marcadorPeloNome(conhecidos, 'ferritina')?.unidade).toBe('ng/mL');
    expect(marcadorPeloNome(conhecidos, 'tsh')).toEqual({ nome: 'TSH', unidade: null });
    expect(laboratoriosConhecidos([exame()], sugestoes)).toEqual(['Laboratório Fictício', 'Lab B']);
  });

  it('a sugestão de nome igual vem primeiro, depois as que começam e as que contêm', () => {
    const nomes = ['T3 livre', 'Anti-T3', 'T3', 'Ureia'];
    expect(sugestoesPara('t3', nomes)).toEqual({ opcoes: ['T3', 'T3 livre', 'Anti-T3'], igual: 'T3' });
    expect(sugestoesPara('zinco', nomes)).toEqual({ opcoes: [], igual: undefined });
    expect(sugestoesPara(' ', nomes).opcoes).toEqual(nomes);
  });

  it('exame repetido: mesma data e mesmo laboratório, fora o aberto', () => {
    expect(exameRepetido([exame()], '10/11/2026', 'laboratorio ficticio', null)?.id).toBe('e1');
    expect(exameRepetido([exame()], '10/11/2026', '', null)).toBeUndefined();
    expect(exameRepetido([exame({ laboratorio: null })], '10/11/2026', ' ', null)?.id).toBe('e1');
    expect(exameRepetido([exame()], '10/11/2026', 'Laboratório Fictício', 'e1')).toBeUndefined();
    expect(exameRepetido([exame()], '10/11', 'Laboratório Fictício', null)).toBeUndefined();
    expect(avisoDeExameRepetido(exame(), HOJE)).toBe('Já existe um exame em 10/11. Abrir aquele?');
  });
});

describe('arquivo do laudo', () => {
  const MB10 = 10 * 1024 * 1024;
  const pdf = new TextEncoder().encode('%PDF-1.7 ficticio');
  it('reconhece pela assinatura e diz qual arquivo não entra', () => {
    expect(tipoDoArquivoEscolhido({ nome: 'laudo.pdf', tamanho: MB10, inicio: pdf })).toEqual({ tipo: 'PDF' });
    expect(tipoDoArquivoEscolhido({ nome: 'laudo.pdf', tamanho: null, inicio: pdf })).toEqual({ tipo: 'PDF' });
    expect(tipoDoArquivoEscolhido({ nome: 'laudo.pdf', tamanho: MB10 + 1, inicio: pdf })).toEqual({ erro: '“laudo.pdf” passa de 10 MB. Envie um PDF menor ou uma foto do laudo.' });
    // A foto grande é reduzida no aparelho: o tamanho dela não é erro.
    expect(tipoDoArquivoEscolhido({ nome: 'foto.png', tamanho: MB10 * 3, inicio: new Uint8Array([0xff, 0xd8, 0xff, 0]) })).toEqual({ tipo: 'JPEG' });
    expect(tipoDoArquivoEscolhido({ nome: 'laudo.pdf', tamanho: 10, inicio: new TextEncoder().encode('<html>') })).toEqual({ erro: '“laudo.pdf” não é PDF nem foto. Escolha outro arquivo.' });
    expect(tipoDoArquivoEscolhido({ nome: 'vazio.pdf', tamanho: 0, inicio: new Uint8Array() })).toHaveProperty('erro');
  });

  it('a leitura aceita até 20 MB somados', () => {
    expect(erroDoTamanhoDaLeitura([{ tamanho: MB10 }, { tamanho: MB10 }, { tamanho: null }])).toBeNull();
    expect(erroDoTamanhoDaLeitura([{ tamanho: MB10 }, { tamanho: MB10 }, { tamanho: 1 }])).toMatch(/20 MB somados/);
  });
});
