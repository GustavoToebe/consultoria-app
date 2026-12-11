import {
  ITENS_POR_SECAO, lerMobilidadeDeTexto, modoDeTrazer, SECOES_MAXIMAS, secoesQueCabem, textoDoResumo, trazerMobilidadeParaOEditor,
} from './importarMobilidadeDeTexto';
import { mobilidadeValida, normalizarMobilidade, type SecaoMobilidade } from './mobilidade';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const ler = lerMobilidadeDeTexto;
/** Seções como [título, [[nome, prescrição], ...]]. */
const forma = (secoes: SecaoMobilidade[]) => secoes.map((s) => [s.titulo, s.itens.map((i) => [i.nome, i.prescricao])]);

const DOCS = `MOBILIDADE PRÉ-TREINO

Aquecimento
1. Gato-camelo – 2x10
2. Rotação torácica: 10 repetições cada lado
3. Respiração diafragmática

Mobilidade de quadril
- Alongamento de posterior 3x30s
- 90/90 de quadril 2x8 cada lado
https://youtu.be/exemploFict
- Agachamento cossaco - 2 séries de 6
Obs: sem dor, amplitude confortável`;

describe('lerMobilidadeDeTexto', () => {
  it('lê seções e itens do Google Docs: separadores "–", ":" e nenhum, numeração, item sem prescrição e títulos juntos', () => {
    const r = ler(DOCS);
    expect(forma(r.secoes)).toEqual([
      ['Mobilidade pré-treino · Aquecimento', [['Gato-camelo', '2x10'], ['Rotação torácica', '10 repetições cada lado'], ['Respiração diafragmática', '']]],
      ['Mobilidade de quadril', [['Alongamento de posterior', '3x30s'], ['90/90 de quadril', '2x8 cada lado'], ['Agachamento cossaco', '2 séries de 6']]],
    ]);
    expect(r.resumo).toEqual({ secoes: 2, itens: 6, comVideo: 1, semPrescricao: 1 });
    expect(r.secoes[1].itens[1].videoUrl).toBe('https://youtu.be/exemploFict');
    expect(r.secoes[1].itens[2].observacao).toBe('sem dor, amplitude confortável');
    expect(r.avisos).toEqual([]);
    expect(r.ignoradas).toEqual([]);
  });

  it('PDF com "Dia A" numerado, prescrição na linha de baixo, vídeo na mesma linha e cabeçalhos do documento', () => {
    const r = ler([
      'Aluna: Fulana Fictícia',
      'Página 1',
      '1) Dia A',
      'Exercício Séries Vídeo',
      'Mobilidade de tornozelo na parede',
      '3x12 cada lado',
      'Alongamento de panturrilha 2x30" https://www.youtube.com/watch?v=abcdefghijk',
      '2) Dia B:',
      'Ponte de glúteo (2x15)',
      '3',
    ].join('\n'));
    expect(forma(r.secoes)).toEqual([
      ['Dia A', [['Mobilidade de tornozelo na parede', '3x12 cada lado'], ['Alongamento de panturrilha', '2x30"']]],
      ['Dia B', [['Ponte de glúteo', '2x15']]],
    ]);
    expect(r.secoes[0].itens[1].videoUrl).toBe('https://www.youtube.com/watch?v=abcdefghijk');
    expect(r.ignoradas).toEqual(['Aluna: Fulana Fictícia', 'Página 1']);
  });

  it('itens antes do primeiro título ficam numa seção sem título (o editor mostra "Seção 1")', () => {
    const r = ler('Gato-camelo 2x10\nPrancha lateral - 3x20s cada lado\n\nAlongamentos\nPosterior 30s');
    expect(forma(r.secoes)).toEqual([
      ['', [['Gato-camelo', '2x10'], ['Prancha lateral', '3x20s cada lado']]],
      ['Alongamentos', [['Posterior', '30s']]],
    ]);
  });

  it('sem número, o texto depois do separador é a prescrição como escrita; sem separador, o item fica sem prescrição', () => {
    const r = ler('Aquecimento:\nRespiração em caixa - até relaxar\nLiberação com rolo');
    expect(forma(r.secoes)).toEqual([['Aquecimento', [['Respiração em caixa', 'até relaxar'], ['Liberação com rolo', '']]]]);
  });

  it('vídeo: só o https do YouTube entra; outro link fica de fora com aviso, e javascript: nem é lido como link', () => {
    const r = ler([
      'Gato-camelo 2x10',
      'Vídeo: https://exemplo.com/gato.mp4',
      'Rotação torácica 2x8',
      'http://youtube.com/watch?v=abcdefghijk',
      'Prancha 3x30s javascript:alert(1)',
    ].join('\n'));
    const itens = r.secoes[0].itens;
    expect(itens.map((i) => i.videoUrl)).toEqual(['', '', '']);
    expect(r.avisos).toEqual([
      '“Gato-camelo”: o link não é do YouTube (https) e ficou de fora; o vídeo do item aceita só YouTube.',
      '“Rotação torácica”: o link não é do YouTube (https) e ficou de fora; o vídeo do item aceita só YouTube.',
    ]);
    expect(itens[2].prescricao).toBe('3x30s javascript:alert(1)');
  });

  it('observação na mesma linha do item e prescrição solta sem item vão para o lugar certo', () => {
    const r = ler('3x10\nGato-camelo 2x10 obs: devagar\nDica: respire fundo');
    expect(r.secoes[0].itens[0]).toMatchObject({ nome: 'Gato-camelo', prescricao: '2x10', observacao: 'devagar respire fundo' });
    expect(r.ignoradas).toEqual(['3x10']);
  });

  it('título sem item embaixo não vira seção, e texto sem item não traz nada', () => {
    expect(forma(ler('Aquecimento\nGato-camelo 2x10\nAlongamentos').secoes)).toEqual([['Aquecimento', [['Gato-camelo', '2x10']]]]);
    const vazio = ler('AQUECIMENTO\n\nDia A');
    expect(vazio.secoes).toEqual([]);
    expect(vazio.resumo.itens).toBe(0);
  });

  it('respeita os limites da API: 40 itens por seção e 10 seções, com aviso', () => {
    const muitos = Array.from({ length: ITENS_POR_SECAO + 2 }, (_, i) => `Item fictício ${i + 1} - 2x10`).join('\n');
    const r = ler(`Aquecimento\n${muitos}`);
    expect(r.secoes[0].itens).toHaveLength(ITENS_POR_SECAO);
    expect(r.avisos).toEqual([`“Aquecimento” passou de ${ITENS_POR_SECAO} itens: os demais ficaram de fora.`]);

    const secoes = Array.from({ length: SECOES_MAXIMAS + 1 }, (_, i) => `Dia ${i + 1}\nGato-camelo 2x10`).join('\n');
    const s = ler(secoes);
    expect(s.secoes).toHaveLength(SECOES_MAXIMAS);
    expect(s.avisos).toEqual([`A mobilidade tem no máximo ${SECOES_MAXIMAS} seções: o que vinha depois ficou de fora.`]);
  });

  it('corta nome e prescrição longos no limite da API, com aviso', () => {
    const r = ler(`${'Alongamento '.repeat(12)}2x10 ${'cada lado '.repeat(14)}`);
    expect(r.secoes[0].itens[0].nome.length).toBeLessThanOrEqual(120);
    expect(r.secoes[0].itens[0].prescricao.length).toBeLessThanOrEqual(120);
    expect(r.avisos).toHaveLength(2);
  });
});

describe('trazer para o editor', () => {
  const lidas = () => ler('Dia A\nGato-camelo 2x10\nDia B\nPrancha 3x30s').secoes;

  it('plano novo (uma seção com um item em branco) é substituído, e o resultado pode ser salvo', () => {
    const novo = normalizarMobilidade(null);
    expect(modoDeTrazer(novo)).toBe('SUBSTITUIR');
    const depois = trazerMobilidadeParaOEditor({ ...novo, orientacoes: 'Antes do treino.' }, lidas());
    expect(depois.orientacoes).toBe('Antes do treino.');
    expect(depois.secoes.map((s) => s.titulo)).toEqual(['Dia A', 'Dia B']);
    expect(mobilidadeValida(depois)).toBe(true);
  });

  it('com item preenchido, as seções lidas entram no fim; o que passa de 10 seções fica de fora', () => {
    const atual = normalizarMobilidade({ secoes: [{ uid: 'a', titulo: 'Quadril', itens: [{ uid: 'b', nome: 'Lunge', prescricao: '2x10' }] }] });
    expect(modoDeTrazer(atual)).toBe('ADICIONAR');
    expect(trazerMobilidadeParaOEditor(atual, lidas()).secoes.map((s) => s.titulo)).toEqual(['Quadril', 'Dia A', 'Dia B']);

    const nove = { ...atual, secoes: Array.from({ length: 9 }, (_, i) => ({ ...atual.secoes[0], uid: `s${i}` })) };
    expect(secoesQueCabem(nove, 2)).toBe(1);
    expect(trazerMobilidadeParaOEditor(nove, lidas()).secoes).toHaveLength(SECOES_MAXIMAS);
  });

  it('resumo no singular e no plural', () => {
    expect(textoDoResumo({ secoes: 1, itens: 1 })).toBe('1 seção · 1 item');
    expect(textoDoResumo({ secoes: 2, itens: 5 })).toBe('2 seções · 5 itens');
  });
});
