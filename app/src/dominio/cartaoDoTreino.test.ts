import { contraste, misturar } from '../tema/tokens';
import {
  arranjoDoCartao,
  coresDoModelo,
  cortar,
  dimensoesDoCartao,
  FIM_DO_TOPO,
  fraseDoNumero,
  fraseDosRecordes,
  inicioDoTexto,
  linhasDaLista,
  modeloNaTela,
  modelosDisponiveis,
  nomeDoArquivoDoCartao,
  opacidadeEm,
  ordinal,
  paradasDoEscurecimento,
  recordesPorExercicio,
  subtituloDoCartao,
  textoParaCopiar,
  tituloDoCartao,
} from './cartaoDoTreino';
import { mostrarViaOvertraining } from './viaOvertraining';

describe('comemoração e cartão do treino (Engajamento 0.4, D10)', () => {
  it('número do treino: hoje é a posição (o primeiro diz "primeiro"); outra data, o total; sem total, nada', () => {
    expect(ordinal(5)).toBe('5º');
    expect(fraseDoNumero(5, '2026-10-19', '2026-10-19')).toBe('Esse é o seu 5º treino');
    expect(fraseDoNumero(1, '2026-10-19', '2026-10-19')).toBe('Esse é o seu primeiro treino');
    expect(fraseDoNumero(12, '2026-10-17', '2026-10-19')).toBe('Você já concluiu 12 treinos');
    expect(fraseDoNumero(1, '2026-10-17', '2026-10-19')).toBe('Você já concluiu 1 treino');
    expect(fraseDoNumero(null, '2026-10-19', '2026-10-19')).toBeNull();
    expect(fraseDoNumero(0, '2026-10-19', '2026-10-19')).toBeNull();
    expect(tituloDoCartao(12, '2026-10-19', '2026-10-19')).toBe('12º treino');
    expect(tituloDoCartao(1, '2026-10-19', '2026-10-19')).toBe('1º treino');
    expect(tituloDoCartao(12, '2026-10-18', '2026-10-19')).toBe('12 treinos concluídos');
    expect(tituloDoCartao(null, '2026-10-19', '2026-10-19')).toBe('Treino concluído');
  });

  it('recordes: um por exercício (maior carga, empate mais repetições), frase no singular e no plural, nenhum = nada', () => {
    const recordes = recordesPorExercicio([
      { nome: 'Mesa flexora', recordes: [
        { tipo: 'MAIS_REPETICOES', carga: 60, repeticoes: 12, valor: 12 },
        { tipo: 'MAIOR_CARGA', carga: 70, repeticoes: 9, valor: 70 },
        { tipo: 'MAIOR_VOLUME', carga: 70, repeticoes: 9, valor: 630 },
      ] },
      { nome: 'Supino', recordes: [] },
      { nome: 'Cadeira flexora', recordes: [{ tipo: 'MAIOR_CARGA', carga: 55, repeticoes: 8, valor: 55 }] },
    ]);
    expect(recordes).toEqual([{ nome: 'Mesa flexora', carga: 70, repeticoes: 9 }, { nome: 'Cadeira flexora', carga: 55, repeticoes: 8 }]);
    expect(fraseDosRecordes(recordes, 'kg')).toBe('2 recordes: Mesa flexora 70 kg × 9 · Cadeira flexora 55 kg × 8');
    expect(fraseDosRecordes(recordes.slice(1), 'kg')).toBe('1 recorde: Cadeira flexora 55 kg × 8');
    expect(fraseDosRecordes(recordes.slice(1), 'lb')).toBe('1 recorde: Cadeira flexora 121,3 lb × 8');
    expect(fraseDosRecordes([], 'kg')).toBeNull();
  });

  it('texto para copiar: treino, duração, volume, séries e recordes; sem recorde, sem a linha; nunca peso corporal', () => {
    const numeros = { duracao: '52 min', volume: '1.425 kg', series: 12 };
    expect(textoParaCopiar({ subtitulo: 'Pernas · 19/10', numeros, recordes: '1 recorde: Leg press 200 kg × 10' })).toBe(
      'Treino concluído: Pernas · 19/10\nDuração: 52 min\nVolume: 1.425 kg\nSéries: 12\n1 recorde: Leg press 200 kg × 10',
    );
    const sem = textoParaCopiar({ subtitulo: 'Pernas · 19/10', numeros: { duracao: '—', volume: '—', series: 0 }, recordes: null });
    expect(sem).toBe('Treino concluído: Pernas · 19/10\nDuração: —\nVolume: —\nSéries: 0');
    expect(sem).not.toMatch(/peso/i);
  });

  it('modelos: "Com foto" só com foto, por último e nunca o inicial (a foto é privada); a escolha vale pelo id', () => {
    expect(modelosDisponiveis(false)).toEqual(['marca', 'escuro', 'claro', 'lista']);
    expect(modelosDisponiveis(true)).toEqual(['marca', 'escuro', 'claro', 'lista', 'foto']);
    expect(modeloNaTela(null, modelosDisponiveis(true))).toBe('marca');
    expect(modeloNaTela(null, ['foto', 'escuro'])).toBe('escuro');
    expect(modeloNaTela('foto', modelosDisponiveis(true))).toBe('foto');
    // A foto chega depois: a escolha do aluno não muda.
    expect(modeloNaTela('claro', modelosDisponiveis(true))).toBe('claro');
    expect(modeloNaTela('foto', modelosDisponiveis(false))).toBe('marca');
  });

  it('proporção: 1080 × 1920 (Stories) e 1080 × 1350 (feed), com o nome do arquivo de cada uma', () => {
    expect(dimensoesDoCartao('9:16')).toEqual({ largura: 1080, altura: 1920 });
    expect(dimensoesDoCartao('4:5')).toEqual({ largura: 1080, altura: 1350 });
    expect(nomeDoArquivoDoCartao('2026-10-19', '9:16')).toBe('treino-2026-10-19-stories.png');
    expect(nomeDoArquivoDoCartao('2026-10-19', '4:5')).toBe('treino-2026-10-19-feed.png');
    // O bloco de baixo não invade a faixa de cima no feed, o mais baixo.
    expect(inicioDoTexto(1350)).toBeGreaterThan(FIM_DO_TOPO);
    expect(arranjoDoCartao(1350).via).toBeLessThan(1350);
  });

  it('"via Overtraining": ligado por padrão e no pacote antigo; some só com `false`', () => {
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: true })).toBe(true);
    expect(mostrarViaOvertraining({})).toBe(true);
    expect(mostrarViaOvertraining(null)).toBe(true);
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: false })).toBe(false);
  });

  it('foto: o escurecimento deixa texto branco em 4,5:1 até sobre foto toda branca, nas duas proporções', () => {
    for (const altura of [1920, 1350]) {
      const paradas = paradasDoEscurecimento(altura);
      const a = arranjoDoCartao(altura);
      // Faixa de cima (nome da consultoria) e bloco de baixo inteiro (rótulo até o "via Overtraining").
      const alturas = [0, 150, FIM_DO_TOPO, a.rotulo - 60, a.titulo, a.subtitulo, a.valores, a.rotulosDosValores, a.via, altura];
      for (const y of alturas) {
        const opacidade = opacidadeEm(paradas, y / altura);
        expect(opacidade).toBeGreaterThanOrEqual(0.6);
        expect(contraste('#FFFFFF', misturar('#FFFFFF', '#000000', opacidade))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('cores dos modelos: texto em 4,5:1 sobre o fundo, inclusive com marca clara e cor inválida', () => {
    for (const marca of ['#B91C1C', '#FDE047', '#22C55E', 'invalida', null]) {
      for (const modelo of ['marca', 'escuro', 'claro', 'lista'] as const) {
        const c = coresDoModelo(modelo, marca);
        expect(contraste(c.texto, c.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(c.suave, c.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(c.acento, c.fundo)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('lista de exercícios: cabe o que cabe; o resto vira "+ N exercícios"', () => {
    const exercicios = Array.from({ length: 20 }, (_, i) => ({ nome: `Exercício ${i + 1}`, series: 3 }));
    const stories = linhasDaLista(exercicios, 1920);
    const feed = linhasDaLista(exercicios, 1350);
    expect(stories.linhas[0]).toBe('3× Exercício 1');
    expect(stories.linhas.length).toBeGreaterThan(feed.linhas.length);
    expect(feed.resto).toBe(`+ ${20 - feed.linhas.length} exercícios`);
    expect(linhasDaLista(exercicios.slice(0, 2), 1350)).toEqual({ linhas: ['3× Exercício 1', '3× Exercício 2'], resto: null });
  });

  it('textos curtos', () => {
    expect(cortar('  Treino   de pernas  ', 30)).toBe('Treino de pernas');
    expect(cortar('Um nome de consultoria comprido demais', 20)).toBe('Um nome de consulto…');
    expect(subtituloDoCartao('Treino A', '2026-10-19')).toBe('Treino A · 19/10');
  });
});
