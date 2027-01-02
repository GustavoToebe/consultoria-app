import {
  ArrowLeft, ArrowLeftRight, ArrowRight, BadgeCheck, BellDot, BellOff, Bookmark, CalendarClock, CalendarDays, CalendarRange, Camera, ChartColumn, ChevronDown,
  CircleCheck, CircleHelp, CirclePlay, CircleUserRound, CircleX, ClipboardCheck, ClipboardList, CloudUpload, Columns3, ContactRound, Copy, Crosshair, DoorOpen,
  Dumbbell, FilePlus, FileDown, FileSpreadsheet, Folder, Folders, GlassWater, KeyRound, LayoutList, LayoutTemplate, Layers, Lightbulb,
  Link, ListOrdered, ListTodo, Lock, MapPin, MessageCircle, MessageSquare, MessageSquareText, Minus, MousePointerClick, Palette, PanelLeft,
  PanelRight, PersonStanding, Pill, Plus, RefreshCw, Repeat, RotateCw, Salad, Save, ScrollText, Search, Send, Settings, ShieldCheck, ShoppingCart,
  SlidersHorizontal, Smartphone, Table, Timer, ToggleRight, TrendingUp, TriangleAlert, Trophy, UserCheck, UserCog, UserPlus, UserRound, Users,
  Utensils, Video, Wifi, WifiOff,
} from 'lucide-react-native';

import { GRUPOS_DO_MENU } from '../dominio/gruposDoMenu';
import { ALVOS_DO_TUTORIAL } from '../dominio/tutorial';
import type { ItemComIcone } from '../ui/ListaComIcones';
import { GUIAS, type PassoGuia, type Publico } from './conteudo';

/**
 * O que o painel do tutorial mostra além do passo do guia (11/12): o resumo de uma frase, de 3 a 5 pontos com ícone e o que
 * destacar na tela. O texto completo ("Ver detalhes") continua no `texto` do guia (`ajuda/conteudo.ts`), o mesmo do PDF.
 * Fica aqui, e não no `conteudo.ts`, porque leva ícones (aquele arquivo é só dados, lido também pelo gerador dos PDFs).
 * - `alvos`: o que destacar, na ordem de preferência; vale o primeiro que estiver na tela (item do menu `menu:<caminho>`,
 *   `menu:busca`, `menu:conta` ou um de `ALVOS_DO_TUTORIAL`). Nenhum na tela: o passo só abre a tela.
 * - `nomes` e `grupos`: telas, botões e grupos do menu citados no passo, com a grafia do app. O teste
 *   (`tutorial.test.ts`) confere que cada um aparece no texto do passo e existe no app: grupo em `GRUPOS_DO_MENU`, nome
 *   num rótulo do código.
 */
export interface ExtraDoPasso {
  resumo: string;
  pontos: readonly ItemComIcone[];
  alvos?: readonly string[];
  nomes: readonly string[];
  grupos?: readonly string[];
}

export type PassoDoTutorial = PassoGuia & ExtraDoPasso;

/** "A, B, C e D", como o texto corrido escreve uma lista. */
const lista = (nomes: readonly string[]) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes.join(''));

const BOAS_VINDAS: readonly ItemComIcone[] = [
  { icone: ArrowLeftRight, texto: 'Próximo e Anterior (ou as setas ← e →) passam de um passo a outro.' },
  { icone: PanelRight, texto: 'A tela de cada passo abre sozinha ao lado, e dá para mexer nela com o tutorial aberto.' },
  { icone: Crosshair, texto: 'Quando há um botão ou item claro para apontar, ele fica destacado.' },
  { icone: Bookmark, texto: 'Feche quando quiser: pela Ajuda, você continua do passo em que parou.' },
];

const TREINADOR: Readonly<Record<string, ExtraDoPasso>> = {
  'Boas-vindas': {
    resumo: 'Um passeio pelas telas principais, na ordem em que você vai usá-las.',
    pontos: [...BOAS_VINDAS, { icone: ShieldCheck, texto: 'Só aparecem os passos das telas que o seu perfil pode abrir.' }],
    nomes: ['Próximo', 'Anterior', 'Ajuda'],
  },
  'Menu e busca': {
    resumo: 'Onde ficam as telas, no computador e no celular, e como achar qualquer uma pelo nome.',
    pontos: [
      // Os grupos vêm da definição do menu: mudou o menu, o passo muda junto.
      { icone: PanelLeft, texto: `No computador, o menu fica à esquerda, em grupos: ${lista(GRUPOS_DO_MENU)}.` },
      { icone: Settings, texto: 'Configurações, Ajuda e Novidades ficam no menu da sua conta, o botão com o seu nome no pé do menu.' },
      { icone: Search, texto: '"Buscar" (Ctrl+K, ou Cmd+K no Mac) acha telas e ações pelo nome; a estrela marca as favoritas.' },
      { icone: ChevronDown, texto: 'A seta no título de um grupo recolhe ou abre o grupo; o botão do alto minimiza o menu.' },
      { icone: Smartphone, texto: 'No celular, a barra de baixo tem Início, Alunos, Planos, Biblioteca e Perfil; o resto abre pelo Perfil.' },
    ],
    alvos: ['menu:busca'],
    nomes: ['Configurações', 'Ajuda', 'Novidades', 'Buscar', 'Início', 'Alunos', 'Planos', 'Biblioteca', 'Perfil'],
    grupos: GRUPOS_DO_MENU,
  },
  Alunos: {
    resumo: 'A lista dos alunos da consultoria, de onde se abre a ficha de cada um.',
    pontos: [
      { icone: Search, texto: 'A busca acha o aluno pelo nome.' },
      { icone: SlidersHorizontal, texto: 'O botão Filtros abre um painel pela direita; as escolhas só valem em Aplicar filtros.' },
      { icone: Users, texto: 'Filtre por situação, responsável, acesso ao app e mais, conforme o seu perfil.' },
      { icone: ClipboardCheck, texto: 'Cada linha mostra a situação da atualização da pasta atual.' },
      { icone: MousePointerClick, texto: 'Toque em um aluno para abrir a ficha.' },
    ],
    alvos: [ALVOS_DO_TUTORIAL.filtrosDosAlunos, 'menu:/treinador/alunos'],
    nomes: ['Filtros', 'Aplicar filtros'],
  },
  Interessados: {
    resumo: 'O link de inscrição da consultoria e o atendimento de quem se inscreveu por ele.',
    pontos: [
      { icone: Link, texto: 'Ligue o link de inscrição, copie e divulgue.' },
      { icone: Columns3, texto: 'As inscrições aparecem em lista ou em Kanban, por etapa.' },
      { icone: UserCheck, texto: 'Cada inscrição chega para o responsável escolhido.' },
      { icone: MessageCircle, texto: 'Abra a inscrição para conversar, com respostas prontas para o WhatsApp, e registrar a proposta e o andamento.' },
      { icone: UserPlus, texto: 'Aprove (o aluno é cadastrado, com acesso ao app, numa ação só) ou encerre com o motivo.' },
    ],
    alvos: ['menu:/treinador/interessados'],
    nomes: ['Kanban'],
  },
  'Ficha do aluno': {
    resumo: 'Tudo de um aluno numa tela: dados, acesso ao app, pastas de plano e progresso.',
    pontos: [
      { icone: MousePointerClick, texto: 'Abra pela lista de Alunos, tocando no aluno.' },
      { icone: ContactRound, texto: 'Dados, acesso ao app e cuidados de saúde.' },
      { icone: Folder, texto: 'As pastas de plano, com as atualizações do aluno dentro de cada uma.' },
      { icone: TrendingUp, texto: 'Frequência, progresso por exercício, peso e avaliação física.' },
      { icone: ClipboardList, texto: 'A evolução das respostas das atualizações.' },
    ],
    alvos: ['menu:/treinador/alunos'],
    nomes: ['Alunos'],
  },
  'Pastas de plano': {
    resumo: 'Cada pasta tem um período e junta o treino, a dieta e a mobilidade daquele ciclo.',
    pontos: [
      { icone: Smartphone, texto: 'O aluno usa o último treino, a última dieta e a última mobilidade publicados, não a pasta aberta.' },
      { icone: RefreshCw, texto: 'Em Mais ações (⋯), "Renovar para o próximo ciclo" cria a próxima pasta, com os planos em rascunho ou já iniciada.' },
      { icone: ListOrdered, texto: 'Ordem sugerida: ler a atualização, renovar, revisar, publicar cada plano, dar o retorno e finalizar a anterior.' },
      { icone: SlidersHorizontal, texto: 'O botão Filtros da lista de pastas escolhe Todas, Abertas ou Concluídas.' },
      { icone: ArrowLeft, texto: '"Voltar à pasta" leva do editor do plano de volta à pasta.' },
    ],
    alvos: ['menu:/treinador/alunos'],
    nomes: ['Mais ações', 'Renovar para o próximo ciclo', 'Filtros', 'Todas', 'Abertas', 'Concluídas', 'Voltar à pasta'],
  },
  'Atualizações': {
    resumo: 'As atualizações que os alunos enviam ao fim de cada período, para ler e dar o retorno.',
    pontos: [
      { icone: LayoutList, texto: 'Separadas em Para revisar, Atrasadas e Todas; o número de cada aba segue os filtros.' },
      { icone: MessageSquare, texto: 'Abra uma, leia as respostas e escreva o retorno; "Próxima" passa para a seguinte da fila.' },
      { icone: SlidersHorizontal, texto: 'Filtros escolhe os responsáveis e a data da atualização.' },
      { icone: BellDot, texto: 'O ponto no menu avisa quando há alguma para revisar.' },
      { icone: CalendarDays, texto: 'As que vencem nos próximos 7 dias aparecem no Início e na Agenda.' },
    ],
    alvos: [ALVOS_DO_TUTORIAL.filtrosDasAtualizacoes, 'menu:/treinador/atualizacoes'],
    nomes: ['Para revisar', 'Atrasadas', 'Todas', 'Próxima', 'Filtros', 'Início', 'Agenda'],
  },
  Agenda: {
    resumo: 'O calendário da equipe: compromissos com os alunos, eventos pessoais e as atualizações que vencem.',
    pontos: [
      { icone: CalendarRange, texto: 'Hoje, as setas e Dia, Semana, Mês, Ano e Lista mudam o que se vê; no computador, a tecla ? mostra os atalhos.' },
      { icone: Plus, texto: '"Criar" abre Compromisso com aluno ou Evento pessoal.' },
      { icone: MousePointerClick, texto: 'Clicar num compromisso mostra o resumo, com Abrir detalhes, Editar e Cancelar compromisso.' },
      { icone: SlidersHorizontal, texto: 'Filtros escolhe o responsável e a situação dos compromissos.' },
      { icone: CalendarClock, texto: 'Minhas agendas ficam na coluna da esquerda; com a tela estreita, no botão Agendas.' },
    ],
    alvos: [ALVOS_DO_TUTORIAL.filtrosDaAgenda, 'menu:/treinador/agenda'],
    nomes: ['Hoje', 'Dia', 'Semana', 'Mês', 'Ano', 'Criar', 'Compromisso com aluno', 'Evento pessoal', 'Abrir detalhes', 'Editar', 'Cancelar compromisso', 'Filtros', 'Minhas agendas', 'Agendas'],
  },
  Comunidade: {
    resumo: 'Vídeos e mural do time, em duas abas.',
    pontos: [
      { icone: Video, texto: 'Em Vídeos, "Novo vídeo" publica um vídeo com link, capa, título, coleção e descrição.' },
      { icone: Folders, texto: 'Cada coleção é uma seção da lista; crie, renomeie, reordene e exclua ali mesmo.' },
      { icone: SlidersHorizontal, texto: 'Com alguma coleção criada, o botão Filtros filtra a lista por coleção.' },
      { icone: MessageSquare, texto: 'No Mural ficam as publicações, os comentários e a moderação.' },
      { icone: Smartphone, texto: 'No celular, abra pelo Buscar telas, no Perfil.' },
    ],
    alvos: ['menu:/treinador/comunidade'],
    nomes: ['Vídeos', 'Novo vídeo', 'Filtros', 'Mural', 'Buscar telas', 'Perfil'],
  },
  'Satisfação': {
    resumo: 'A pesquisa de satisfação (NPS) dos alunos.',
    pontos: [
      { icone: ToggleRight, texto: 'Começa desligada: você liga e escolhe as áreas.' },
      { icone: Send, texto: 'Depois, peça a avaliação aos alunos.' },
      { icone: ChartColumn, texto: 'Veja a nota, a taxa de resposta e o que cada aluno escreveu.' },
    ],
    alvos: ['menu:/treinador/satisfacao'],
    nomes: [],
  },
  'Automações': {
    resumo: 'Mensagens a partir do registro do aluno.',
    pontos: [
      { icone: ToggleRight, texto: 'Cada automação nasce desligada: você escolhe o evento, o público e o texto.' },
      { icone: ClipboardCheck, texto: 'Ela envia sozinha pelo app ou espera você revisar.' },
      { icone: Send, texto: 'As respostas do aluno aparecem em Para revisar, só para a equipe.' },
    ],
    alvos: ['menu:/treinador/automacoes'],
    nomes: [],
  },
  'Números': {
    resumo: 'As contagens da consultoria nos últimos 6 meses, sem nomes.',
    pontos: [
      { icone: Users, texto: 'Alunos ativos no fim de cada mês.' },
      { icone: ClipboardCheck, texto: 'Atualizações do mês, no prazo e atrasadas.' },
      { icone: Table, texto: 'Uma tabela, do mês atual para o mais antigo; o mês corrente vem marcado "até hoje".' },
      { icone: Minus, texto: '"—" quer dizer número não disponível, não zero.' },
    ],
    alvos: ['menu:/treinador/numeros'],
    nomes: ['até hoje'],
  },
  'Editores de plano': {
    resumo: 'Onde se monta o treino, a dieta e a mobilidade; nada é salvo sozinho.',
    pontos: [
      { icone: Save, texto: 'Toque em Salvar rascunho; Validar e Publicar também salvam antes.' },
      { icone: BadgeCheck, texto: 'O selo do topo diz se há alterações não salvas, se o rascunho está salvo ou se o aluno já vê tudo.' },
      { icone: DoorOpen, texto: 'Se sair com alterações não salvas, o app pergunta antes.' },
      { icone: Lock, texto: 'Plano publicado não muda.' },
    ],
    alvos: ['menu:/treinador/planejamento'],
    nomes: ['Salvar rascunho', 'Validar', 'Publicar', 'Alterações não salvas'],
  },
  Biblioteca: {
    resumo: 'Exercícios, alimentos, suplementos, Outros e o catálogo público: tudo o que entra nos planos.',
    pontos: [
      { icone: Search, texto: 'Cada aba tem busca e, quando há o que filtrar, o botão Filtros.' },
      { icone: Dumbbell, texto: 'Nos exercícios, filtre por grupos musculares (um ou vários).' },
      { icone: Salad, texto: 'Nos alimentos, por grupo, unidade, fonte e preparo.' },
      { icone: Pill, texto: 'A aba Outros (medicação e ergogênicos) só aparece com a permissão; as categorias são você quem escreve.' },
      { icone: FileSpreadsheet, texto: 'Planilha entra em Importação.' },
    ],
    alvos: ['menu:/treinador/biblioteca'],
    nomes: ['Filtros', 'Outros', 'Importação'],
  },
  'Importar planilhas': {
    resumo: 'Traz dados de uma planilha (.xlsx ou .csv) em cinco etapas, sem gravar nada antes de você confirmar.',
    pontos: [
      { icone: FilePlus, texto: 'Em Importação, toque em Nova importação, escolha Importação manual e toque em Continuar.' },
      { icone: ListOrdered, texto: 'As etapas: enviar a planilha, conferir, escolher o campo de cada coluna, validar e confirmar.' },
      { icone: ShieldCheck, texto: 'Nada é gravado antes de Confirmar importação, e o arquivo não fica guardado.' },
      { icone: TriangleAlert, texto: 'Linhas com erro ficam de fora: corrija e valide de novo, ou baixe o CSV delas.' },
      { icone: Settings, texto: 'Importação fica em Configurações (no celular, em Perfil › Configurações).' },
    ],
    // Na web Configurações mora no menu da conta (14/12); no tablet nativo, no rodapé do menu: vale o que estiver na tela.
    alvos: ['menu:/treinador/configuracoes', 'menu:conta'],
    nomes: ['Importação', 'Nova importação', 'Importação manual', 'Continuar', 'Confirmar importação', 'Configurações', 'Perfil'],
  },
  Planejamento: {
    resumo: 'Os modelos reutilizáveis e os questionários do acompanhamento, num lugar só.',
    pontos: [
      { icone: LayoutTemplate, texto: 'Modelos de treino, dieta e mobilidade, e pacotes de pasta inteira, agrupados por coleção.' },
      { icone: Search, texto: 'A busca procura em todas as coleções; o lápis renomeia a coleção.' },
      { icone: Send, texto: 'Aplique o modelo a um aluno quando quiser.' },
      { icone: ClipboardList, texto: 'As abas Atualização, Anamnese e Inscrição guardam os questionários de cada momento.' },
      { icone: FilePlus, texto: 'Nas três, o "Novo" parte de um modelo pronto ou de um questionário em branco.' },
    ],
    alvos: ['menu:/treinador/planejamento'],
    nomes: ['Atualização', 'Anamnese', 'Inscrição', 'Novo'],
  },
  'Marca, Equipe e Auditoria': {
    resumo: 'Quem trabalha com você, o que cada um pode fazer e a identidade da consultoria.',
    pontos: [
      { icone: Users, texto: 'Equipe gerencia os membros e os perfis de acesso.' },
      { icone: ScrollText, texto: 'Auditoria lista o que foi feito.' },
      { icone: Settings, texto: 'As duas ficam em Configurações, conforme o seu perfil.' },
      { icone: Palette, texto: 'Marca (cor, logo e tema) fica no menu da sua conta, só para o perfil Administrador.' },
    ],
    alvos: ['menu:/treinador/configuracoes', 'menu:conta'],
    nomes: ['Equipe', 'Auditoria', 'Configurações', 'Marca', 'Administrador'],
  },
  'Sua conta e Ajuda': {
    resumo: 'Seus dados, a segurança da conta, as preferências deste aparelho e onde achar ajuda.',
    pontos: [
      { icone: CircleUserRound, texto: 'O botão com o seu nome, no pé do menu (no celular, Perfil), abre a sua conta.' },
      { icone: CircleHelp, texto: 'No computador, no alto ficam Configurações, Ajuda e Novidades; um ponto no sino avisa das novidades que você não viu.' },
      { icone: UserRound, texto: 'Depois, Meus dados, Segurança, Assinatura e faturas, Aparência e preferências e Sair, conforme o seu perfil.' },
      { icone: Settings, texto: 'Configurações junta os ajustes: no computador, a lista à esquerda e o item aberto à direita.' },
    ],
    alvos: ['menu:conta', 'menu:/treinador/perfil'],
    nomes: ['Perfil', 'Meus dados', 'Segurança', 'Assinatura e faturas', 'Aparência e preferências', 'Sair', 'Configurações', 'Ajuda', 'Novidades'],
  },
};

const ALUNO: Readonly<Record<string, ExtraDoPasso>> = {
  'Boas-vindas': {
    resumo: 'Um passeio pelas abas do app.',
    pontos: BOAS_VINDAS,
    nomes: ['Próximo', 'Anterior', 'Ajuda'],
  },
  'Início': {
    resumo: 'O seu dia: a dieta e a água, o treino de hoje, as pendências e a semana.',
    pontos: [
      { icone: GlassWater, texto: 'A dieta e a água do dia, com os copos de hoje para marcar.' },
      { icone: Dumbbell, texto: 'O treino de hoje.' },
      { icone: ListTodo, texto: 'As suas pendências e o andamento da semana.' },
      { icone: CalendarDays, texto: 'Na tela de uma divisão, "Outras datas" registra dias próximos (até 60 dias para trás).' },
    ],
    alvos: ['menu:/aluno'],
    nomes: ['Outras datas'],
  },
  Treino: {
    resumo: 'As divisões da semana, as orientações do treinador e o PDF.',
    pontos: [
      { icone: ListOrdered, texto: 'As divisões da semana.' },
      { icone: MessageSquareText, texto: 'As orientações do treinador.' },
      { icone: FileDown, texto: 'O PDF do treino.' },
      { icone: PersonStanding, texto: 'O cartão Mobilidade, quando o treinador publica um plano.' },
    ],
    alvos: ['menu:/aluno/treino'],
    nomes: [],
  },
  'Registrar uma série': {
    resumo: 'Cada exercício tem uma tela: preencha Peso e Reps e marque a série.',
    pontos: [
      { icone: Lightbulb, texto: 'Ao lado do peso ficam a meta de repetições e a sugestão, com a última vez.' },
      { icone: CircleHelp, texto: 'Marcou com o peso vazio e há sugestão? O app pergunta: "Sim", "Outra carga" ou "Sem carga".' },
      { icone: TrendingUp, texto: 'Bateu a meta numa série de trabalho? No próximo treino a sugestão sobe um passo.' },
      { icone: Copy, texto: 'O botão "Repetir" (como "Repetir 40 kg × 6") copia a série de cima e já marca como feita.' },
      { icone: ArrowRight, texto: 'Próximo leva ao exercício seguinte; Lista do dia mostra todos, para fazer fora de ordem.' },
    ],
    alvos: ['menu:/aluno/treino'],
    nomes: ['Peso', 'Reps', 'Sim', 'Outra carga', 'Sem carga', 'Repetir', 'Próximo', 'Lista do dia'],
  },
  Descanso: {
    resumo: 'Quando o plano define descanso, o contador começa ao marcar a série.',
    pontos: [
      { icone: Timer, texto: 'O contador começa ao marcar a série.' },
      { icone: Repeat, texto: 'Em superset, tri-set, circuito e outros grupos, o descanso é o do grupo e começa ao terminar a volta.' },
      { icone: Layers, texto: 'Na pré e na pós-exaustão, cada série mantém o próprio descanso.' },
      { icone: BellOff, texto: 'No Android, com o app fechado, o aviso de fim do descanso chega como notificação; dá para desligar.' },
    ],
    nomes: [],
  },
  Dieta: {
    resumo: 'As refeições que o treinador publicou e a água do dia.',
    pontos: [
      { icone: Utensils, texto: 'As refeições publicadas pelo treinador; o resto é só consulta.' },
      { icone: GlassWater, texto: 'Toque em + a cada copo de 250 ml que tomar (hoje ou nos 6 dias anteriores).' },
      { icone: Wifi, texto: 'A água vai para o treinador quando houver internet.' },
      { icone: ShoppingCart, texto: 'Lista de compras soma o que comprar em 7, 14 ou 30 dias.' },
    ],
    alvos: ['menu:/aluno/dieta'],
    nomes: ['Lista de compras'],
  },
  Mobilidade: {
    resumo: 'O plano de mobilidade, no Início e na aba Treino, quando o treinador publica um.',
    pontos: [
      { icone: CircleCheck, texto: '"Começar mobilidade" mostra um exercício por vez; na lista, o ✓ marca direto.' },
      { icone: CalendarDays, texto: 'No topo, quantos já foram feitos; dá para escolher outro dia recente.' },
      { icone: Timer, texto: 'Dose em tempo ganha um relógio, e o vídeo abre dentro do app.' },
    ],
    alvos: ['menu:/aluno/treino'],
    nomes: ['Treino'],
  },
  Comunidade: {
    resumo: 'O Mural do time, os Vídeos, o Ranking e os Colegas.',
    pontos: [
      { icone: MessageSquare, texto: 'O Mural do time.' },
      { icone: Video, texto: 'Em Vídeos, os vídeos vêm em coleções, na ordem do seu treinador.' },
      { icone: CirclePlay, texto: 'O vídeo do YouTube toca dentro do app ao tocar na capa; "Abrir no YouTube" abre fora.' },
      { icone: Trophy, texto: 'O Ranking e os Colegas, cada um na sua aba. As suas conquistas abrem pelo cartão Seu elo.' },
    ],
    alvos: ['menu:/aluno/comunidade'],
    nomes: ['Mural', 'Vídeos', 'Ranking', 'Colegas', 'Abrir no YouTube'],
  },
  'Histórico': {
    resumo: 'Cargas e treinos que você já fez, por divisão ou por semana.',
    pontos: [
      { icone: ListOrdered, texto: 'Por divisão ou por semana, com o nome do tipo de cada série.' },
      { icone: CalendarRange, texto: 'Cada cartão diz o período que mostra.' },
      { icone: SlidersHorizontal, texto: 'Em Registros e cargas, o botão Filtros escolhe a pasta em uso, a anterior ou os últimos 30 dias.' },
      { icone: Folder, texto: 'O padrão é a pasta em uso, e ele não conta como filtro.' },
    ],
    alvos: ['menu:/aluno/historico'],
    nomes: ['Registros e cargas', 'Filtros'],
  },
  'Atualização': {
    resumo: 'Ao fim do período, o treinador pede uma atualização.',
    pontos: [
      { icone: BellDot, texto: 'Um ponto aparece na aba Início quando houver algo a fazer.' },
      { icone: ListTodo, texto: 'O item fica em "Suas pendências": uma atualização ou uma anamnese para responder.' },
      { icone: ClipboardList, texto: 'Responda pelo item, no Início.' },
    ],
    alvos: ['menu:/aluno'],
    nomes: ['Início', 'Suas pendências'],
  },
  Compromissos: {
    resumo: 'Os horários presenciais que o treinador marca com você.',
    pontos: [
      { icone: CalendarClock, texto: 'Aparecem no Início, em Seus compromissos.' },
      { icone: MapPin, texto: 'Com dia, hora (de Brasília), local e com quem.' },
      { icone: UserCog, texto: 'Quem marca, remarca ou cancela é o treinador.' },
      { icone: CircleX, texto: 'O cancelado aparece marcado.' },
    ],
    alvos: ['menu:/aluno'],
    nomes: ['Início', 'Seus compromissos'],
  },
  'Sem internet': {
    resumo: 'Dá para treinar e marcar a mobilidade e a água sem conexão.',
    pontos: [
      { icone: WifiOff, texto: 'O que você marca sem internet fica no aparelho e é enviado depois.' },
      { icone: CloudUpload, texto: 'O aviso embaixo de cada tela mostra se está sem internet, enviando ou tudo enviado.' },
      { icone: RotateCw, texto: 'Se falhar, toque no aviso para tentar de novo.' },
      { icone: RefreshCw, texto: 'Em Conta, na seção App, a linha Sincronização mostra o estado e, se preciso, o botão Sincronizar agora.' },
    ],
    alvos: ['menu:/aluno/conta', 'inicio:conta'],
    nomes: ['Conta', 'App', 'Sincronização', 'Sincronizar agora'],
  },
  'Meus dados': {
    resumo: 'O seu cadastro, que abre pela linha Meus dados, em Conta.',
    pontos: [
      { icone: UserRound, texto: 'Abre numa folha lateral (no celular, numa folha de baixo); toque em Editar para mudar.' },
      { icone: MapPin, texto: 'Telefone, endereço (o CEP preenche o resto), sexo e as redes sociais.' },
      { icone: Lock, texto: 'O CPF só se preenche se estiver vazio; nome e e-mail só o seu treinador muda.' },
      { icone: Wifi, texto: 'Salvar vale na hora e precisa de internet.' },
    ],
    alvos: ['menu:/aluno/conta', 'inicio:conta'],
    nomes: ['Meus dados', 'Conta', 'Editar', 'Salvar'],
  },
  'Conta e Ajuda': {
    resumo: 'O seu perfil e as seções da conta, com esta Ajuda sempre à mão.',
    pontos: [
      { icone: CircleUserRound, texto: 'No alto, o seu perfil: foto, nome, e-mail, Meus dados e Perfil na comunidade.' },
      { icone: Camera, texto: 'Toque na foto para trocá-la.' },
      { icone: LayoutList, texto: 'As seções: Meu plano, Convidar um amigo, App, Privacidade e Conta.' },
      { icone: Settings, texto: 'Em App ficam Aparência e preferências, Sincronização e a Ajuda.' },
      { icone: KeyRound, texto: 'Em Conta, Criar senha ou Trocar senha, e Sair.' },
    ],
    alvos: ['menu:/aluno/conta', 'inicio:conta'],
    nomes: ['Meus dados', 'Perfil na comunidade', 'Meu plano', 'Convidar um amigo', 'App', 'Privacidade', 'Conta', 'Aparência e preferências', 'Sincronização', 'Ajuda', 'Criar senha', 'Trocar senha', 'Sair'],
  },
};

export const EXTRAS_DO_TUTORIAL: Readonly<Record<Publico, Readonly<Record<string, ExtraDoPasso>>>> = { treinador: TREINADOR, aluno: ALUNO };

/** Os passos do tutorial de cada público: o do guia (título, texto completo e tela) mais o resumo, os pontos e o destaque. */
export function passosDoTutorial(publico: Publico): PassoDoTutorial[] {
  return GUIAS[publico].tutorial.map((p) => ({ ...p, ...(EXTRAS_DO_TUTORIAL[publico][p.titulo] ?? { resumo: '', pontos: [], nomes: [] }) }));
}
