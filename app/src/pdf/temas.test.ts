import { createHash } from 'crypto';

import type { Marca } from '../api/tipos';
import { textosSemContraste } from './contrasteDoCss.apoioTeste';
import { documentoDeExemploDeDieta, documentoDeExemploDeTreino } from './exemplos';
import { cssBase, cssDoDoc, type Documento } from './html';
import { documentoCargas } from './pdfCargas';
import { TEMAS_PDF, temaValido } from './temas';

const marca: Marca = { id: 'm', nome: 'Consultoria de Exemplo', corPrimaria: '#C62828', fonteTitulo: 'METAL', temaPadrao: 'ESCURO', logoUrl: null };
const emitidoEm = new Date('2026-10-11T19:30:00Z');
const sha = (texto: string) => createHash('sha256').update(texto).digest('hex');

describe('temaValido e a lista de temas', () => {
  it('a lista é fechada: os seis modelos, cada um com nome e descrição em português', () => {
    expect(TEMAS_PDF.map((t) => t.id)).toEqual(['CLASSICO', 'MINIMALISTA', 'MARCANTE', 'COMPACTO', 'ELEGANTE', 'ESPORTIVO']);
    for (const t of TEMAS_PDF) {
      expect(t.nome.length).toBeGreaterThan(2);
      expect(t.descricao.length).toBeGreaterThan(10);
    }
  });

  it.each(TEMAS_PDF.map((t) => t.id))('%s é aceito como está', (id) => {
    expect(temaValido(id)).toBe(id);
  });

  it.each([undefined, null, '', 'classico', 'Classico', 'OUTRO', 'CLASSICO ', 0, 1, true, {}, [], ['MARCANTE'], 'MARCANTE; } body { display:none', '"><script>alert(1)</script>'])(
    'valor %p cai em CLASSICO',
    (valor) => {
      expect(temaValido(valor)).toBe('CLASSICO');
    },
  );
});

/**
 * 30/12 (letra legível): o que o treinador escreveu saiu do cinza e do tamanho menor. Desfeitas só estas trocas, o CSS e o HTML
 * voltam a ser, caractere por caractere, os de antes: por isso os hashes não mudaram. Cada troca precisa existir (`trocar`).
 */
const trocar = (texto: string, pares: [string, string][]) => pares.reduce((t, [novo, antigo]) => {
  expect(t).toContain(novo);
  return t.replaceAll(novo, antigo);
}, texto);
const RECADO: [string, string] = [
  '/* O que o treinador escreveu para o aluno: no tamanho e na cor do texto, com a faixa lateral da tela (nunca cinza). */\n.doc .recado { margin: 3pt 0; padding-left: 6pt; border-left: 3px solid #777; }\n', '',
];

describe('o CSS do CLASSICO só mudou no recado do treinador (30/12)', () => {
  // SHA-256 do `cssBase` de antes dos temas (16/11/2026), por cor. Se este teste quebrar, o visual de hoje mudou.
  it.each([
    ['#C62828', '751d931847090a32c4f352b09b1a8f306ddfad5fd8a49d095e8c93ab69433e51'],
    ['#FFEB3B', '8b1e52cc4cb9d7652fbe375cab5484f92e8b034834e6e6886b9b650ad7e4e7ef'],
    ['xx', '7be22e5e6bccf5f1d8ce2e153e83dec6f3233d63d4c5afb28b3b1941d906c557'],
  ])('cssBase(%s) é o de antes', (cor, hash) => {
    expect(sha(trocar(cssBase(cor), [RECADO]))).toBe(hash);
    expect(sha(trocar(cssBase(cor, 'CLASSICO'), [RECADO]))).toBe(hash);
  });

  it.each([undefined, null, 'OUTRO', 'minimalista', 7])('tema %p desconhecido ou ausente dá o mesmo CSS do CLASSICO', (tema) => {
    expect(cssBase('#C62828', tema)).toBe(cssBase('#C62828', 'CLASSICO'));
    expect(cssDoDoc('#C62828', tema)).toBe(cssDoDoc('#C62828', 'CLASSICO'));
  });

  it('os geradores com tema ausente ou CLASSICO saem como antes (CSS e HTML)', () => {
    const linha = { data: '2026-10-07', carga: 90, repeticoes: 6, etapas: '4+4 = 8', cargaVariavel: false, volume: { valor: 540, completo: true }, series: 5, semCarga: false, feitoSemCarga: false, observacoes: ['Observação do aluno'] };
    const cargas = (m: Marca) =>
      documentoCargas({
        marca: m, logoDataUri: null, aluno: 'Aluno de Exemplo', rodapePdf: null, emitidoEm, de: '2026-10-01', ate: '2026-10-14',
        divisoes: [{ chave: 'd', nome: 'Quarta - Pernas', exercicios: [{ chave: 'x', nome: 'Mesa flexora', linhas: [linha, { ...linha, data: '2026-10-14', carga: null, etapas: null }] }] }],
      });
    const esperado = {
      // Treino: refeito em 09/12 só porque o texto da série com Rest-pause passou de "retomada" para "rest-pause" (C06 da reunião
      // de 08/12); conferido: com o `resumoDaSerie.ts` antigo o hash anterior volta, então o CSS e o resto do HTML não mudaram.
      // Refeito em 23/12 só porque o exemplo deixou de ter descanso no aquecimento; conferido: com o exemplo antigo o hash volta.
      treino: '79f87637b075df8c8549c9674b0aa1e5c6cecccb25c85f92310ed1ee3b7ba3ce',
      // Dieta: refeito em 18/11 com a fibra (V089) por item e no total do dia; o CSS não mudou. Refeito em 30/11 com a
      // observação por alimento no exemplo (dois itens com a linha `.obs`); o CSS antigo segue igual (a regra nova sai em `comoAntesDaDieta`).
      // Refeito em 22/12 (seções que se reordenam): só as quebras de linha entre um bloco e outro do HTML; conferido contra o gerador
      // de antes: CSS igual e corpo igual tirando os `\n`.
      dieta: '45ebc61e24d60a076159ee1cfce513cbaca7022ec0c94ecc78963b1a9d9e97db',
      cargas: '836b3c4e2132b5749596bf531fac767b8dab21d7ca0dcd6ebc932b545a156098',
    };
    // D7 (contraste 4,5:1 vale para o PDF; Gustavo, 26/11): o Clássico DEIXOU de ser byte a byte o de antes onde o antigo violava
    // os 4,5:1. Mudou, para QUALQUER marca: na dieta, `.item .macros` de #777 (4,48:1 sobre o branco) para #666666 e
    // `table.dark th` com `color: #fff` (herdava o texto escuro do destaque claro sobre o navy fixo). Mudou, só para marca clara
    // ou perto do limite: o texto de marca da dieta e das cargas (`h2.sec`, quantidades, totais, `.carga`) e o `.doc a` agora
    // seguem a conta de 4,5:1 (a cor crua da marca clara saiu do Clássico), e a faixa de opção leva texto escuro sobre fundo
    // claro. Esta prova usa a marca #C62828, que já passava: desfeitas as duas trocas acima, o documento volta a ser, caractere
    // por caractere, o de antes (hash antigo): o HTML não mudou e o resto do CSS também não. Treino e cargas não foram
    // tocados nessa marca e seguem com o hash de antes, sem desfazer nada. Com marca clara a garantia é o contraste, em
    // `contrasteDosModelos.dom.test.ts` e `modelos.test.ts`.
    const comoAntesDaDieta = (d: Documento): Documento => ({
      ...d,
      css: d.css
        .replace('.doc .item .macros { color: #666666; font-size: 9pt; }', '.doc .item .macros { color: #777; font-size: 9pt; }')
        .replace('.doc table.dark th { background: #1A1A2E; color: #fff; }', '.doc table.dark th { background: #1A1A2E; }')
        // 30/11: observação por alimento (regra nova `.item .recado`, só usada onde o item tem observação; até 30/12, `.obs` cinza).
        .replace('.doc .item .recado { margin: 2pt 0 2pt 9pt; }\n', '')
        // 14/12: substitutos do alimento (regra nova `.item .sub`, só usada onde o item tem substituto).
        .replace('.doc .item .sub { margin: 0 0 0 18pt; }\n', ''),
    });
    const treinoSemORecado = (d: Documento): Documento => ({
      ...d,
      css: trocar(d.css, [RECADO, ['.doc table.instrucoes td { border-bottom', '.doc .serie .etapas { color: #444; font-size: 0.92em; }\n.doc table.instrucoes td { border-bottom']]),
      corpo: trocar(d.corpo, [
        ['<div class="recado">Observação desta série', '<div class="etapas">Observação desta série'],
        ['<div class="recado">Observação da sessão', '<div class="suave">Observação da sessão'],
        ['<div>Orientações de exemplo', '<div class="suave">Orientações de exemplo'],
        ['</strong><div>', '</strong><div class="suave">'], // a execução, embaixo do nome do exercício
      ]),
    });
    const dietaSemORecado = (d: Documento): Documento => ({
      ...d,
      css: trocar(d.css, [RECADO]),
      corpo: trocar(d.corpo, [
        ['<div class="recado">Observação da refeição', '<div class="suave">Observação da refeição'],
        ['Protocolo:</strong><div class="recado">', 'Protocolo:</strong><div class="suave">'],
        ['<div class="recado">', '<div class="obs">'],
      ]),
    });
    expect(comoAntesDaDieta(documentoDeExemploDeDieta(marca, emitidoEm)).css).not.toBe(documentoDeExemploDeDieta(marca, emitidoEm).css);
    for (const m of [marca, { ...marca, temaPdf: 'CLASSICO' }, { ...marca, temaPdf: 'inexistente' }, { ...marca, temaPdf: null }]) {
      expect(sha(JSON.stringify(treinoSemORecado(documentoDeExemploDeTreino(m, emitidoEm))))).toBe(esperado.treino);
      expect(sha(JSON.stringify(comoAntesDaDieta(dietaSemORecado(documentoDeExemploDeDieta(m, emitidoEm)))))).toBe(esperado.dieta);
      expect(sha(JSON.stringify({ ...cargas(m), css: trocar(cargas(m).css, [RECADO]) }))).toBe(esperado.cargas);
    }
  });
});

describe('divisão do cssBase (D11)', () => {
  it.each(TEMAS_PDF.map((t) => t.id))('%s: cssBase = regras globais + regras do .doc, e a parte do .doc não pinta a página', (tema) => {
    const doc = cssDoDoc('#C62828', tema);
    const tudo = cssBase('#C62828', tema);
    expect(tudo.endsWith(doc)).toBe(true);
    const globais = tudo.slice(0, tudo.length - doc.length);
    expect(globais).toContain('@page { size: A4; margin: 14mm; }');
    expect(globais).toContain('html, body { background: #fff; color: #111; margin: 0; }');
    expect(globais).not.toContain('.doc');
    expect(doc).not.toContain('@page');
    expect(doc).not.toMatch(/(^|\n)\s*(html|body|\*)[ ,{]/);
    expect(doc.startsWith('.doc { font-family')).toBe(true);
  });
});

describe('o CSS dos temas vem só do código', () => {
  const ruim = 'red;}</style><script>alert(1)</script>';
  it.each(TEMAS_PDF.map((t) => t.id))('%s: nada ativo no CSS, nem com cor hostil', (tema) => {
    for (const cor of ['#C62828', '#FFEB3B', ruim, '', 'url(javascript:x)']) {
      const css = cssBase(cor, tema);
      expect(css).not.toMatch(/url\(|@import|expression\(|javascript:|behavior:|<|>\s*script/i);
      expect(css).not.toContain('red;}');
    }
  });
});

describe('contraste com a marca amarela (#FFEB3B) nos seis modelos', () => {
  it('o verificador pega texto amarelo sobre branco e aceita texto escuro sobre o amarelo', () => {
    expect(textosSemContraste('.doc h1 { color: #FFEB3B; }')).toHaveLength(1);
    expect(textosSemContraste('.doc .topo { background: #FFEB3B; color: #FFFFFF; }')).toHaveLength(1);
    expect(textosSemContraste('', '<i style="color:#FFEB3B">x</i>')).toHaveLength(1);
    expect(textosSemContraste('.doc .topo { background: #FFEB3B; color: #000000; }', '<i style="background:#FFEB3B;color:#000000">x</i>')).toEqual([]);
  });

  it.each(TEMAS_PDF.map((t) => t.id))('%s: nenhum texto abaixo de 4,5:1 no CSS do documento', (tema) => {
    const css = cssBase('#FFEB3B', tema);
    expect(css).not.toMatch(/(^|[;\s{])color:\s*#FFEB3B/i);
    expect(textosSemContraste(css)).toEqual([]);
  });

  it('MINIMALISTA e MARCANTE: o texto do cabeçalho segue a regra (texto escuro/da marca no limpo, textoSobre no preenchido)', () => {
    expect(cssBase('#FFEB3B', 'MINIMALISTA')).toMatch(/\.doc th \{ background: transparent; color: #333;/);
    expect(cssBase('#FFEB3B', 'MARCANTE')).toMatch(/\.doc \.topo \{ background: #FFEB3B; color: #000000;/);
    expect(cssBase('#C62828', 'MARCANTE')).toMatch(/\.doc \.topo \{ background: #C62828; color: #FFFFFF;/);
    expect(cssBase('#C62828', 'MARCANTE')).toMatch(/\.doc \.topo h1, \.doc \.topo \.pequeno \{ color: #FFFFFF; \}/);
  });
});
