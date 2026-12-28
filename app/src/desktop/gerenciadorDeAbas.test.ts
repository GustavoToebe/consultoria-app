import { cacheImagensDesktop } from './cacheImagensDesktop';
import {
  abaAnterior,
  abrirDivisaoDesktop,
  abrirNovaAba,
  alternarFixarAba,
  alternarOrientacaoDivisao,
  aplicarHibernacaoInteligente,
  atualizarScrollDaAba,
  avancarNaAbaAtiva,
  calcularLimiteAbasAtivas,
  capturarContextoDomAba,
  criarEstadoAbasInicial,
  duplicarAba,
  fecharAba,
  fecharAbasADireita,
  fecharDivisaoDesktop,
  fecharOutrasAbas,
  limparRecursosDaAba,
  marcarAbaSuja,
  navegarNaAbaAtiva,
  obterTelemetriaDesempenhoAbas,
  proximaAba,
  reabrirUltimaAbaFechada,
  registrarLatenciaTrocaAba,
  registrarLimpezaDaAba,
  reordenarAbas,
  restaurarContextoDomAba,
  rotuloEIconeDaRota,
  selecionarAba,
  selecionarAbaPorIndice,
  trocarLadosDivisao,
  voltarNaAbaAtiva,
} from './gerenciadorDeAbas';

describe('desktop/gerenciadorDeAbas', () => {
  it('infere rótulo limpo e ícone por rota sem expor dados sensíveis', () => {
    expect(rotuloEIconeDaRota('/treinador')).toEqual({ titulo: 'Início', icone: 'inicio' });
    expect(rotuloEIconeDaRota('/treinador/alunos')).toEqual({ titulo: 'Alunos', icone: 'alunos' });
    expect(rotuloEIconeDaRota('/treinador/alunos/123')).toEqual({ titulo: 'Ficha do aluno', icone: 'ficha' });
    expect(rotuloEIconeDaRota('/treinador/agenda')).toEqual({ titulo: 'Agenda', icone: 'agenda' });
    expect(rotuloEIconeDaRota('/treinador/treinos/abc')).toEqual({ titulo: 'Editor de Treino', icone: 'treino' });
    expect(rotuloEIconeDaRota('/treinador/dietas/def')).toEqual({ titulo: 'Editor de Dieta', icone: 'dieta' });
    expect(rotuloEIconeDaRota('/treinador/biblioteca')).toEqual({ titulo: 'Biblioteca', icone: 'biblioteca' });
    expect(rotuloEIconeDaRota('/treinador/financeiro')).toEqual({ titulo: 'Financeiro', icone: 'financeiro' });
    expect(rotuloEIconeDaRota('/treinador/comunidade')).toEqual({ titulo: 'Comunidade', icone: 'comunidade' });
  });

  it('cria estado inicial, abre novas abas, fecha e reabre com Ctrl+Shift+T', () => {
    let estado = criarEstadoAbasInicial('/treinador');
    expect(estado.abas).toHaveLength(1);
    expect(estado.abas[0].titulo).toBe('Início');

    estado = abrirNovaAba(estado, '/treinador/alunos');
    estado = abrirNovaAba(estado, '/treinador/agenda');
    expect(estado.abas).toHaveLength(3);
    expect(estado.abas[2].titulo).toBe('Agenda');
    expect(estado.abaAtivaId).toBe(estado.abas[2].id);

    const idAgenda = estado.abas[2].id;
    estado = fecharAba(estado, idAgenda);
    expect(estado.abas).toHaveLength(2);
    expect(estado.abasFechadas).toHaveLength(1);
    expect(estado.abasFechadas[0].rota).toBe('/treinador/agenda');
    expect(estado.abaAtivaId).toBe(estado.abas[1].id);

    // Reabrir (Ctrl+Shift+T)
    estado = reabrirUltimaAbaFechada(estado);
    expect(estado.abas).toHaveLength(3);
    expect(estado.abas[2].rota).toBe('/treinador/agenda');
    expect(estado.abasFechadas).toHaveLength(0);
  });

  it('duplica, fixa/desafixa, fecha outras e fecha abas à direita respeitando fixadas', () => {
    let estado = criarEstadoAbasInicial('/treinador');
    estado = abrirNovaAba(estado, '/treinador/alunos');
    estado = abrirNovaAba(estado, '/treinador/agenda');
    estado = abrirNovaAba(estado, '/treinador/financeiro');

    // Duplicar Alunos
    const idAlunos = estado.abas[1].id;
    estado = duplicarAba(estado, idAlunos);
    expect(estado.abas).toHaveLength(5);
    expect(estado.abas[2].rota).toBe('/treinador/alunos');

    // Fixar Agenda -> vai para o início
    const idAgenda = estado.abas.find((a) => a.rota === '/treinador/agenda')!.id;
    estado = alternarFixarAba(estado, idAgenda);
    expect(estado.abas[0].id).toBe(idAgenda);
    expect(estado.abas[0].fixada).toBe(true);

    // Aba fixada não fecha por padrão
    const antes = estado.abas.length;
    estado = fecharAba(estado, idAgenda);
    expect(estado.abas).toHaveLength(antes);

    // Fechar abas à direita da segunda aba (índice 1)
    const idSegunda = estado.abas[1].id;
    estado = fecharAbasADireita(estado, idSegunda);
    expect(estado.abas).toHaveLength(2);
    expect(estado.abas[0].id).toBe(idAgenda);
    expect(estado.abas[1].id).toBe(idSegunda);

    // Abrir mais duas e fechar outras mantendo a última (mantém também a fixada!)
    estado = abrirNovaAba(estado, '/treinador/biblioteca');
    estado = abrirNovaAba(estado, '/treinador/comunidade');
    const idComunidade = estado.abas[estado.abas.length - 1].id;
    estado = fecharOutrasAbas(estado, idComunidade);
    expect(estado.abas.map((a) => a.rota)).toEqual(['/treinador/agenda', '/treinador/comunidade']);
  });

  it('reordena abas e navega com Ctrl+1..9, Ctrl+Tab e Ctrl+Shift+Tab', () => {
    let estado = criarEstadoAbasInicial('/treinador');
    estado = abrirNovaAba(estado, '/treinador/alunos');
    estado = abrirNovaAba(estado, '/treinador/agenda');
    estado = abrirNovaAba(estado, '/treinador/financeiro');

    // Reordenar índice 3 (Financeiro) para índice 1
    estado = reordenarAbas(estado, 3, 1);
    expect(estado.abas.map((a) => a.titulo)).toEqual(['Início', 'Financeiro', 'Alunos', 'Agenda']);

    // Ctrl+1..9 (Ctrl+9 sempre vai para última)
    estado = selecionarAbaPorIndice(estado, 1);
    expect(estado.abaAtivaId).toBe(estado.abas[0].id);
    estado = selecionarAbaPorIndice(estado, 3);
    expect(estado.abaAtivaId).toBe(estado.abas[2].id);
    estado = selecionarAbaPorIndice(estado, 9);
    expect(estado.abaAtivaId).toBe(estado.abas[3].id);

    // Ctrl+Tab (cicla para índice 0)
    estado = proximaAba(estado);
    expect(estado.abaAtivaId).toBe(estado.abas[0].id);

    // Ctrl+Shift+Tab (cicla para última)
    estado = abaAnterior(estado);
    expect(estado.abaAtivaId).toBe(estado.abas[3].id);
  });

  it('mantém histórico voltar e avançar independente na aba ativa', () => {
    let estado = criarEstadoAbasInicial('/treinador');
    estado = navegarNaAbaAtiva(estado, '/treinador/alunos');
    estado = navegarNaAbaAtiva(estado, '/treinador/alunos/42');

    expect(estado.abas[0].historico).toEqual([
      '/treinador',
      '/treinador/alunos',
      '/treinador/alunos/42',
    ]);
    expect(estado.abas[0].indiceHistorico).toBe(2);

    estado = voltarNaAbaAtiva(estado);
    expect(estado.abas[0].rota).toBe('/treinador/alunos');
    expect(estado.abas[0].indiceHistorico).toBe(1);

    estado = voltarNaAbaAtiva(estado);
    expect(estado.abas[0].rota).toBe('/treinador');
    expect(estado.abas[0].indiceHistorico).toBe(0);

    estado = avancarNaAbaAtiva(estado);
    expect(estado.abas[0].rota).toBe('/treinador/alunos');
    expect(estado.abas[0].indiceHistorico).toBe(1);
  });

  it('hibernação inteligente com 1, 5, 10 e 20 abas preserva dados, scroll, histórico e nunca hiberna aba ativa ou suja', () => {
    // 1 aba: nenhuma hibernada
    const e1 = aplicarHibernacaoInteligente(criarEstadoAbasInicial('/treinador'), 6);
    expect(e1.abas.filter((a) => a.hibernada)).toHaveLength(0);

    // 5 abas: nenhuma hibernada (<= 6)
    let e5 = criarEstadoAbasInicial('/treinador');
    for (let i = 1; i < 5; i += 1) {
      e5 = abrirNovaAba(e5, `/treinador/alunos/${i}`, { agora: 1000 + i * 10 });
    }
    e5 = aplicarHibernacaoInteligente(e5, 6);
    expect(e5.abas.filter((a) => a.hibernada)).toHaveLength(0);

    // 10 abas (com aba 1 tendo histórico, scrollY e alterações não salvas)
    let e10 = criarEstadoAbasInicial('/treinador');
    e10 = navegarNaAbaAtiva(e10, '/treinador/treinos/101', { agora: 100 });
    e10 = atualizarScrollDaAba(e10, e10.abas[0].id, 420);
    e10 = marcarAbaSuja(e10, e10.abas[0].id, true);
    const idSuja = e10.abas[0].id;

    for (let i = 1; i < 10; i += 1) {
      e10 = abrirNovaAba(e10, `/treinador/alunos/${i}`, { agora: 1000 + i * 100 });
      e10 = atualizarScrollDaAba(e10, e10.abaAtivaId, i * 50);
    }
    e10 = aplicarHibernacaoInteligente(e10, 6);

    const ativas10 = e10.abas.filter((a) => !a.hibernada);
    const hibernadas10 = e10.abas.filter((a) => a.hibernada);
    expect(ativas10).toHaveLength(6);
    expect(hibernadas10).toHaveLength(4);
    // Aba suja não foi hibernada
    expect(e10.abas.find((a) => a.id === idSuja)?.hibernada).toBe(false);
    // Aba ativa não foi hibernada
    expect(e10.abas.find((a) => a.id === e10.abaAtivaId)?.hibernada).toBe(false);
    // Dados das hibernadas permanecem intactos
    for (const h of hibernadas10) {
      expect(h.rota).toMatch(/^\/treinador\/alunos\/\d+$/);
      expect(h.scrollY).toBeGreaterThan(0);
      expect(h.historico.length).toBeGreaterThanOrEqual(1);
    }

    // Ao selecionar uma hibernada, ela acorda instantaneamente mantendo scrollY e histórico
    const alvoHibernada = hibernadas10[0];
    const acordada = selecionarAba(e10, alvoHibernada.id, 99999);
    const restaurada = acordada.abas.find((a) => a.id === alvoHibernada.id)!;
    expect(restaurada.hibernada).toBe(false);
    expect(restaurada.scrollY).toBe(alvoHibernada.scrollY);
    expect(restaurada.historico).toEqual(alvoHibernada.historico);

    // 20 abas: no máximo 6 ativas (14 hibernadas)
    let e20 = criarEstadoAbasInicial('/treinador');
    for (let i = 1; i < 20; i += 1) {
      e20 = abrirNovaAba(e20, `/treinador/alunos/${i}`, { agora: 2000 + i * 10 });
    }
    e20 = aplicarHibernacaoInteligente(e20, 6);
    expect(e20.abas.filter((a) => !a.hibernada)).toHaveLength(6);
    expect(e20.abas.filter((a) => a.hibernada)).toHaveLength(14);
  });

  it('controla visualização dividida (abrir, alternar orientação, trocar lados e fechar)', () => {
    let estado = criarEstadoAbasInicial('/treinador/alunos');
    estado = abrirDivisaoDesktop(estado, '/treinador/agenda');
    expect(estado.divisao.ativa).toBe(true);
    expect(estado.divisao.orientacao).toBe('horizontal');
    expect(estado.divisao.rotaSecundaria).toBe('/treinador/agenda');
    expect(estado.divisao.tituloSecundario).toBe('Agenda');

    estado = alternarOrientacaoDivisao(estado);
    expect(estado.divisao.orientacao).toBe('vertical');

    estado = trocarLadosDivisao(estado);
    expect(estado.abas[0].rota).toBe('/treinador/agenda');
    expect(estado.divisao.rotaSecundaria).toBe('/treinador/alunos');

    estado = fecharDivisaoDesktop(estado);
    expect(estado.divisao.ativa).toBe(false);
    expect(estado.divisao.rotaSecundaria).toBeNull();
  });

  it('calcularLimiteAbasAtivas adapta limite conforme memória do dispositivo (4 GB / 8 GB / 16 GB)', () => {
    expect(calcularLimiteAbasAtivas(2)).toBe(4);
    expect(calcularLimiteAbasAtivas(4)).toBe(4);
    expect(calcularLimiteAbasAtivas(8)).toBe(6);
    expect(calcularLimiteAbasAtivas(16)).toBe(10);
    expect(calcularLimiteAbasAtivas(32)).toBe(10);
  });

  it('com 20 abas abertas nunca hiberna aba ativa, fixadas nem sujas', () => {
    let estado = criarEstadoAbasInicial('/treinador');
    const idFixada1 = estado.abas[0].id;
    estado = alternarFixarAba(estado, idFixada1);

    estado = abrirNovaAba(estado, '/treinador/treinos/1', { agora: 100 });
    const idSuja1 = estado.abaAtivaId;
    estado = marcarAbaSuja(estado, idSuja1, true);

    estado = abrirNovaAba(estado, '/treinador/dietas/2', { agora: 200 });
    const idFixada2 = estado.abaAtivaId;
    estado = alternarFixarAba(estado, idFixada2);

    estado = abrirNovaAba(estado, '/treinador/alunos/3', { agora: 300 });
    const idSuja2 = estado.abaAtivaId;
    estado = marcarAbaSuja(estado, idSuja2, true);

    for (let i = 4; i < 20; i += 1) {
      estado = abrirNovaAba(estado, `/treinador/alunos/${i}`, { agora: 1000 + i * 50 });
    }
    expect(estado.abas).toHaveLength(20);

    // Mesmo com limite apertado (4 GB -> 4 abas), nenhuma protegida hiberna!
    const hibernado = aplicarHibernacaoInteligente(estado, calcularLimiteAbasAtivas(4));
    expect(hibernado.abas.find((a) => a.id === hibernado.abaAtivaId)?.hibernada).toBe(false);
    expect(hibernado.abas.find((a) => a.id === idFixada1)?.hibernada).toBe(false);
    expect(hibernado.abas.find((a) => a.id === idFixada2)?.hibernada).toBe(false);
    expect(hibernado.abas.find((a) => a.id === idSuja1)?.hibernada).toBe(false);
    expect(hibernado.abas.find((a) => a.id === idSuja2)?.hibernada).toBe(false);
    // As demais 15 abas não protegidas devem estar hibernadas.
    expect(hibernado.abas.filter((a) => a.hibernada)).toHaveLength(15);
  });

  it('limpa recursos (cacheImagensDesktop e listeners) ao fechar e ao hibernar abas', () => {
    const originalRevoke = URL.revokeObjectURL;
    const mockRevoke = jest.fn();
    URL.revokeObjectURL = mockRevoke;

    try {
      cacheImagensDesktop.limparTudo();
      let estado = criarEstadoAbasInicial('/treinador');
      const idAbaAntiga = estado.abas[0].id;
      const listenerAntiga = jest.fn();
      registrarLimpezaDaAba(idAbaAntiga, listenerAntiga);
      cacheImagensDesktop.guardar('img-antiga', 'blob:antiga', 2048, { abaId: idAbaAntiga });

      estado = abrirNovaAba(estado, '/treinador/alunos', { agora: 2000 });
      const idAbaFechar = estado.abaAtivaId;
      const listenerFechar = jest.fn();
      registrarLimpezaDaAba(idAbaFechar, listenerFechar);
      cacheImagensDesktop.guardar('img-fechar', 'blob:fechar', 1024, { abaId: idAbaFechar });

      // Fechar aba libera imediatamente suas imagens e listeners
      estado = fecharAba(estado, idAbaFechar);
      expect(listenerFechar).toHaveBeenCalledTimes(1);
      expect(mockRevoke).toHaveBeenCalledWith('blob:fechar');
      expect(cacheImagensDesktop.obter('img-fechar')).toBeUndefined();

      // Abrir mais 5 abas com timestamps mais recentes e hibernar com limite 4 -> aba antiga hiberna e libera recursos
      const baseTempo = Date.now() + 10_000;
      for (let i = 1; i <= 5; i += 1) {
        estado = abrirNovaAba(estado, `/treinador/alunos/${i}`, { agora: baseTempo + i * 100 });
      }
      estado = aplicarHibernacaoInteligente(estado, 4);
      expect(estado.abas.find((a) => a.id === idAbaAntiga)?.hibernada).toBe(true);
      expect(listenerAntiga).toHaveBeenCalledTimes(1);
      expect(mockRevoke).toHaveBeenCalledWith('blob:antiga');
      expect(cacheImagensDesktop.obter('img-antiga')).toBeUndefined();

      // Chamada direta a limparRecursosDaAba retorna zeros quando já foi limpa
      expect(limparRecursosDaAba(idAbaAntiga)).toEqual({
        imagensLiberadas: 0,
        listenersExecutados: 0,
      });
    } finally {
      cacheImagensDesktop.limparTudo();
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('captura e restaura snapshot de rolagem/foco e registra latência de troca de aba', () => {
    const globalObj = globalThis as Record<string, unknown>;
    const originalWindow = globalObj.window;
    const originalDocument = globalObj.document;

    const scrollTo = jest.fn();
    const focus = jest.fn();
    const setSelectionRange = jest.fn();
    const container = {
      id: 'lista-alunos',
      scrollTop: 320,
      scrollLeft: 0,
      getAttribute: () => null,
    };
    const campo = {
      id: 'campo-busca',
      tagName: 'INPUT',
      selectionStart: 2,
      selectionEnd: 5,
      getAttribute: () => null,
      focus,
      setSelectionRange,
    };

    globalObj.window = { scrollY: 180, scrollX: 0, scrollTo };
    globalObj.document = {
      body: {},
      documentElement: {},
      activeElement: campo,
      querySelectorAll: () => [container],
      querySelector: (sel: string) => {
        if (sel === '[id="lista-alunos"]') return container;
        if (sel === '[id="campo-busca"]') return campo;
        return null;
      },
    };

    try {
      const snapshot = capturarContextoDomAba();
      expect(snapshot.scrollY).toBe(180);
      expect(snapshot.containers).toEqual([
        { seletor: '[id="lista-alunos"]', scrollTop: 320, scrollLeft: 0 },
      ]);
      expect(snapshot.foco).toEqual({
        seletor: '[id="campo-busca"]',
        selectionStart: 2,
        selectionEnd: 5,
      });

      container.scrollTop = 0;
      restaurarContextoDomAba(snapshot);
      expect(scrollTo).toHaveBeenCalledWith(0, 180);
      expect(container.scrollTop).toBe(320);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(setSelectionRange).toHaveBeenCalledWith(2, 5);

      registrarLatenciaTrocaAba(4.567);
      const telemetria = obterTelemetriaDesempenhoAbas();
      expect(telemetria.ultimaTrocaAbaMs).toBe(4.57);
      expect(telemetria.totalTrocasAba).toBeGreaterThanOrEqual(1);
    } finally {
      globalObj.window = originalWindow;
      globalObj.document = originalDocument;
    }
  });
});
