import type { ExercicioPlano, Serie } from '../api/tipos';
import { contraste, misturar, PALETA_DE_IDENTIFICACAO } from '../tema/tokens';
import {
  arranjoDoCartao,
  arranjoDosNumeros,
  numerosDoCartao,
  corDaBolinha,
  coresDoModelo,
  cortar,
  dimensoesDoCartao,
  exerciciosDoCartao,
  fimDoTopo,
  fraseDoNumero,
  fraseDosRecordes,
  inicioDoTexto,
  LADO_DA_LOGO,
  LARGURA_DO_CARTAO,
  larguraDoTexto,
  LISTA,
  linhasDaLista,
  MARGEM_DO_CARTAO,
  textoDoExercicio,
  type ExercicioDaLista,
  type TipoFeito,
  modeloNaTela,
  modelosDisponiveis,
  nomeDoArquivoDoCartao,
  opacidadeEm,
  ordinal,
  paradasDaFotoComLista,
  paradasDoEscurecimento,
  topoDoCartao,
  arranjoDaFotoComLista,
  recordesPorExercicio,
  subtituloDoCartao,
  textoParaCopiar,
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

  it('números do cartão: só os que existem, sem "—" nem "0" (D3, 21/12); o sozinho fica maior', () => {
    const todos = numerosDoCartao({ duracaoSegundos: 3120, volume: { valor: 2930, completo: true }, series: 6, unidade: 'kg' });
    expect(todos.map((n) => [n.rotulo, n.valor])).toEqual([['Duração', '52 min'], ['Volume', '2.930 kg'], ['Séries', '6']]);
    expect(todos.map((n) => n.falado)).toEqual(['Duração 52 minutos', 'volume 2.930 kg', '6 séries']);
    // Menos de 1 minuto, volume zero (só peso do corpo) e nenhuma série: saem.
    expect(numerosDoCartao({ duracaoSegundos: 59, volume: { valor: 0, completo: true }, series: 0, unidade: 'kg' })).toEqual([]);
    expect(numerosDoCartao({ duracaoSegundos: 60, volume: null, series: 0, unidade: 'kg' }).map((n) => n.valor)).toEqual(['1 min']);
    expect(numerosDoCartao({ duracaoSegundos: null, volume: null, series: 1, unidade: 'kg' }).map((n) => n.falado)).toEqual(['1 série']);
    for (const n of numerosDoCartao({ duracaoSegundos: 0, volume: null, series: 3, unidade: 'lb' })) expect(n.valor).not.toMatch(/^—$|^0$/);
    // Colunas iguais; um número só, maior.
    const tres = arranjoDosNumeros(todos, false);
    expect(tres.map((p) => p.x)).toEqual([80, 80 + 920 / 3, 80 + (2 * 920) / 3]);
    const um = arranjoDosNumeros(todos.slice(0, 1), false);
    expect(um).toEqual([{ x: 80, fonte: 120 }]);
    expect(um[0]!.fonte).toBeGreaterThan(Math.max(...tres.map((p) => p.fonte)));
    expect(arranjoDosNumeros(todos.slice(0, 1), true)[0]!.fonte).toBeGreaterThan(Math.max(...arranjoDosNumeros(todos, true).map((p) => p.fonte)));
  });

  it('título no centro (modelos sem foto nem lista): o meio não fica vazio, nas duas proporções', () => {
    for (const altura of [1920, 1350]) {
      const a = arranjoDoCartao(altura, true);
      const fundo = arranjoDoCartao(altura);
      // Os números e o "via" não sobem; o título vai ao centro do espaço entre a faixa de cima e os números.
      expect([a.valores, a.rotulosDosValores, a.via]).toEqual([fundo.valores, fundo.rotulosDosValores, fundo.via]);
      const acima = a.rotulo - 34 - fimDoTopo(altura);
      const abaixo = a.valores - 60 - (a.subtitulo + 12);
      expect(Math.abs(acima - abaixo)).toBeLessThanOrEqual(2);
      expect(Math.abs((a.titulo - 60) - altura / 2)).toBeLessThan(altura * 0.08);
      // Sem o centro (modelos com foto), o bloco fica onde estava, logo acima dos números.
      expect([fundo.rotulo, fundo.titulo, fundo.subtitulo]).toEqual([altura - 590, altura - 470, altura - 390]);
    }
  });

  it('"Lista" com poucos exercícios: a lista fica no meio da área, sem o vão embaixo (D3, 21/12)', () => {
    for (const altura of [1920, 1350]) {
      const area = arranjoDoCartao(altura).lista;
      const l = linhasDaLista([{ nome: 'Cadeira flexora', tipos: [] }], altura);
      const bloco = l.blocos[0]!;
      const acima = bloco.nome.y - area.topo;
      const abaixo = area.fim - bloco.fim;
      expect(Math.abs(acima - abaixo)).toBeLessThanOrEqual(80);
    }
  });

  it('modelos: "Com foto" só com foto, por último e nunca o inicial (a foto é privada); a escolha vale pelo id', () => {
    expect(modelosDisponiveis(false)).toEqual(['marca', 'escuro', 'claro', 'lista']);
    expect(modelosDisponiveis(true)).toEqual(['marca', 'escuro', 'claro', 'lista', 'fotoLista', 'foto']);
    expect(modelosDisponiveis(true, false)).toEqual(['marca', 'escuro', 'claro', 'lista', 'foto']);
    expect(modeloNaTela('fotoLista', modelosDisponiveis(false))).toBe('marca');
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
    expect(inicioDoTexto(1350)).toBeGreaterThan(fimDoTopo(1350));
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
      const alturas = [0, 150, fimDoTopo(altura), a.rotulo - 60, a.titulo, a.subtitulo, a.valores, a.rotulosDosValores, a.via, altura];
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

    const tipo = (nome: string, quantidade: number, cor: TipoFeito['cor'] = 'INDIGO'): TipoFeito => ({ codigo: nome, nome, cor, quantidade });
    const tres = [tipo('Aquecimento', 1, 'CIANO'), tipo('FS', 2, 'AZUL'), tipo('WS', 3)];
    const muitos = (n: number): ExercicioDaLista[] => Array.from({ length: n }, (_, i) => ({ nome: `Exercício ${i + 1}`, tipos: tres }));

    it('desenho: nome e, embaixo, "Aquec. 1×  FS 2×  WS 3×" com a cor do tipo; mesmo rótulo curto em todo o cartão', () => {
      const { blocos, resto } = linhasDaLista(muitos(2), 1920);
      expect(resto).toBeNull();
      expect(blocos[0]!.nome.texto).toBe('Exercício 1');
      expect(blocos[0]!.linhas).toHaveLength(1);
      expect(blocos[0]!.linhas[0]!.tipos.map((t) => [t.texto, t.cor])).toEqual([['Aquec. 1×', 'CIANO'], ['FS 2×', 'AZUL'], ['WS 3×', 'INDIGO']]);
      expect(blocos[0]!.linhas[0]!.y).toBeGreaterThan(blocos[0]!.nome.y);
      expect(blocos[1]!.nome.y).toBeGreaterThan(blocos[0]!.fim);
    });

    it('o que cabe: 7 exercícios no Stories e 3 no feed; com mais, "+ N exercícios" (N = os que não couberam)', () => {
      expect(linhasDaLista(muitos(7), 1920)).toMatchObject({ resto: null });
      expect(linhasDaLista(muitos(7), 1920).blocos).toHaveLength(7);
      const oito = linhasDaLista(muitos(8), 1920);
      expect([oito.blocos.length, oito.resto?.texto]).toEqual([6, '+ 2 exercícios']);
      expect(linhasDaLista(muitos(3), 1350)).toMatchObject({ resto: null });
      const feed4 = linhasDaLista(muitos(4), 1350);
      expect([feed4.blocos.length, feed4.resto?.texto]).toEqual([2, '+ 2 exercícios']);
      const feed20 = linhasDaLista(muitos(20), 1350);
      expect(feed20.resto?.texto).toBe(`+ ${20 - feed20.blocos.length} exercícios`);
    });

    it('nada passa da área da lista nem da margem: nome comprido cortado com "…", muitos tipos quebram entre um tipo e outro', () => {
      const tipos = ['Aquecimento geral', 'Aquecimento específico', 'Feeder set', 'Série de trabalho pesada', 'Back off', 'Top set', 'Rest pause final']
        .map((n, i) => tipo(n, i + 1));
      const comprido = 'Elevação pélvica na máquina com pausa no topo e banda elástica nos joelhos';
      for (const altura of [1920, 1350]) {
        const { lista } = arranjoDoCartao(altura);
        for (const n of [1, 4, 8, 20]) {
          const exercicios = Array.from({ length: n }, (_, i) => ({ nome: i % 2 ? comprido : `Ex ${i}`, tipos: i % 3 ? tres : tipos }));
          const { blocos, resto } = linhasDaLista(exercicios, altura);
          expect(blocos.length + (resto ? Number(resto.texto.match(/\d+/)![0]) : 0)).toBe(n);
          expect(blocos.length).toBeGreaterThanOrEqual(1);
          for (const b of blocos) {
            expect(b.fim).toBeLessThanOrEqual(lista.fim);
            expect(b.nome.y - LISTA.baseDoNome).toBeGreaterThanOrEqual(lista.topo);
            expect(larguraDoTexto(b.nome.texto, LISTA.fonteDoNome, true)).toBeLessThanOrEqual(LARGURA_DO_CARTAO - 2 * MARGEM_DO_CARTAO);
            for (const l of b.linhas) {
              const ultimo = l.tipos[l.tipos.length - 1]!;
              expect(ultimo.x + 2 * LISTA.raio + LISTA.vaoDaBolinha + larguraDoTexto(ultimo.texto, LISTA.fonteDoTipo)).toBeLessThanOrEqual(LARGURA_DO_CARTAO - MARGEM_DO_CARTAO);
            }
          }
          if (resto) expect(resto.y + LISTA.descida).toBeLessThanOrEqual(lista.fim);
          // A lista nunca encosta na faixa de cima nem no bloco de baixo.
          expect(lista.topo).toBeGreaterThan(topoDoCartao(altura) + LADO_DA_LOGO + 50);
          expect(lista.fim).toBeLessThanOrEqual(inicioDoTexto(altura));
        }
      }
      const { blocos } = linhasDaLista([{ nome: comprido, tipos }], 1920);
      expect(blocos[0]!.nome.texto).toMatch(/…$/);
      expect(blocos[0]!.linhas.length).toBeGreaterThan(1);
      // Os tipos de nome com o mesmo começo não viram "Aquec." os dois: saem inteiros.
      expect(blocos[0]!.linhas.flatMap((l) => l.tipos.map((t) => t.texto)).slice(0, 2)).toEqual(['Aquecimento geral 1×', 'Aquecimento específico 2×']);
    });

    it('"Foto com exercícios": ancorada embaixo, poucos exercícios deixam mais foto; 5 no Stories, 3 no feed e "+ N"; texto em 4,5:1 sobre foto branca', () => {
      for (const altura of [1920, 1350]) {
        const teto = altura === 1920 ? 5 : 3;
        let antes = altura;
        for (const n of [1, teto, teto + 1, 12]) {
          const a = arranjoDaFotoComLista(muitos(n), altura);
          const mostrados = a.lista.blocos.length;
          expect(mostrados + Number(a.lista.resto?.texto.match(/\d+/)![0] ?? 0)).toBe(n);
          if (n <= teto) expect(a.lista.resto).toBeNull();
          if (n <= teto) expect(a.inicioDosTextos).toBeLessThan(antes);
          antes = a.inicioDosTextos;
          // Sobra foto entre a barrinha de cima e os textos, e a lista não encosta nos números.
          expect(a.inicioDosTextos).toBeGreaterThan(fimDoTopo(altura) + 200);
          expect(a.lista.blocos[mostrados - 1]!.fim).toBeLessThan(a.valores - 60);
          expect(a.lista.blocos[0]!.nome.y).toBeGreaterThan(a.subtitulo + 40);
          const paradas = paradasDaFotoComLista(altura, a.inicioDosTextos);
          for (const y of [0, 190, fimDoTopo(altura), a.inicioDosTextos, a.titulo, a.subtitulo, a.valores, a.via, altura]) {
            expect(contraste('#FFFFFF', misturar('#FFFFFF', '#000000', opacidadeEm(paradas, y / altura)))).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
      expect(arranjoDaFotoComLista(muitos(6), 1920).lista.blocos).toHaveLength(5);
    });

    it('Stories: a logo começa abaixo do que o cabeçalho do Instagram cobre; no feed, na margem', () => {
      expect(topoDoCartao(1920)).toBeGreaterThanOrEqual(180);
      expect(topoDoCartao(1350)).toBe(MARGEM_DO_CARTAO);
    });

    it('a cor que o treinador deu ao tipo (HEX) vai para o cartão no lugar da padrão', () => {
      const comCor = { ...cfg, tipos: cfg.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, cor: '#c2410c' } : t)) };
      const [e] = exerciciosDoCartao([cadeira], registros(todasDaCadeira.slice(0, 6)), comCor);
      expect(e!.tipos.map((t) => t.cor)).toEqual(['CIANO', 'AZUL', '#C2410C']);
    });

    it('bolinha com HEX: mantém o tom que já contrasta e ajusta o que some no fundo (3:1)', () => {
      const claro = coresDoModelo('claro', null);
      const escuro = coresDoModelo('lista', null);
      expect(corDaBolinha('#C2410C', claro)).toBe('#C2410C');
      for (const fundo of [claro, escuro]) {
        for (const hex of ['#FFFF00', '#111111', '#7DD3FC'] as const) expect(contraste(corDaBolinha(hex, fundo), fundo.fundo)).toBeGreaterThanOrEqual(3);
      }
    });

    it('bolinha: a cor do tipo na variante do fundo (escura no "Lista"); sem cor, a suave', () => {
      const escuro = coresDoModelo('lista', null);
      expect(corDaBolinha('CIANO', escuro)).toBe(PALETA_DE_IDENTIFICACAO.escuro.CIANO);
      expect(corDaBolinha('CIANO', coresDoModelo('claro', null))).toBe(PALETA_DE_IDENTIFICACAO.claro.CIANO);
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
