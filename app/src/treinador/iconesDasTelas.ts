import { BookOpen, CalendarDays, ChartColumn, CircleHelp, CircleUserRound, ClipboardCheck, ContactRound, FileSignature, GalleryHorizontalEnd, House, Inbox, ListChecks, MessagesSquare, NotebookTabs, Rocket, Settings, Smile, Store, Timer, UserX, UsersRound, Wallet, Zap } from 'lucide-react-native';

/** O ícone de cada tela do menu, pelo id do catálogo (`dominio/telas`): o mesmo no menu e nos atalhos do Perfil. */
export const ICONES_DAS_TELAS = {
  inicio: House, alunos: ContactRound, atualizacoes: ClipboardCheck, mensagens: MessagesSquare, 'sem-registro': UserX, agenda: CalendarDays, tarefas: ListChecks, foco: Timer, comunidade: UsersRound, satisfacao: Smile,
  automacoes: Zap, planejamento: NotebookTabs, biblioteca: BookOpen, interessados: Inbox, vitrine: Store, posts: GalleryHorizontalEnd, financeiro: Wallet,
  contratos: FileSignature, numeros: ChartColumn, configuracoes: Settings, ajuda: CircleHelp, novidades: Rocket, perfil: CircleUserRound,
};
