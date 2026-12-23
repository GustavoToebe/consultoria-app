import type { Novidade } from './leitura';

/**
 * Novidades FICTÍCIAS dos testes de tela (e2e): o export do Playwright liga `EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`
 * (`playwright.config.ts`) e o app usa esta lista no lugar da gerada. Nenhum build de verdade liga a chave. Cobrem os casos
 * do e2e: destaques e não destaques, os três tipos, `para` com permissão, rascunho (não aparece no build de produção),
 * link, vídeo do YouTube com capítulos, vídeo fora do YouTube e as de público interno e aluno (não aparecem para o treinador).
 */
const base = { destaque: false, publico: 'treinador' as const, para: [] as string[], status: 'publicado' as const, link: null, video: null, capitulos: [], prs: [] };

/**
 * Volume da grade larga: 12 novidades de dezembro só para quem tem `CONTA_LER` (o acesso total do teste-guarda e os e2e da
 * grade em 2560 e 3440), para as 3 e 4 colunas e o item aberto terem vizinhos. Os outros e2e, sem essa permissão, veem só
 * as quatro publicadas de cima (as contagens deles não mudam).
 */
const AREAS_DO_VOLUME = ['Alunos', 'Treino', 'Dieta', 'Financeiro', 'Planos', 'Agenda'] as const;
const TIPOS_DO_VOLUME = ['melhoria', 'correcao', 'novidade'] as const;
const VOLUME: Novidade[] = Array.from({ length: 12 }, (_, i) => ({
  ...base, id: `nov-teste-volume-${String(i + 1).padStart(2, '0')}`, data: i < 6 ? '2026-12-02' : '2026-12-01', para: ['CONTA_LER'],
  titulo: `Ajuste fictício ${i + 1} da grade`, tipo: TIPOS_DO_VOLUME[i % 3], area: AREAS_DO_VOLUME[i % 6],
  resumo: i % 2 ? 'Resumo fictício curto.' : 'Resumo fictício mais longo, com texto que ocupa as duas linhas do cartão fechado em qualquer largura de coluna da grade.',
  corpo: 'Corpo fictício do ajuste.',
}));

export const NOVIDADES_FICTICIAS: readonly Novidade[] = [
  {
    ...base, id: 'nov-teste-agenda-nova', data: '2026-12-08', titulo: 'Agenda fictícia com lembretes', tipo: 'novidade', destaque: true, area: 'Agenda',
    link: '/treinador/agenda', video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    capitulos: [{ tempo: '0:00', segundos: 0, titulo: 'Começo fictício' }, { tempo: '1:05', segundos: 65, titulo: 'Lembretes fictícios' }],
    // Resumo e corpo com o volume de uma novidade real (o teste-guarda mede o item aberto com eles).
    resumo: 'Resumo fictício: a agenda agora avisa antes de cada compromisso, com lembretes no celular e no computador, e mostra no Início o que vem a seguir no dia.',
    corpo: 'Corpo fictício com **negrito** e um [link interno](/treinador/alunos). Os lembretes fictícios seguem o horário de Brasília e podem ser desligados em cada compromisso, sem mexer nos outros.\n\n- Primeiro passo fictício\n- Segundo passo fictício',
  },
  {
    ...base, id: 'nov-teste-financeiro-pix', data: '2026-12-05', titulo: 'Cobrança fictícia por Pix', tipo: 'novidade', destaque: true, area: 'Financeiro',
    para: ['FINANCEIRO_LER'], resumo: 'Resumo fictício só para quem vê o financeiro.', corpo: 'Corpo fictício do financeiro.',
  },
  {
    ...base, id: 'nov-teste-treino-rapido', data: '2026-12-03', titulo: 'Editor de treino fictício mais rápido', tipo: 'melhoria', area: 'Treino',
    video: 'https://videos.exemplo.test/aula-ficticia.mp4', capitulos: [{ tempo: '0:30', segundos: 30, titulo: 'Parte fictícia' }],
    resumo: 'Resumo fictício de uma melhoria no treino.', corpo: 'Corpo fictício da melhoria.',
  },
  ...VOLUME,
  {
    ...base, id: 'nov-teste-correcao-dieta', data: '2026-11-20', titulo: 'Correção fictícia na dieta', tipo: 'correcao', area: 'Dieta',
    resumo: 'Resumo fictício de uma correção na soma das calorias.', corpo: 'Corpo fictício da correção.',
  },
  {
    ...base, id: 'nov-teste-rascunho-secreto', data: '2026-12-09', titulo: 'Rascunho fictício que não aparece', tipo: 'novidade', destaque: true, area: 'Geral',
    status: 'rascunho', resumo: 'Rascunho fictício: só no desenvolvimento.', corpo: 'Corpo do rascunho fictício.',
  },
  {
    ...base, id: 'nov-teste-interna', data: '2026-12-08', titulo: 'Novidade interna fictícia', tipo: 'melhoria', destaque: true, area: 'Geral', publico: 'interno',
    resumo: 'Só da equipe do Overtraining.', corpo: 'Corpo interno fictício.',
  },
  {
    ...base, id: 'nov-teste-do-aluno', data: '2026-12-08', titulo: 'Novidade fictícia só do aluno', tipo: 'melhoria', area: 'Geral', publico: 'aluno',
    resumo: 'Só para o aluno.', corpo: 'Corpo fictício do aluno.',
  },
];
