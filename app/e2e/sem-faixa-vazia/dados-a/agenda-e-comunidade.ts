import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../../../src/api/agendaTipos';
import type { AulaDaComunidade, PaginaDoMural, PlaylistDaComunidade, PodResumo, PostDoMural } from '../../../src/api/comunidadeTipos';
import type { AlunoResumo, AtualizacaoDaLista } from '../../../src/api/tipos';
import { json, TREINADOR, type PedidoFalso, type RespostasApi } from '../../api-falsa';

/**
 * Agenda (Dia, Semana, Mês, Ano) e Comunidade (Vídeos, Mural › Avisos e Alunos) do teste-guarda "sem faixa vazia" (grupo A),
 * a partir de `tela-larga-agenda-comunidade-vitrine.spec.ts`. Relógio em segunda, 19/10/2026 (`fixarHoje`). Só dados fictícios.
 */
const HOJE = '2026-10-19';
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);
const horaDe = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(11, 16);
const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const NOMES_DA_AGENDA = ['Ana Fictícia', 'Bruno Exemplo', 'Carla Teste', 'Diego Modelo', 'Elisa Amostra', 'Fábio Demonstração'];
const ALUNOS: AlunoResumo[] = NOMES_DA_AGENDA.map((nome, i) => ({
  id: `a0000000-0000-4000-8000-00000000010${i + 1}`, nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null,
}));
const AGENDAS: AgendaPessoal[] = [
  { id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 },
  { id: 'g2', nome: 'Estudos', cor: 'VIOLETA', versao: 0 },
];

function compromisso(n: number, data: string, hora: string, aluno: AlunoResumo): Compromisso {
  const inicio = instante(data, hora);
  const fim = new Date(inicio.getTime() + 60 * 60_000);
  return {
    id: `k${n}`, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
    participantes: [{ id: aluno.id, nome: aluno.nome, situacao: 'AGENDADO' }], cancelado: false,
    serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
    inicio: inicio.toISOString(), fim: fim.toISOString(), data, hora, horaFim: horaDe(fim), duracaoMinutos: 60, local: 'Sala 2',
    observacao: null, versao: 0, lembretesMinutos: [30],
  };
}

/** Outubro cheio: 2 a 4 compromissos por dia útil, de 07:00 a 19:00. */
const COMPROMISSOS: Compromisso[] = (() => {
  const lista: Compromisso[] = [];
  const horas = ['07:00', '09:00', '11:00', '14:00', '16:00', '18:00'];
  for (let d = 0; d < 31; d++) {
    const data = somarDias('2026-10-01', d);
    const semana = new Date(`${data}T12:00:00Z`).getUTCDay();
    if (semana === 0) continue;
    const quantos = semana === 6 ? 1 : 2 + (d % 3);
    for (let i = 0; i < quantos; i++) lista.push(compromisso(lista.length, data, horas[(d + i * 2) % horas.length], ALUNOS[(d + i) % ALUNOS.length]));
  }
  return lista;
})();

function ocorrencia(id: string, agendaId: string, titulo: string, data: string, hora: string): OcorrenciaDeEvento {
  const inicio = instante(data, hora);
  const fim = new Date(inicio.getTime() + 60 * 60_000);
  return {
    eventoId: id, agendaId, dataOriginal: data, data, hora, horaFim: horaDe(fim), inicio: inicio.toISOString(), fim: fim.toISOString(),
    diaInteiro: false, titulo, local: null, descricao: null, recorrente: false, lembretesMinutos: [],
  };
}
const EVENTOS = [
  ocorrencia('e1', 'g1', 'Almoço', HOJE, '12:00'),
  ocorrencia('e2', 'g2', 'Curso online', '2026-10-21', '20:00'),
  ocorrencia('e3', 'g1', 'Dentista', '2026-10-23', '08:00'),
];
const ATUALIZACAO: AtualizacaoDaLista = {
  id: null as unknown as string, pastaId: 'c0000000-0000-4000-8000-000000000101', alunoId: ALUNOS[1].id,
  nomeAluno: ALUNOS[1].nome, dataAtualizacao: '2026-10-22', fase: 'ABERTA', diasParaData: 3, diasDeAtraso: 0, atrasoAte: null,
};
const entre = (p: PedidoFalso, data: string) => data >= (p.busca.get('de') ?? '') && data <= (p.busca.get('ate') ?? '');

export const API_DA_AGENDA: RespostasApi = {
  'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /atualizacoes': { corpo: [ATUALIZACAO] },
  'GET /agenda/compromissos': (p, route) => json(route, COMPROMISSOS.filter((c) => entre(p, c.data))),
  'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
  'GET /agenda/agendas': { corpo: AGENDAS },
  'GET /agenda/eventos': (p, route) => json(route, EVENTOS.filter((e) => entre(p, e.data))),
  'GET /agenda/resumo': (p, route) => {
    const dias = new Map<string, { data: string; compromissos: number; eventos: number }>();
    const dia = (d: string) => dias.get(d) ?? dias.set(d, { data: d, compromissos: 0, eventos: 0 }).get(d)!;
    for (const c of COMPROMISSOS) if (entre(p, c.data)) dia(c.data).compromissos += 1;
    for (const e of EVENTOS) if (entre(p, e.data)) dia(e.data).eventos += 1;
    return json(route, { dias: [...dias.values()].sort((a, b) => a.data.localeCompare(b.data)) });
  },
};

const AULA: AulaDaComunidade = {
  id: 'v1', titulo: 'Vídeo fictício', descricao: 'Descrição fictícia do vídeo.', videoUrl: 'https://exemplo.invalid/video', capaId: null,
  playlistId: 'p1', ordem: 0, publicada: true, criadaEm: '2026-10-19T12:00:00-03:00', totalComentarios: 0,
};
const PLAYLISTS: PlaylistDaComunidade[] = [
  { id: 'p1', nome: 'Técnica', ordem: 0, totalAulas: 12 },
  { id: 'p2', nome: 'Alimentação', ordem: 1, totalAulas: 4 },
  { id: 'p3', nome: 'Mobilidade', ordem: 2, totalAulas: 3 },
];
const AULAS: AulaDaComunidade[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ ...AULA, id: `t${i}`, titulo: `Técnica fictícia ${i + 1}`, playlistId: 'p1', ordem: i, totalComentarios: i })),
  ...Array.from({ length: 4 }, (_, i) => ({ ...AULA, id: `l${i}`, titulo: `Alimentação fictícia ${i + 1}`, playlistId: 'p2', ordem: i })),
  ...Array.from({ length: 3 }, (_, i) => ({ ...AULA, id: `m${i}`, titulo: `Mobilidade fictícia ${i + 1}`, playlistId: 'p3', ordem: i })),
  { ...AULA, id: 's0', titulo: 'Boas-vindas', playlistId: null, ordem: 0 },
];
const POST: PostDoMural = {
  id: 'x', autorId: 'u1', autorNome: 'Treinadora Teste', autorApelido: null, autorEhAluno: false, autorFotoUrl: null, texto: '',
  tipo: 'AVISO', videoUrl: null, capaId: null, enquete: null, fotos: [], respondida: false, fixado: false, criadoEm: '2026-10-18T09:00:00-03:00',
  reacoes: {}, minhasReacoes: [], totalComentarios: 0, podId: null, podNome: null,
};
const POSTS: PostDoMural[] = [
  { ...POST, id: 'm1', fixado: true, totalComentarios: 1, texto: 'Aviso fictício: a academia fecha mais cedo na sexta. Confiram o horário novo do treino em grupo e avisem quem faltou.' },
  {
    ...POST, id: 'm2', tipo: 'ENQUETE', texto: 'Qual horário fica melhor para o treino em grupo?', totalComentarios: 3,
    enquete: {
      variasRespostas: false, encerrada: false, encerraEm: '2026-10-28T23:59:00-03:00', meusVotos: [], participantes: 3,
      opcoes: [{ id: 'o1', texto: 'Manhã', votos: 2, votantesAmostra: [] }, { id: 'o2', texto: 'Noite', votos: 1, votantesAmostra: [] }],
    },
  },
  ...Array.from({ length: 8 }, (_, i): PostDoMural => ({ ...POST, id: `m${3 + i}`, texto: `Aviso fictício ${i + 1}: lembrete de enviar a atualização até domingo e de registrar as cargas.`, criadoEm: `2026-10-1${7 - (i % 7)}T09:00:00-03:00`, totalComentarios: i })),
  ...Array.from({ length: 10 }, (_, i): PostDoMural => ({
    ...POST, id: `a${i}`, tipo: (['CONVERSA', 'DUVIDA', 'RESULTADO'] as const)[i % 3], autorId: `u${i + 2}`, autorNome: `Aluno fictício ${String(i + 1).padStart(2, '0')}`, autorEhAluno: true,
    totalComentarios: i, texto: `Publicação fictícia ${i + 1}: treino de teste concluído, cargas registradas e a semana fechada com constância.`,
  })),
];
const PODS: PodResumo[] = [
  { id: 'd0000000-0000-4000-8000-0000000000a1', nome: 'Turma das 6h', membros: 5, temMenor: false, publicacoes: 0, criadoEm: '2026-10-10T12:00:00-03:00' },
  { id: 'd0000000-0000-4000-8000-0000000000a2', nome: 'Turma das 19h', membros: 8, temMenor: false, publicacoes: 2, criadoEm: '2026-10-11T12:00:00-03:00' },
];
const pagina = (content: PostDoMural[]): PaginaDoMural => ({ content, totalElements: content.length });

export const API_DA_COMUNIDADE: RespostasApi = {
  'GET /comunidade/pods': { corpo: PODS },
  'GET /comunidade/configuracao': { corpo: { alunosPublicam: true, alunosAnexamFotos: false } },
  'GET /comunidade/playlists': { corpo: PLAYLISTS },
  'GET /comunidade/aulas': { corpo: AULAS },
  'GET /comunidade/mural': (p, route) => {
    const tipos = p.busca.getAll('tipo');
    return json(route, pagina(p.busca.get('podId') ? [] : POSTS.filter((x) => !tipos.length || tipos.includes(x.tipo))));
  },
};
