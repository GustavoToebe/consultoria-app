import {
  ArrowUp, Ban, CircleHelp, Dumbbell, Ellipsis, Library, Maximize2, MessageCircleOff, MessageSquarePlus, Minimize2, Minus, Salad, Search, ShieldCheck, TriangleAlert, UserRound, UsersRound, X, type LucideIcon,
  type LucideProps,
} from 'lucide-react-native';
import { forwardRef } from 'react';
import { View } from 'react-native';

import { GARANTIAS_DO_OVER, LIMITES_DO_OVER, USO_DAS_PREFERENCIAS } from '../../ajuda/conteudo';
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
  creditos: Anel, novaConversa: MessageSquarePlus, mais: Ellipsis, expandir: Maximize2, recolher: Minimize2, minimizar: Minus, fechar: X, contexto: UserRound, enviar: ArrowUp,
};

export const ICONES_DOS_GRUPOS: Readonly<Record<ChaveDoGrupo, LucideIcon>> = {
  treino: Dumbbell, dieta: Salad, biblioteca: Library, duvidas: CircleHelp,
};

export const GARANTIAS = comIcones(GARANTIAS_DO_OVER, [Search, ShieldCheck, ArrowUp]);
export const LIMITES = comIcones(LIMITES_DO_OVER, [Ban, MessageCircleOff, TriangleAlert]);
export const USO_DAS_PREFERENCIAS_NA_TELA = comIcones(USO_DAS_PREFERENCIAS, [UsersRound, MessageSquarePlus, ShieldCheck]);
