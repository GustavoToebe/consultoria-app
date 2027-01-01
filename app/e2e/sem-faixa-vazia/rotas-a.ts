import type { Page } from '@playwright/test';

import { fixarHoje } from '../aluno';
import { TREINADOR } from '../api-falsa';
import { ACESSO_TOTAL } from './base';
import { API_DA_AGENDA, API_DA_COMUNIDADE, NOMES_DA_AGENDA } from './dados-a/agenda-e-comunidade';
import { API_DA_BIBLIOTECA, prepararBiblioteca } from './dados-a/biblioteca';
import { API_DA_CONTA } from './dados-a/conta';
import { apiDaFicha, ID_DA_FICHA } from './dados-a/ficha';
import { GOOGLE_COM_MUDANCAS, GOOGLE_CONECTADO, GOOGLE_DESCONECTADO } from './dados-a/google-agenda';
import { API_DA_RESERVA, API_DO_RELATORIO } from './dados-a/relatorio-e-reserva';
import { API_INICIO_E_ALUNOS, NOMES, TAGS } from './dados-a/inicio-e-alunos';
import { API_DA_REVISAO, ID_DA_REVISAO } from './dados-a/revisao';
import { API_DO_SEM_REGISTRO, API_DO_SEM_REGISTRO_VAZIO } from './dados-a/sem-registro';
import { API_DO_REGISTRO, API_DOS_TREINOS_CONCLUIDOS } from './dados-a/treinos-concluidos';
import { PAGINA_DA_TACO } from '../taco-falsa';
import type { RotaDoPainel } from './tipos';
import { comGlossarioAberto } from './rotas-b';

/**
 * Grupo A do teste-guarda "sem faixa vazia": início, alunos, atualizações, agenda, comunidade, biblioteca, números e conta.
 * Cada aba ou visão com layout próprio tem a sua entrada. Relógio em 19/10/2026 onde a tela depende de "hoje". Só dados fictícios.
 */
const PRIMEIRO = NOMES[0];
const MARGEM_DO_PAPEL = 'margem branca e fim em branco das folhas A4 da prévia (o papel como sai no PDF); as páginas já vão lado a lado';
// shortcut: o ACESSO_TOTAL da base não tem estas (a revisão mostra "sem permissão para responder", a agenda não cria...); somadas aqui até a base as ter.
const eu = { permissoes: [...ACESSO_TOTAL, 'AGENDA_ALTERAR', 'ALUNO_ANONIMIZAR', 'ALUNO_EXPORTAR', 'ATUALIZACAO_RESPONDER', 'COMUNIDADE_MODERAR', 'CONTRATO_ALTERAR', 'REGISTRO_REAGIR', 'REGRA_ATENCAO_ALTERAR'] };
const comRelogio = { preparar: fixarHoje, eu };
const NOVIDADES_ADIADAS = { 'GET /novidades/estado': { corpo: { vistas: ['nov-teste-correcao-dieta'], adiadoHoje: true } } };
// As fixtures de Novidades são de novembro e dezembro de 2026: o relógio diz quanto o mês de hoje tem de novidade (coluna do resumo).
const novidadesEm = (dia: string) => (page: Page) => page.clock.setFixedTime(new Date(`${dia}T12:00:00-03:00`));
const EM_DEZEMBRO = novidadesEm('2026-12-15');
const SEM_NO_PERFIL_RESTRITO = ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'CONTRATO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR', 'ANAMNESE_LER', 'ANAMNESE_ALTERAR'];
const EU_RESTRITO = { permissoes: eu.permissoes.filter((p) => !SEM_NO_PERFIL_RESTRITO.includes(p)) };
const alunos = { api: API_INICIO_E_ALUNOS, ...comRelogio };
const INSCRICOES = { 'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 4, EM_CONTATO: 3, EM_NEGOCIACAO: 2, ACEITA: 5, RECUSADA: 1, DESISTIU: 1 }, abertas: 9, todas: 16, retornosAtrasados: 1, retornosHoje: 2 } } };

/** Notebook pequeno e com pouca altura (11/12): só a revisão da atualização é medida nelas. */
const TELAS_PEQUENAS = [{ largura: 1024, altura: 768, nome: '1024×768' }, { largura: 1366, altura: 650, nome: '1366×650' }];

/** Agenda (22/12, pedido do Gustavo): a lateral tem um mini calendário só, e na tela alta ela acaba antes da grade. */
const LATERAL_DA_AGENDA = 'lateral da Agenda com um mini calendário só, por pedido (22/12): na tela de 1440 de altura ela acaba antes da base da grade';
const LATERAL_EM_3440 = { '3440×1440 · aberto': LATERAL_DA_AGENDA, '3440×1440 · recolhido': LATERAL_DA_AGENDA };

const ABAS_DA_FICHA = [
  ['resumo', 'Resumo', 'Plano publicado'], ['planos', 'Planos', 'Pasta de setembro'], ['acompanhamento', 'Acompanhamento', 'Supino com halteres'],
  ['evolucao', 'Evolução', '17/10/2026'], ['ficha', 'Dados', 'Ombro direito'],
] as const;

const ABAS_DA_BIBLIOTECA = [
  ['exercicios', 'Exercícios', 'Supino fictício 1'], ['alimentos', 'Alimentos', 'Alimento fictício 01'], ['suplementos', 'Suplementos', 'Suplemento fictício 1'],
  ['ergogenicos', 'Outros', 'Medicamentos'], ['catalogo', 'Catálogo', 'Exercício do catálogo 1'],
] as const;

export const ROTAS_A: RotaDoPainel[] = [
  { arquivo: 'treinador/index', nome: 'Início', caminho: '/treinador', ...comRelogio, api: { ...API_INICIO_E_ALUNOS, ...API_DA_AGENDA, 'GET /alunos': API_INICIO_E_ALUNOS['GET /alunos'], ...INSCRICOES, ...API_DO_SEM_REGISTRO, 'GET /comunidade/desafios/tentativas': { corpo: { total: 0, itens: [] } } }, pronta: '4 cobranças' },

  // 14/12: a tela "Sem registro" (tabela a partir de 1024 px, cartões abaixo), com dados e vazia.
  { arquivo: 'treinador/sem-registro', nome: 'Sem registro', caminho: '/treinador/sem-registro?meus=false', api: API_DO_SEM_REGISTRO, ...comRelogio, pronta: '5 alunos · Sem registrar há duas semanas ou mais.' },
  { arquivo: 'treinador/sem-registro', nome: 'Sem registro · vazio', caminho: '/treinador/sem-registro?meus=false', api: API_DO_SEM_REGISTRO_VAZIO, ...comRelogio, pronta: 'Todos os alunos registraram treino' },

  // Frente 5: a lista do quadro "Concluídos" do Início (tabela a partir de 1024 px, empilhada abaixo).
  { arquivo: 'treinador/treinos-concluidos', nome: 'Treinos concluídos', caminho: '/treinador/treinos-concluidos?meus=false', api: API_DOS_TREINOS_CONCLUIDOS, ...comRelogio, pronta: '40 treinos concluídos' },
  // 11/12: o registro de um treino aberto no modal (900 px), medido por dentro.
  {
    arquivo: 'treinador/treinos-concluidos', nome: 'Treinos concluídos · Registro aberto', caminho: '/treinador/treinos-concluidos?meus=false', api: API_DO_REGISTRO,
    ...comRelogio, pronta: '40 treinos concluídos',
    modal: {
      seletor: '[role="dialog"]',
      abrir: async (page) => {
        await page.getByRole('button', { name: new RegExp(`^${NOMES[0]}, `) }).first().click();
        await page.getByRole('dialog').getByText('Nota fictícia: senti o ombro.').waitFor();
      },
    },
  },

  { arquivo: 'treinador/alunos/index', nome: 'Alunos · Grupos', caminho: '/treinador/alunos', ...alunos, pronta: PRIMEIRO },
  { arquivo: 'treinador/alunos/index', nome: 'Alunos · Por atraso', caminho: '/treinador/alunos?ordem=ATRASO', ...alunos, pronta: PRIMEIRO },
  ...ABAS_DA_FICHA.map(([aba, rotulo, pronta]): RotaDoPainel => ({
    arquivo: 'treinador/alunos/[id]', nome: `Ficha · ${rotulo}`, caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=${aba}`, api: apiDaFicha(), ...comRelogio, pronta,
  })),
  // "Editar dados" aberto (08/12): o formulário tem arranjo próprio, que a leitura da aba não mede.
  { arquivo: 'treinador/alunos/[id]', nome: 'Ficha · Dados (editando)', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha&editar=1`, api: apiDaFicha(), ...comRelogio, pronta: 'Atualização a cada' },
  // Perfil sem o financeiro, os contratos e os dados sensíveis (08/12): a coluna do meio das três fica vazia (`TRES_COLUNAS_SEM_O_MEIO`).
  { arquivo: 'treinador/alunos/[id]', nome: 'Ficha · Dados (sem financeiro nem sensível)', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha`, api: apiDaFicha(), preparar: fixarHoje, eu: EU_RESTRITO, pronta: /^Acesso ao app$/ },
  { arquivo: 'treinador/alunos/[id]', nome: 'Ficha · Dados (sem financeiro nem sensível, editando)', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha&editar=1`, api: apiDaFicha(), preparar: fixarHoje, eu: EU_RESTRITO, pronta: 'Atualização a cada' },
  {
    arquivo: 'treinador/alunos/[id]/relatorio', nome: 'Relatório do aluno · Prévia do PDF', caminho: `/treinador/alunos/${ID_DA_FICHA}/relatorio`,
    api: API_DO_RELATORIO, ...comRelogio, pronta: /^\d+ páginas? em A4$/,
    faixaAceitaEm: Object.fromEntries(['1920×1080', '2560×1080', '3440×1440'].flatMap((tela) => ['aberto', 'recolhido'].map((menu) => [`${tela} · ${menu}`, MARGEM_DO_PAPEL]))),
  },
  {
    arquivo: 'treinador/alunos/[id]/relatorio', nome: 'Relatório do aluno · Ler na tela', caminho: `/treinador/alunos/${ID_DA_FICHA}/relatorio`,
    api: API_DO_RELATORIO, ...comRelogio, abrir: (page) => page.getByRole('radio', { name: 'Ler na tela', exact: true }).click(), pronta: 'Remada curvada',
  },
  { arquivo: 'treinador/alunos/novo', nome: 'Novo aluno', eu, caminho: '/treinador/alunos/novo', api: { ...API_INICIO_E_ALUNOS, 'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 30 } } }, pronta: 'Salvar aluno' },
  { arquivo: 'treinador/alunos/tags', nome: 'Tags dos alunos', caminho: '/treinador/alunos/tags', ...alunos, pronta: TAGS[0].nome },

  ...(['PARA_REVISAR', 'ATRASADAS', 'AVISARAM_ATRASO', 'PROXIMAS'] as const).map((situacao, i): RotaDoPainel => ({
    arquivo: 'treinador/atualizacoes/index', nome: `Atualizações · ${['Para revisar', 'Atrasadas', 'Avisaram atraso', 'Próximas'][i]}`,
    caminho: `/treinador/atualizacoes?situacao=${situacao}`, ...alunos, pronta: PRIMEIRO,
  })),
  { arquivo: 'treinador/atualizacoes/[id]', nome: 'Revisão · Respostas', caminho: `/treinador/atualizacoes/${ID_DA_REVISAO}`, api: API_DA_REVISAO, ...comRelogio, resolucoesExtras: TELAS_PEQUENAS, pronta: /Semana corrida no trabalho/ },
  { arquivo: 'treinador/atualizacoes/[id]', nome: 'Revisão · Evolução', caminho: `/treinador/atualizacoes/${ID_DA_REVISAO}?aba=evolucao`, api: API_DA_REVISAO, ...comRelogio, resolucoesExtras: TELAS_PEQUENAS, pronta: /5 atualizações enviadas/ },
  { arquivo: 'treinador/atualizacoes/[id]', nome: 'Revisão · Prescrição no envio', caminho: `/treinador/atualizacoes/${ID_DA_REVISAO}?aba=prescricao`, api: API_DA_REVISAO, ...comRelogio, resolucoesExtras: TELAS_PEQUENAS, pronta: /^Treino de outubro/ },
  // "Ver ao lado" lembrado neste aparelho: de 1600 de janela, a prescrição ao lado das Respostas; abaixo, as Respostas de sempre.
  { arquivo: 'treinador/atualizacoes/[id]', nome: 'Revisão · Prescrição ao lado', caminho: `/treinador/atualizacoes/${ID_DA_REVISAO}`, api: API_DA_REVISAO, eu,
    preparar: async (page) => { await fixarHoje(page); await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: ['revisao:prescricao-ao-lado'] })), TREINADOR.id); },
    pronta: /Semana corrida no trabalho/ },

  ...(['dia', 'semana', 'mes', 'ano', 'lista'] as const).map((visao, i): RotaDoPainel => ({
    arquivo: 'treinador/agenda/index', nome: `Agenda · ${['Dia', 'Semana', 'Mês', 'Ano', 'Lista'][i]}`, caminho: `/treinador/agenda?visao=${visao}`, api: API_DA_AGENDA, ...comRelogio, faixaAceitaEm: LATERAL_EM_3440,
    pronta: visao === 'ano' ? 'Estudos' : NOMES_DA_AGENDA[1],
  })),

  { arquivo: 'treinador/comunidade', nome: 'Comunidade · Vídeos', caminho: '/treinador/comunidade', api: API_DA_COMUNIDADE, ...comRelogio, pronta: 'Técnica fictícia 1' },
  { arquivo: 'treinador/comunidade', nome: 'Comunidade · Mural', caminho: '/treinador/comunidade?aba=mural', api: API_DA_COMUNIDADE, ...comRelogio, pronta: /Publicação fictícia 1:/ },

  ...ABAS_DA_BIBLIOTECA.map(([aba, rotulo, pronta]): RotaDoPainel => ({
    arquivo: 'treinador/biblioteca', nome: `Biblioteca · ${rotulo}`, eu, caminho: `/treinador/biblioteca?aba=${aba}`, api: API_DA_BIBLIOTECA, preparar: prepararBiblioteca, pronta,
  })),
  // 17/12: o catálogo de alimentos com a TACO (selo, "—", "Tr", sódio e a fonte na linha; "Duplicar para editar").
  {
    arquivo: 'treinador/biblioteca', nome: 'Biblioteca · Catálogo de alimentos (TACO)', eu, caminho: '/treinador/biblioteca?aba=catalogo',
    api: { ...API_DA_BIBLIOTECA, 'GET /catalogo/alimentos': { corpo: { itens: PAGINA_DA_TACO, total: 593 } } }, preparar: prepararBiblioteca, pronta: 'Exercício do catálogo 1',
    depoisDeAbrir: async (page) => {
      await page.getByRole('radiogroup', { name: 'Catálogo' }).getByRole('radio', { name: 'Alimentos' }).click();
      await page.getByText(PAGINA_DA_TACO[0].nome, { exact: true }).waitFor();
    },
  },
  // 11/12: a folha "Editar exercício" aberta, medida por dentro (Vídeo e imagem: a coluna do vídeo não pode acabar antes da
  // da imagem). Exercício com as fotos do catálogo e sem vídeo: a dica da imagem é a mais longa.
  {
    arquivo: 'treinador/biblioteca', nome: 'Biblioteca · Editar exercício', eu, caminho: '/treinador/biblioteca?aba=exercicios', api: API_DA_BIBLIOTECA,
    preparar: prepararBiblioteca, pronta: 'Remada fictício 2',
    modal: {
      seletor: '[role="dialog"]',
      abrir: async (page) => {
        await page.getByRole('button', { name: 'Editar Remada fictício 2', exact: true }).click();
        await page.getByRole('dialog', { name: 'Editar exercício' }).getByText('Vídeo e imagem').waitFor();
      },
    },
  },

  { arquivo: 'treinador/numeros', nome: 'Números', caminho: '/treinador/numeros', ...alunos, pronta: 'Duda Modelo' },
  { arquivo: 'treinador/numeros', nome: 'Números · glossário aberto', caminho: '/treinador/numeros', ...alunos, preparar: comGlossarioAberto('numeros'), pronta: 'Duda Modelo' },

  { arquivo: 'treinador/perfil', nome: 'Perfil', caminho: '/treinador/perfil', ...alunos, pronta: `${TREINADOR.nome} · Administrador` },
  { arquivo: 'treinador/meus-dados', nome: 'Meus dados', eu, caminho: '/treinador/meus-dados', pronta: TREINADOR.email },
  // Página única (14/12): as quatro seções numa entrada só; os `?aba=` antigos só redirecionam para ela.
  { arquivo: 'treinador/minha-conta', nome: 'Assinatura e faturas', caminho: '/treinador/minha-conta', api: API_DA_CONTA, ...comRelogio, pronta: /Consultoria Fictícia LTDA/ },
  { arquivo: 'treinador/seguranca', nome: 'Segurança', eu, caminho: '/treinador/seguranca', api: API_DA_CONTA, pronta: /8 códigos/ },
  { arquivo: 'treinador/reserva-online', nome: 'Reserva online', eu, caminho: '/treinador/reserva-online', api: API_DA_RESERVA, pronta: 'Consulta on-line' },
  { arquivo: 'treinador/google-agenda', nome: 'Google Agenda', eu: { ...eu, googleAgendaHabilitado: true }, caminho: '/treinador/google-agenda', api: GOOGLE_DESCONECTADO, pronta: 'Conectar ao Google' },
  { arquivo: 'treinador/google-agenda', nome: 'Google Agenda · Conectado', eu: { ...eu, googleAgendaHabilitado: true }, preparar: fixarHoje, caminho: '/treinador/google-agenda', api: GOOGLE_CONECTADO, pronta: 'Sincronizar agora' },
  { arquivo: 'treinador/google-agenda', nome: 'Google Agenda · Conectado com mudanças', eu: { ...eu, googleAgendaHabilitado: true }, preparar: fixarHoje, caminho: '/treinador/google-agenda', api: GOOGLE_COM_MUDANCAS, pronta: 'Consulta de Ana Fictícia mudou no Google' },
  { arquivo: 'treinador/ajustes', nome: 'Aparência e preferências', eu, caminho: '/treinador/ajustes', api: { 'GET /eu/preferencias-de-push': { corpo: { atencao: true } } }, pronta: 'Tema e cores' },
  { arquivo: 'treinador/ajuda', nome: 'Ajuda', eu, caminho: '/treinador/ajuda', pronta: 'Primeiros passos' },
  // Com um assunto aberto (11/12): índice à esquerda, o artigo e, na área larga, "Nesta página" e as perguntas frequentes.
  { arquivo: 'treinador/ajuda', nome: 'Ajuda · Assunto aberto', eu, caminho: '/treinador/ajuda?secao=financeiro',
    pronta: (page) => page.getByRole('heading', { name: 'Financeiro (cobrar seus alunos)', level: 2, exact: true }),
    // Gustavo, 11/12: as margens dos dois lados do grupo de leitura centrado (artigo + "Nesta página") ficam por decisão.
    excecao: 'texto corrido de leitura (teto de ~760 px do docs/design-e-front.md): o artigo e o "Nesta página" ficam centrados entre o índice e as perguntas, com a sobra em margens iguais dos dois lados', soASobra: true },
  // `reabrirAoRedimensionar` nas telas de Novidades: elas marcam os itens como vistos enquanto abertas, e a página
  // redimensionada mostraria menos "não vistas" que a recém-aberta.
  // Novidades (fixtures fictícias do build do e2e; o acesso total vê também as 12 de volume de dezembro): na largura toda,
  // filtros | feed em grade | resumo, desde 14/12 sem exceção. A lista com uma já vista, um item aberto (vídeo) e a janela de entrada.
  { arquivo: 'treinador/novidades', nome: 'Novidades', eu, reabrirAoRedimensionar: true, preparar: EM_DEZEMBRO, caminho: '/treinador/novidades', api: NOVIDADES_ADIADAS, pronta: 'Correção fictícia na dieta' },
  { arquivo: 'treinador/novidades', nome: 'Novidades · Item aberto', eu, reabrirAoRedimensionar: true, preparar: EM_DEZEMBRO, caminho: '/treinador/novidades?aberta=nov-teste-agenda-nova', api: NOVIDADES_ADIADAS, pronta: 'Lembretes fictícios' },
  // Aberta pela linha "Novidades da semana" do sino, e o painel do sino aberto na aba dela (22/12).
  { arquivo: 'treinador/novidades', nome: 'Novidades · Uma semana', eu, reabrirAoRedimensionar: true, preparar: EM_DEZEMBRO, caminho: '/treinador/novidades?semana=2026-11-30', api: NOVIDADES_ADIADAS, pronta: 'Editor de treino fictício mais rápido' },
  { arquivo: 'treinador/novidades', nome: 'Novidades · Painel do sino', eu, preparar: EM_DEZEMBRO, caminho: '/treinador/novidades', api: NOVIDADES_ADIADAS,
    pronta: 'Correção fictícia na dieta',
    depoisDeAbrir: async (page) => {
      await page.getByRole('button', { name: /^Notificações/ }).first().click();
      const sino = page.getByRole('dialog', { name: 'Notificações' });
      await sino.getByRole('tab', { name: /^Novidades/ }).click();
      await sino.getByRole('button', { name: /^Novidades da semana/ }).first().waitFor();
    } },
  { arquivo: 'treinador/ajuda', nome: 'Novidades · Janela de entrada', eu, caminho: '/treinador/ajuda', api: { 'GET /novidades/estado': { corpo: { vistas: [], adiadoHoje: false } } },
    pronta: (page) => page.getByRole('dialog', { name: 'O que há de novo' }).getByText('Agenda fictícia com lembretes') },
  { arquivo: 'treinador/termos', nome: 'Termos', eu, caminho: '/treinador/termos', api: API_DA_CONTA, pronta: /Versão de 26\/10\/2026/,
    excecao: 'texto corrido de leitura: um documento por vez (abas) numa coluna de até 720 px, com índice e notas ao lado, num bloco centralizado de no máximo 1400 px; a sobra fica dos dois lados', soASobra: true },
];

/** Mês com pouca novidade (em novembro as fixtures têm uma só): sem a coluna do resumo, que ficaria quase vazia. No fim da lista, para não mudar as partes. */
export const ROTA_DAS_NOVIDADES_EM_MES_FRACO: RotaDoPainel = {
  arquivo: 'treinador/novidades', nome: 'Novidades · Mês com uma novidade', eu, reabrirAoRedimensionar: true, caminho: '/treinador/novidades', api: NOVIDADES_ADIADAS,
  preparar: novidadesEm('2026-11-25'), pronta: 'Correção fictícia na dieta',
};
