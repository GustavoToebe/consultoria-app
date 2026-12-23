import { definir, resolver, trocarModelo } from './configuracaoPdf';
import {
  areaDePreviaDaLinha,
  arranjoDoEditor,
  colunasDoEditorDoPdf,
  configDaMarca,
  estadoDaBarra,
  folhaNaTela,
  larguraMaximaDasPrevias,
  mensagemDoErroDeCampo,
  mesmaConfig,
  modeloDoEndereco,
  rascunhoDepoisDeSalvar,
  resumoDoGrupo,
} from './editorDoPdf';

describe('arranjoDoEditor (pela área de conteúdo)', () => {
  it('abaixo de 1024 só confirma o modelo', () => {
    expect(arranjoDoEditor(0)).toEqual({ tipo: 'compacto' });
    expect(arranjoDoEditor(1023)).toEqual({ tipo: 'compacto' });
  });
  it('janela abaixo de 1280 (área de 1024 em diante): opções em cima e prévia embaixo', () => {
    expect(arranjoDoEditor(1024)).toEqual({ tipo: 'empilhado' });
    expect(arranjoDoEditor(1279)).toEqual({ tipo: 'empilhado' });
    expect(arranjoDoEditor(1112, 1200)).toEqual({ tipo: 'empilhado' });
  });
  it('a partir de 1280 de janela: painel de 420 e a prévia no resto (quantas prévias é de previasDaLargura)', () => {
    // 1280 de janela com o menu aberto: ~1040 de área, ainda em colunas (a janela decide, não a área).
    expect(arranjoDoEditor(1040, 1280)).toEqual({ tipo: 'colunas', painel: 420 });
    expect(arranjoDoEditor(1280)).toEqual({ tipo: 'colunas', painel: 420 });
    expect(arranjoDoEditor(3200)).toEqual({ tipo: 'colunas', painel: 420 });
  });
});

describe('colunasDoEditorDoPdf (painel × prévias, pela largura da linha)', () => {
  it('enquanto as folhas ainda crescem, o painel tem 420 e uma coluna', () => {
    // 1280 e 1366 (menu aberto): uma folha, longe do teto.
    expect(colunasDoEditorDoPdf(992, 1)).toEqual({ painel: 420, colunasDoPainel: 1 });
    expect(colunasDoEditorDoPdf(1078, 1)).toEqual({ painel: 420, colunasDoPainel: 1 });
    // 2560: duas folhas dividem 1820; 3440: três dividem 2636.
    expect(colunasDoEditorDoPdf(2272, 2)).toEqual({ painel: 420, colunasDoPainel: 1 });
    expect(colunasDoEditorDoPdf(3088, 3)).toEqual({ painel: 420, colunasDoPainel: 1 });
  });
  it('a folha no teto (125%) devolve a sobra ao painel; com espaço para duas colunas, ele se divide', () => {
    // Cada coluna: a folha no teto (993) mais o respiro da mesa dos dois lados (16 + 16, 09/12).
    expect(larguraMaximaDasPrevias(1)).toBe(1025);
    expect(larguraMaximaDasPrevias(2)).toBe(2082);
    expect(larguraMaximaDasPrevias(3)).toBe(3139);
    // 1920 com o menu aberto: 1632 de linha, a coluna para em 1025 e o painel fica com 575.
    expect(colunasDoEditorDoPdf(1632, 1)).toEqual({ painel: 575, colunasDoPainel: 1 });
    // 1920 com o menu recolhido: 1816 de linha, painel de 759 em duas colunas.
    expect(colunasDoEditorDoPdf(1816, 1)).toEqual({ painel: 759, colunasDoPainel: 2 });
    expect(colunasDoEditorDoPdf(420 + 32 + 1025 + 272, 1).colunasDoPainel).toBe(2);
    expect(colunasDoEditorDoPdf(420 + 32 + 1025 + 271, 1).colunasDoPainel).toBe(1);
  });
  it('a área de prévia da linha é a linha menos o painel de 420 e o vão', () => {
    expect([0, 452, 1632, 2272, 3088].map(areaDePreviaDaLinha)).toEqual([0, 0, 1180, 1820, 2636]);
  });
  it('a soma do painel, do vão e das folhas no teto é a linha inteira (nenhuma sobra)', () => {
    for (const [largura, previas] of [[1632, 1], [1816, 1], [2700, 2], [3600, 3]] as const) {
      const { painel } = colunasDoEditorDoPdf(largura, previas);
      expect(painel + 32 + larguraMaximaDasPrevias(previas)).toBe(largura);
    }
  });
});

describe('folhaNaTela', () => {
  it('Ajustar acompanha o espaço, com piso de 60% e teto de 125%', () => {
    expect(folhaNaTela(600, 'AJUSTAR')).toEqual({ largura: 600, rolaDeLado: false, zoomMuda: true });
    expect(folhaNaTela(300, 'AJUSTAR')).toEqual({ largura: 476, rolaDeLado: true, zoomMuda: true });
    expect(folhaNaTela(900, 'AJUSTAR')).toEqual({ largura: 900, rolaDeLado: false, zoomMuda: false });
    expect(folhaNaTela(1200, 'AJUSTAR')).toEqual({ largura: 993, rolaDeLado: false, zoomMuda: false });
  });
  it('100% é a A4 real só quando a ajustada encolhe; com sobra, a escolha antiga é ignorada', () => {
    expect(folhaNaTela(600, 'CEM')).toEqual({ largura: 794, rolaDeLado: true, zoomMuda: true });
    expect(folhaNaTela(794, 'CEM')).toEqual({ largura: 794, rolaDeLado: false, zoomMuda: false });
    expect(folhaNaTela(1200, 'CEM')).toEqual({ largura: 993, rolaDeLado: false, zoomMuda: false });
  });
});

describe('estadoDaBarra (um estado só)', () => {
  const salvo = trocarModelo('CLASSICO');
  const parado = { salvando: false, erro: false };
  it('sem mudança: "Em uso nos PDFs · <modelo> · Sem alterações", também com personalizações gravadas', () => {
    expect(estadoDaBarra(salvo, salvo, parado)).toEqual({ selo: { texto: 'Em uso nos PDFs', tipo: 'sucesso' }, info: 'Clássico · Sem alterações' });
    const personalizado = definir(salvo, 'texto', 'fonte', 'SERIFADA');
    expect(estadoDaBarra(personalizado, personalizado, parado).info).toBe('Clássico · Sem alterações');
  });
  it('modelo trocado sem mexer em nada não diz "Sem alterações" ao lado de "Alterações não salvas"', () => {
    const r = estadoDaBarra(trocarModelo('ESPORTIVO'), salvo, parado);
    expect(r.selo).toEqual({ texto: 'Alterações não salvas', tipo: 'neutro', naoSalvo: true });
    expect(r.info).toBe('Esportivo · os PDFs ainda usam Clássico');
  });
  it('mesmo modelo: conta as opções diferentes do gravado (não do modelo)', () => {
    const gravado = definir(salvo, 'texto', 'fonte', 'SERIFADA');
    expect(estadoDaBarra(definir(gravado, 'tabelas', 'estilo', 'CARTOES'), gravado, parado).info).toBe('Clássico · 1 opção mudada');
    expect(estadoDaBarra(definir(definir(gravado, 'tabelas', 'estilo', 'CARTOES'), 'texto', 'tamanho', 'G'), gravado, parado).info).toBe('Clássico · 2 opções mudadas');
    expect(estadoDaBarra(salvo, gravado, parado).info).toBe('Clássico · 1 opção mudada');
    expect(estadoDaBarra(salvo, { modelo: 'CLASSICO', sobrescritas: { cores: { destaque: 'MARCA' } } }, parado).info).toBe('Clássico · valores do modelo');
  });
  it('salvando e falha vencem o resto', () => {
    const mexido = definir(salvo, 'texto', 'fonte', 'SERIFADA');
    expect(estadoDaBarra(mexido, salvo, { salvando: true, erro: true })).toEqual({ selo: { texto: 'Salvando…', tipo: 'neutro' }, info: 'Clássico' });
    expect(estadoDaBarra(mexido, salvo, { salvando: false, erro: true })).toEqual({ selo: { texto: 'Falha ao salvar', tipo: 'perigo' }, info: 'Clássico' });
  });
});

describe('config da marca e do endereço', () => {
  it('lê o gravado conferindo modelo e chaves', () => {
    expect(configDaMarca({ temaPdf: 'ELEGANTE', opcoesPdf: { cores: { destaque: 'AZUL', outra: 1 }, lixo: {} } })).toEqual({
      modelo: 'ELEGANTE',
      sobrescritas: { cores: { destaque: 'AZUL' } },
    });
    expect(configDaMarca({ temaPdf: null, opcoesPdf: null })).toEqual({ modelo: 'CLASSICO', sobrescritas: {} });
  });
  it('?modelo= só aceita um id da lista', () => {
    expect(modeloDoEndereco('ESPORTIVO')).toBe('ESPORTIVO');
    expect(modeloDoEndereco('esportivo')).toBeNull();
    expect(modeloDoEndereco(undefined)).toBeNull();
    expect(modeloDoEndereco(['CLASSICO'])).toBeNull();
  });
  it('mesmaConfig não depende da ordem das chaves e vê a troca de modelo', () => {
    const a = { modelo: 'CLASSICO' as const, sobrescritas: { texto: { tamanho: 'G' as const, fonte: 'SERIFADA' as const } } };
    const b = { modelo: 'CLASSICO' as const, sobrescritas: { texto: { fonte: 'SERIFADA' as const, tamanho: 'G' as const } } };
    expect(mesmaConfig(a, b)).toBe(true);
    expect(mesmaConfig(a, { ...b, modelo: 'COMPACTO' })).toBe(false);
    expect(mesmaConfig(trocarModelo('CLASSICO'), definir(trocarModelo('CLASSICO'), 'tabelas', 'estilo', 'LINHAS'))).toBe(true);
  });
});

describe('rascunhoDepoisDeSalvar', () => {
  const alvo = definir(trocarModelo('CLASSICO'), 'texto', 'tamanho', 'G');
  it('rascunho igual ao que foi salvo some', () => {
    expect(rascunhoDepoisDeSalvar(definir(trocarModelo('CLASSICO'), 'texto', 'tamanho', 'G'), alvo)).toBeNull();
  });
  it('rascunho que mudou durante o salvar continua', () => {
    const mexido = definir(alvo, 'texto', 'fonte', 'SERIFADA');
    expect(rascunhoDepoisDeSalvar(mexido, alvo)).toBe(mexido);
    expect(rascunhoDepoisDeSalvar(trocarModelo('COMPACTO'), alvo)).toEqual(trocarModelo('COMPACTO'));
  });
  it('sem rascunho continua sem rascunho', () => {
    expect(rascunhoDepoisDeSalvar(null, alvo)).toBeNull();
  });
});

describe('resumoDoGrupo', () => {
  it('descreve o valor escolhido de cada grupo', () => {
    const config = trocarModelo('CLASSICO');
    const valores = resolver(config.modelo, config.sobrescritas);
    expect(resumoDoGrupo('modelo', config, valores)).toBe('Clássico');
    expect(resumoDoGrupo('cores', config, valores)).toBe('Destaque: Cor da marca');
    expect(resumoDoGrupo('texto', config, valores)).toBe('Sem serifa · texto médio');
    expect(resumoDoGrupo('cabecalho', config, valores)).toBe('Faixa cheia · logo à esquerda · média');
    expect(resumoDoGrupo('tabelas', config, valores)).toBe('Linhas · normal');
  });
  it('rodapé: o que está ligado; documento: as seções dele', () => {
    const config = trocarModelo('CLASSICO');
    const resumo = (c: typeof config, g: 'rodape' | 'treino') => resumoDoGrupo(g, c, resolver(c.modelo, c.sobrescritas));
    expect(resumo(config, 'rodape')).toBe('Sem rodapé próprio');
    expect(resumo(definir(definir(config, 'rodape', 'whatsapp', true), 'rodape', 'emissao', true), 'rodape')).toBe('Data · WhatsApp');
    expect(resumo(config, 'treino')).toBe('Todas as seções');
  });
  it('avisa quando o nome da consultoria sai do cabeçalho', () => {
    const config = definir(trocarModelo('ESPORTIVO'), 'cabecalho', 'mostrarNome', false);
    expect(resumoDoGrupo('cabecalho', config, resolver(config.modelo, config.sobrescritas))).toBe('Cartão · logo à esquerda · grande · sem o nome');
  });
});

describe('mensagemDoErroDeCampo', () => {
  it('põe o grupo na frente da mensagem do primeiro campo', () => {
    expect(mensagemDoErroDeCampo([{ field: 'opcoes.cabecalho.estilo', message: 'Valor não aceito.' }], 'Geral.')).toBe('Cabeçalho: Valor não aceito.');
    expect(mensagemDoErroDeCampo([{ field: 'opcoes.avaliacaoFisica.textoLivre', message: 'Use até 1000 caracteres, só texto.' }], 'Geral.')).toBe('Avaliação física: Use até 1000 caracteres, só texto.');
    expect(mensagemDoErroDeCampo([{ field: 'modelo', message: 'Modelo desconhecido.' }], 'Geral.')).toBe('Modelo desconhecido.');
    expect(mensagemDoErroDeCampo([], 'Geral.')).toBe('Geral.');
  });
});
