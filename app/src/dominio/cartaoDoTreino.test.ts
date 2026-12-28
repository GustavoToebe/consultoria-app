import type { ExercicioPlano, Serie } from '../api/tipos';
import { contraste, PALETA_DE_IDENTIFICACAO } from '../tema/tokens';
import {
  numerosDoCartao,
  corDaBolinha,
  coresDoFundo,
  corLegivel,
  cortar,
  dimensoesDoCartao,
  exerciciosDoCartao,
  fraseDoNumero,
  fraseDosRecordes,
  larguraDoTexto,
  textoDoExercicio,
  fundoNaTela,
  fundosDisponiveis,
  nomeDoArquivoDoCartao,
  ordinal,
  recordesPorExercicio,
  subtituloDoCartao,
  textoParaCopiar,
  textoQueCabe,
  tituloDoCartao,
} from './cartaoDoTreino';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { seriesMarcadas, type RegistroDoVolume } from './treinoAoVivo';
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

  it('texto para copiar: treino, duração, volume, séries, cada exercício por tipo e recordes; sem recorde, sem a linha; nunca peso corporal', () => {
    const numeros = numerosDoCartao({ duracaoSegundos: 3120, volume: { valor: 1425, completo: true }, series: 12, unidade: 'kg' });
    const exercicios = [
      { nome: 'Cadeira flexora', tipos: [
        { codigo: 'WARM_UP', nome: 'Aquecimento', cor: 'CIANO' as const, quantidade: 1 },
        { codigo: 'FEEDER', nome: 'FS', cor: 'AZUL' as const, quantidade: 2 },
        { codigo: 'WORKING', nome: 'WS', cor: 'INDIGO' as const, quantidade: 3 },
      ] },
      { nome: 'Leg press', tipos: [{ codigo: 'WORKING', nome: 'WS', cor: 'INDIGO' as const, quantidade: 6 }] },
    ];
    expect(textoParaCopiar({ subtitulo: 'Pernas · 19/10', numeros, exercicios, recordes: '1 recorde: Leg press 200 kg × 10' })).toBe(
      'Treino concluído: Pernas · 19/10\nDuração: 52 min\nVolume: 1.425 kg\nSéries: 12\nCadeira flexora: 1 Aquecimento, 2 FS, 3 WS\nLeg press: 6 WS\n1 recorde: Leg press 200 kg × 10',
    );
    // D3 (21/12): o que não existe não entra (antes saía "Duração: —", "Volume: —" e "Séries: 0").
    const sem = textoParaCopiar({ subtitulo: 'Pernas · 19/10', numeros: numerosDoCartao({ duracaoSegundos: null, volume: null, series: 0, unidade: 'kg' }), exercicios: [], recordes: null });
    expect(sem).toBe('Treino concluído: Pernas · 19/10');
    expect(sem).not.toMatch(/peso/i);
  });

  it('números do cartão: só os que existem, sem "—" nem "0" (D3, 21/12)', () => {
    const todos = numerosDoCartao({ duracaoSegundos: 3120, volume: { valor: 2930, completo: true }, series: 6, unidade: 'kg' });
    expect(todos.map((n) => [n.rotulo, n.valor])).toEqual([['Duração', '52 min'], ['Volume', '2.930 kg'], ['Séries', '6']]);
    expect(todos.map((n) => n.falado)).toEqual(['Duração 52 minutos', 'volume 2.930 kg', '6 séries']);
    // Menos de 1 minuto, volume zero (só peso do corpo) e nenhuma série: saem.
    expect(numerosDoCartao({ duracaoSegundos: 59, volume: { valor: 0, completo: true }, series: 0, unidade: 'kg' })).toEqual([]);
    expect(numerosDoCartao({ duracaoSegundos: 60, volume: null, series: 0, unidade: 'kg' }).map((n) => n.valor)).toEqual(['1 min']);
    expect(numerosDoCartao({ duracaoSegundos: null, volume: null, series: 1, unidade: 'kg' }).map((n) => n.falado)).toEqual(['1 série']);
    for (const n of numerosDoCartao({ duracaoSegundos: 0, volume: null, series: 3, unidade: 'lb' })) expect(n.valor).not.toMatch(/^—$|^0$/);
  });

  it('fundos: "Com foto" só com foto, por último e nunca o inicial (a foto é privada); a escolha vale pelo id', () => {
    expect(fundosDisponiveis(false)).toEqual(['marca', 'escuro', 'claro']);
    expect(fundosDisponiveis(true)).toEqual(['marca', 'escuro', 'claro', 'foto']);
    expect(fundoNaTela(null, fundosDisponiveis(true))).toBe('marca');
    expect(fundoNaTela('foto', fundosDisponiveis(true))).toBe('foto');
    // A foto chega depois: a escolha do aluno não muda. A foto sai: volta à cor da marca.
    expect(fundoNaTela('claro', fundosDisponiveis(true))).toBe('claro');
    expect(fundoNaTela('foto', fundosDisponiveis(false))).toBe('marca');
  });

  it('transparente: só quando pedido, antes da foto, texto branco com contorno', () => {
    expect(fundosDisponiveis(true, true)).toEqual(['marca', 'escuro', 'claro', 'transparente', 'foto']);
    expect(fundoNaTela('transparente', fundosDisponiveis(false))).toBe('marca');
    expect(coresDoFundo('transparente', '#B91C1C')).toMatchObject({ texto: '#FFFFFF', suave: '#FFFFFF', contorno: '#111318' });
    expect(coresDoFundo('foto', '#B91C1C').contorno).toBeUndefined();
  });

  it('proporção: 1080 × 1920 (Stories) e 1080 × 1350 (feed), com o nome do arquivo de cada uma', () => {
    expect(dimensoesDoCartao('9:16')).toEqual({ largura: 1080, altura: 1920 });
    expect(dimensoesDoCartao('4:5')).toEqual({ largura: 1080, altura: 1350 });
    expect(nomeDoArquivoDoCartao('2026-10-19', '9:16')).toBe('treino-2026-10-19-stories.png');
    expect(nomeDoArquivoDoCartao('2026-10-19', '4:5')).toBe('treino-2026-10-19-feed.png');
  });

  it('"via Overtraining": ligado por padrão e no pacote antigo; some só com `false`', () => {
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: true })).toBe(true);
    expect(mostrarViaOvertraining({})).toBe(true);
    expect(mostrarViaOvertraining(null)).toBe(true);
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: false })).toBe(false);
  });

  it('cores dos fundos: texto em 4,5:1, inclusive com marca clara e cor inválida; dourado e vermelho ficam legíveis', () => {
    for (const marca of ['#B91C1C', '#FDE047', '#22C55E', 'invalida', null]) {
      for (const fundo of ['marca', 'escuro', 'claro'] as const) {
        const c = coresDoFundo(fundo, marca);
        expect(contraste(c.texto, c.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(c.suave, c.fundo)).toBeGreaterThanOrEqual(4.5);
        for (const cor of ['#F2C94C', '#FF6B73']) expect(contraste(corLegivel(cor, c.fundo, 4.5), c.fundo)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(corLegivel('#F2C94C', '#111318', 4.5)).toBe('#F2C94C');
  });

  it('texto em até duas linhas, inteiro e sem "…": o que não cabe diminui a fonte', () => {
    expect(textoQueCabe('Remada na máquina', 312, 13, 700)).toEqual({ linhas: ['Remada na máquina'], fonte: 13 });
    const longo = 'Elevação pélvica na máquina com pausa no topo e banda elástica nos joelhos';
    const duas = textoQueCabe(longo, 312, 13, 700);
    expect(duas.linhas).toHaveLength(2);
    for (const nome of [longo, `${longo} ${longo}`, 'Palavraenormesemespaco'.repeat(4)]) {
      const r = textoQueCabe(nome, 312, 13, 700);
      expect(r.linhas.length).toBeLessThanOrEqual(2);
      expect(r.linhas.join(' ')).toBe(nome);
      for (const l of r.linhas) expect(larguraDoTexto(l, r.fonte, 700)).toBeLessThanOrEqual(312);
    }
  });

  describe('lista de exercícios: séries feitas por tipo (rodada 2 do APK, 01/12)', () => {
    const cfg = CONFIGURACAO_PADRAO;
    const serie = (uid: string, tipo: string | null): Serie => ({
      uid, tipo, repsMin: 8, repsMax: 10, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null,
    });
    const exercicio = (uid: string, nome: string, tipos: (string | null)[]): ExercicioPlano => ({
      uid, exercicioId: null, nome, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg',
      series: tipos.map((t, i) => serie(`${uid}-s${i + 1}`, t)),
    });
    const registros = (feitas: string[]) => (uid: string): RegistroDoVolume | undefined =>
      (feitas.includes(uid) ? { carga: 40, repeticoes: 10, concluida: true, etapas: null } : undefined);
    // Cadeira flexora: WS antes do aquecimento no plano (a ordem é a do exercício, não a alfabética nem a da metodologia).
    const cadeira = exercicio('c', 'Cadeira flexora', ['WARM_UP', 'FEEDER', 'FEEDER', 'WORKING', 'WORKING', 'WORKING', 'BACK_OFF']);
    const todasDaCadeira = cadeira.series.map((s) => s.uid);

    it('conta só as séries marcadas, por tipo, na ordem do exercício; tipo sem série feita não aparece', () => {
      const [e] = exerciciosDoCartao([cadeira], registros(todasDaCadeira.slice(0, 6)), cfg);
      expect(e).toEqual({
        nome: 'Cadeira flexora',
        tipos: [
          { codigo: 'WARM_UP', nome: 'Aquecimento', cor: 'CIANO', quantidade: 1 },
          { codigo: 'FEEDER', nome: 'FS', cor: 'AZUL', quantidade: 2 },
          { codigo: 'WORKING', nome: 'WS', cor: 'INDIGO', quantidade: 3 },
        ],
      });
      const fora = exercicio('o', 'Ordem', ['WORKING', 'WARM_UP', 'WORKING']);
      expect(exerciciosDoCartao([fora], registros(['o-s1', 'o-s2', 'o-s3']), cfg)[0]!.tipos.map((t) => [t.nome, t.quantidade])).toEqual([['WS', 2], ['Aquecimento', 1]]);
    });

    it('"Fiz em parte": só o que foi marcado; exercício sem série feita sai; a soma bate com as séries marcadas de qualquer tipo', () => {
      const elevacao = exercicio('p', 'Elevação pélvica', ['WARM_UP', 'WORKING', 'WORKING', 'BACK_OFF']);
      const nada = exercicio('n', 'Sem nada feito', ['WORKING']);
      const feitas = registros([...todasDaCadeira, 'p-s1', 'p-s2']);
      const lista = exerciciosDoCartao([cadeira, nada, elevacao], feitas, cfg);
      expect(lista.map((e) => e.nome)).toEqual(['Cadeira flexora', 'Elevação pélvica']);
      expect(lista[1]!.tipos.map((t) => [t.nome, t.quantidade])).toEqual([['Aquecimento', 1], ['WS', 1]]);
      const soma = lista.flatMap((e) => e.tipos).reduce((n, t) => n + t.quantidade, 0);
      // A lista mostra o aquecimento e o feeder por tipo; o total "Séries" do cartão só conta as de trabalho (08/12).
      expect(soma).toBe(seriesMarcadas({ exercicios: [cadeira, nada, elevacao] }, feitas, cfg, 'TODAS'));
      expect(seriesMarcadas({ exercicios: [cadeira, nada, elevacao] }, feitas, cfg)).toBeLessThan(soma);
    });

    it('série com etapas conta como no total (alguma etapa feita); tipo fora da metodologia fica com o código e sem cor; sem tipo, "Série"', () => {
      const ex = exercicio('x', 'Esteira', [null, null, 'MEU_TIPO']);
      const registroDe = (uid: string): RegistroDoVolume | undefined => (uid === 'x-s1'
        ? { carga: null, repeticoes: null, concluida: false, etapas: [{ posicao: 1, repeticoes: null, carga: null, situacao: 'FEITA' }] }
        : { carga: null, repeticoes: null, concluida: true, etapas: null });
      const [e] = exerciciosDoCartao([ex], registroDe, cfg);
      expect(e!.tipos).toEqual([
        { codigo: '', nome: 'Série', cor: null, quantidade: 2 },
        { codigo: 'MEU_TIPO', nome: 'MEU_TIPO', cor: null, quantidade: 1 },
      ]);
      expect(textoDoExercicio(e!)).toBe('Esteira: 2 séries, 1 MEU_TIPO');
    });

    it('texto do exercício (leitor de tela e texto copiado) com os nomes da metodologia do plano', () => {
      const [e] = exerciciosDoCartao([cadeira], registros(todasDaCadeira.slice(0, 6)), cfg);
      expect(textoDoExercicio(e!)).toBe('Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS');
      // Metodologia com nomes próprios: o texto usa os dela.
      const propria = { ...cfg, tipos: cfg.tipos.map((t) => (t.codigo === 'FEEDER' ? { ...t, nome: 'Preparatória' } : t)) };
      expect(textoDoExercicio(exerciciosDoCartao([cadeira], registros(todasDaCadeira.slice(0, 3)), propria)[0]!)).toBe('Cadeira flexora: 1 Aquecimento, 2 Preparatória');
    });

    it('a cor que o treinador deu ao tipo (HEX) vai para o cartão no lugar da padrão', () => {
      const comCor = { ...cfg, tipos: cfg.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, cor: '#c2410c' } : t)) };
      const [e] = exerciciosDoCartao([cadeira], registros(todasDaCadeira.slice(0, 6)), comCor);
      expect(e!.tipos.map((t) => t.cor)).toEqual(['CIANO', 'AZUL', '#C2410C']);
    });

    it('bolinha com HEX: mantém o tom que já contrasta e ajusta o que some no fundo (3:1)', () => {
      const claro = coresDoFundo('claro', null);
      const escuro = coresDoFundo('escuro', null);
      expect(corDaBolinha('#C2410C', claro)).toBe('#C2410C');
      for (const fundo of [claro, escuro]) {
        for (const hex of ['#FFFF00', '#111111', '#7DD3FC'] as const) expect(contraste(corDaBolinha(hex, fundo), fundo.fundo)).toBeGreaterThanOrEqual(3);
      }
    });

    it('bolinha: a cor do tipo na variante do fundo (escura no "Escuro"); sem cor, a suave', () => {
      const escuro = coresDoFundo('escuro', null);
      expect(corDaBolinha('CIANO', escuro)).toBe(PALETA_DE_IDENTIFICACAO.escuro.CIANO);
      expect(corDaBolinha('CIANO', coresDoFundo('claro', null))).toBe(PALETA_DE_IDENTIFICACAO.claro.CIANO);
      expect(corDaBolinha(null, escuro)).toBe(escuro.suave);
      for (const chave of ['CIANO', 'AZUL', 'INDIGO', 'VIOLETA', 'MAGENTA'] as const) {
        expect(contraste(corDaBolinha(chave, escuro), escuro.fundo)).toBeGreaterThanOrEqual(3);
      }
    });
  });

  it('textos curtos', () => {
    expect(cortar('  Treino   de pernas  ', 30)).toBe('Treino de pernas');
    expect(cortar('Um nome de consultoria comprido demais', 20)).toBe('Um nome de consulto…');
    expect(subtituloDoCartao('Treino A', '2026-10-19')).toBe('Treino A · 19/10');
  });
});
