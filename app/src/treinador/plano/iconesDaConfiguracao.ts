import { BookOpen, CalendarDays, Droplet, Eye, FileText, Target, TriangleAlert, type LucideIcon } from 'lucide-react-native';

import type { TipoDoChip } from '../../dominio/resumoDaConfiguracao';

/** O ícone de cada chip do resumo da "Configuração do plano" (22/12). */
export const ICONE_DO_CHIP: Record<TipoDoChip, LucideIcon> = {
  objetivo: Target, metodologia: BookOpen, agua: Droplet, aluno: Eye, semana: CalendarDays, semDieta: TriangleAlert, orientacoes: FileText,
};
