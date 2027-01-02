import type { Compromisso } from '../api/agendaTipos';
import type { Tarefa } from '../api/tipos';
import { compromissosDoPainel, montarResumo, tarefasDoPainel, tempoDaBarra, textosDaMusica } from './painelFlutuante';
import type { VisaoDoRelogio } from './relogio';

const HOJE = '2027-01-08';
const AGORA = Date.parse('2027-01-08T12:00:00-03:00');

const tarefa = (id: string, mais: Partial<Tarefa> = {}): Tarefa => ({
  id, titulo: `Título ${id}`, observacao: 'observação reservada', data: HOJE, hora: null, repeticao: 'NUNCA', diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0, ...mais,
});
const compromisso = (id: string, hora: string, mais: Partial<Compromisso> = {}): Compromisso => ({
  id, responsavelId: 'u1', responsavelNome: 'Equipe', inicio: `${HOJE}T${hora}:00-03:00`, fim: `${HOJE}T${hora}:59-03:00`, data: HOJE, hora, horaFim: hora,
  duracaoMinutos: 60, local: 'Sala 2', observacao: 'dor no joelho', cancelado: false, participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }],
  versao: 0, serieId: null, ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [], tipo: 'CONSULTA', ...mais,
});
const montar = (mais: Partial<Parameters<typeof montarResumo>[0]> = {}) => montarResumo({
  hoje: HOJE, agora: AGORA, aparencia: null, atualizadoEm: AGORA, semConexao: false, compromissos: null, tarefas: null,
  paraRevisar: null, naoLidas: null, interessados: null, ...mais,
});

describe('montarResumo', () => {
  it('leva só o que o painel mostra: nada de observação, local nem campos a mais', () => {
    const resumo = montar({
      compromissos: [compromisso('c1', '14:00')],
      tarefas: [tarefa('t1', { pessoa: { tipo: 'ALUNO', id: 'a1', nome: 'Ana Fictícia' } })],
    });
    const texto = JSON.stringify(resumo);
    for (const fora of ['observação', 'joelho', 'Sala 2', 'responsavel', '"a1"', 'Equipe']) expect(texto).not.toContain(fora);
    expect(resumo.compromissos).toEqual([{ id: 'c1', data: HOJE, hora: '14:00', titulo: 'Ana Fictícia', alunos: 1 }]);
    expect(resumo.tarefas).toEqual([{ id: 't1', titulo: 'Título t1', data: HOJE, hora: null, pessoa: { tipo: 'ALUNO', nome: 'Ana Fictícia' } }]);
  });

  it('próximos compromissos: sem os que passaram nem os cancelados, no máximo quatro, em ordem', () => {
    const resumo = montar({
      compromissos: [
        compromisso('depois', '18:00'), compromisso('passou', '08:00'), compromisso('cancelado', '13:00', { cancelado: true }),
        compromisso('c1', '14:00'), compromisso('c2', '15:00'), compromisso('c3', '16:00'), compromisso('c4', '17:00'),
      ],
    });
    expect(resumo.compromissos?.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('tarefas abertas na ordem da tela: atrasadas, hoje, depois, sem data; concluída fica de fora', () => {
    const resumo = montar({
      tarefas: [
        tarefa('semData', { data: null }), tarefa('depois', { data: '2027-01-09' }), tarefa('hoje'),
        tarefa('atrasada', { data: '2027-01-07' }), tarefa('feita', { concluidaEm: `${HOJE}T10:00:00Z` }),
      ],
    });
    expect(tarefasDoPainel(resumo, false).map((t) => [t.id, t.atrasada])).toEqual([['atrasada', true], ['hoje', false], ['depois', false], ['semData', false]]);
  });

  it('sem permissão fica nulo, e lista vazia continua vazia', () => {
    expect(montar().compromissos).toBeNull();
    expect(montar({ compromissos: [], tarefas: [] })).toMatchObject({ compromissos: [], tarefas: [] });
  });
});

describe('resumo guardado, lido outro dia', () => {
  it('a data conta a partir do dia de quem lê: ontem vira "ontem" e atrasada, e o compromisso que passou sai', () => {
    const guardado = montar({ compromissos: [compromisso('c1', '14:00')], tarefas: [tarefa('t1')] });
    const lido = { ...guardado, hoje: '2027-01-09' };
    expect(compromissosDoPainel(lido, false)).toEqual([]);
    expect(tarefasDoPainel(lido, false)[0]).toMatchObject({ legenda: 'ontem', atrasada: true });
    expect(compromissosDoPainel(guardado, false)[0].quando).toBe('14:00');
  });
});

describe('nomes escondidos', () => {
  const resumo = montar({
    compromissos: [compromisso('c1', '14:00'), compromisso('c2', '15:00', { participantes: [
      { id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }, { id: 'a2', nome: 'Bia Fictícia', situacao: 'AGENDADO' },
    ] })],
    tarefas: [
      tarefa('t1', { pessoa: { tipo: 'ALUNO', id: 'a1', nome: 'Ana Fictícia' } }),
      tarefa('t2', { pessoa: { tipo: 'INTERESSADO', id: 'i1', nome: 'Caio Fictício' } }),
    ],
  });

  it('troca nomes e títulos', () => {
    expect(compromissosDoPainel(resumo, true).map((c) => c.titulo)).toEqual(['Aluno', '2 alunos']);
    expect(tarefasDoPainel(resumo, true).map((t) => [t.titulo, t.legenda])).toEqual([['Tarefa', 'Aluno · hoje'], ['Tarefa', 'Interessado · hoje']]);
    expect(JSON.stringify([compromissosDoPainel(resumo, true), tarefasDoPainel(resumo, true)])).not.toMatch(/Fictíci|Título/);
  });

  it('à mostra, o que veio', () => {
    expect(compromissosDoPainel(resumo, false)[0].titulo).toBe('Ana Fictícia');
    expect(tarefasDoPainel(resumo, false)[0]).toMatchObject({ titulo: 'Título t1', legenda: 'Ana Fictícia · hoje' });
  });
});

describe('textosDaMusica', () => {
  it('programa antes do artista; o que não veio não deixa buraco', () => {
    expect(textosDaMusica({ titulo: 'Canção fictícia', artista: 'Banda Fictícia', programa: 'Spotify' })).toEqual({ titulo: 'Canção fictícia', legenda: 'Spotify · Banda Fictícia' });
    expect(textosDaMusica({ titulo: 'Vídeo fictício', artista: '', programa: 'Google Chrome' }).legenda).toBe('Google Chrome');
    expect(textosDaMusica({ titulo: '', artista: '', programa: '' })).toEqual({ titulo: 'Sem título', legenda: '' });
  });
});

describe('tempoDaBarra', () => {
  const vazio: VisaoDoRelogio = {
    hoje: HOJE, metaMinutos: 60, dias: {}, foco: null, temporizadores: [], alarmes: [], cronometro: { decorridoMs: 0, rodando: false, voltas: [] },
    tocando: [], perdidos: [], avisos: [], naoGuardado: false, ordem: 1,
  };
  const contagem = (restanteMs: number, rodando = true) => ({ totalMs: 600_000, restanteMs, rodando });
  const foco = { fase: 'FOCO' as const, contagem: contagem(100_000), minutos: 25, pausaMinutos: 5, tarefa: null };

  it('o foco vem antes do temporizador; sem foco, o temporizador que acaba primeiro', () => {
    const temporizadores = [
      { id: 'a', nome: 'Descanso', segundos: 600, contagem: contagem(300_000) },
      { id: 'b', nome: '', segundos: 180, contagem: contagem(60_000) },
      { id: 'c', nome: 'Parado', segundos: 60, contagem: contagem(1_000, false) },
    ];
    expect(tempoDaBarra({ ...vazio, foco, temporizadores }, false)).toMatchObject({ rotulo: 'Foco', contagem: foco.contagem });
    expect(tempoDaBarra({ ...vazio, temporizadores }, false)?.rotulo).toBe('3 min');
    expect(tempoDaBarra({ ...vazio, temporizadores: temporizadores.slice(0, 1) }, false)?.rotulo).toBe('Descanso');
    expect(tempoDaBarra({ ...vazio, temporizadores: temporizadores.slice(0, 1) }, true)?.rotulo).toBe('Temporizador');
  });

  it('nada rodando não mostra tempo', () => {
    expect(tempoDaBarra(vazio, false)).toBeNull();
    expect(tempoDaBarra(null, false)).toBeNull();
    expect(tempoDaBarra({ ...vazio, foco: { ...foco, fase: 'FIM_DO_FOCO' } }, false)).toBeNull();
  });
});
