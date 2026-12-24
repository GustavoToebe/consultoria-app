import {
  AtSign, Award, BellDot, BellPlus, BellRing, BookOpen, CalendarClock, CalendarSync, CircleHelp, ClipboardCheck, ClipboardList, FileDown, FileSignature, FileText, History, KeyRound, Landmark, LayoutTemplate, Link2, ListChecks,
  Dumbbell, MessageCircle, Palette, QrCode, Receipt, Settings, Sparkles, ShieldCheck, SlidersHorizontal, Tag, Tags, Upload, User, Users, type LucideIcon,
} from 'lucide-react-native';

/** Ícone de cada cartão do hub (o domínio não conhece ícone, H2); todos neutros, na cor do texto suave. */
export const ICONES_DAS_CONFIGURACOES: Readonly<Record<string, LucideIcon>> = {
  'meus-dados': User, seguranca: ShieldCheck, ajustes: SlidersHorizontal, 'google-agenda': CalendarSync, 'reserva-online': CalendarClock, 'minha-conta': Receipt, marca: Palette, contato: MessageCircle, 'whatsapp-oficial': MessageCircle, 'dominio-de-email': AtSign, 'documentos-pdf': FileDown,
  'editor-de-treino': Dumbbell, reengajamento: BellPlus, gamificacao: Award, 'assistente-de-ia': Sparkles,
  'equipe-membros': Users, 'equipe-perfis': KeyRound, auditoria: History, 'padroes-do-acompanhamento': CalendarClock, questionarios: ClipboardList, anamneses: ClipboardCheck,
  'perguntas-inscricao': ListChecks, interessados: Link2, metodologias: BookOpen, 'tags-dos-alunos': Tag, contratos: FileSignature, layouts: LayoutTemplate, 'financeiro-planos': Tags,
  'regras-de-atencao': BellDot, 'financeiro-lembretes': BellRing, 'financeiro-recebimento': QrCode, 'financeiro-homologacao': Landmark, importacao: Upload,
  ajuda: CircleHelp, termos: FileText,
};

/** Cartão novo sem entrada no mapa (o teste cobra a entrada) ainda aparece, com a engrenagem. */
export const iconeDaConfiguracao = (id: string): LucideIcon => ICONES_DAS_CONFIGURACOES[id] ?? Settings;
