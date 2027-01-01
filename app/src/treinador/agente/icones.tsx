import {
  ArrowUp, Ban, Check, CircleHelp, Dumbbell, Ellipsis, Gem, Library, List, Maximize2, MessageCircleOff, MessageSquarePlus, MessageSquareText, Minimize2, Minus, PencilRuler, Replace, Salad, Scale, ShieldCheck, TriangleAlert, UserRound, X, Zap, type LucideIcon,
  type LucideProps,
} from 'lucide-react-native';
import { forwardRef } from 'react';
import { View } from 'react-native';

import { GARANTIAS_DO_OVER, LIMITES_DO_OVER } from '../../ajuda/conteudo';
import type { ForcaDoOver, IdentidadeDoAgente } from '../../api/tipos';
import type { BotaoDoGuia, ChaveDoGrupo } from '../../dominio/agente';
import { useTema } from '../../tema/TemaProvider';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { comIcones } from '../../ui/ListaComIcones';

/** O anel dos créditos como ícone de lista: o mesmo desenho do topo da conversa, sem o valor de ninguém. */
const Anel: LucideIcon = forwardRef<View, LucideProps>(function Anel({ size }, ref) {
  const { cores } = useTema();
  return <View ref={ref} aria-hidden><AnelProgresso proporcao={0.7} rotulo="" tamanho={Number(size)} espessura={3} cor={cores.textoSuave} trilho={cores.borda} duracao={0} /></View>;
});

/** Um ícone por botão da conversa: o topo, o campo e o guia "Como usar" desenham o mesmo. */
export const ICONES_DOS_BOTOES: Readonly<Record<BotaoDoGuia, LucideIcon>> = {
  creditos: Anel, novaConversa: MessageSquarePlus, mais: Ellipsis, expandir: Maximize2, recolher: Minimize2, minimizar: Minus, fechar: X, contexto: UserRound, forca: Scale, enviar: ArrowUp,
};

export const ICONES_DOS_GRUPOS: Readonly<Record<ChaveDoGrupo, LucideIcon>> = {
  treino: Dumbbell, dieta: Salad, mudarTreino: PencilRuler, mudarDieta: Replace, biblioteca: Library, duvidas: CircleHelp,
};

export const ICONES_DA_FORCA: Readonly<Record<ForcaDoOver, LucideIcon>> = { RAPIDO: Zap, EQUILIBRADO: Scale, FORTE: Gem };
export const ICONES_DO_TOM: Readonly<Record<IdentidadeDoAgente['tom'], LucideIcon>> = { DIRETO: Zap, DETALHISTA: List, PARCEIRO: MessageSquareText };

export const GARANTIAS = comIcones(GARANTIAS_DO_OVER, [Check, ShieldCheck, ArrowUp]);
export const LIMITES = comIcones(LIMITES_DO_OVER, [Ban, MessageCircleOff, TriangleAlert]);
