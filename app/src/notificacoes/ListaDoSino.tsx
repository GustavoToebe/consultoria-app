import {
  Award, Bell, CalendarDays, CircleCheck, CirclePause, Dumbbell, Ellipsis, FileSignature, FlaskConical, Mail, MailOpen, Megaphone, MessageCircle, MessageSquareText, RotateCcw, Smile, Rocket,
  TriangleAlert, Trophy, UserPlus, Wallet, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { iconeDoTipo, type IconeDoSino, type LinhaDoSino } from '../dominio/notificacoes';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { FolhaDeAcoes } from '../treinador/FolhaDeAcoes';
import { IconeBotao } from '../ui/IconeBotao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

const ICONES: Record<IconeDoSino, LucideIcon> = {
  calendario: CalendarDays,
  treino: Dumbbell,
  alerta: TriangleAlert,
  nota: MessageSquareText,
  cobranca: Wallet,
  pausa: CirclePause,
  retorno: RotateCcw,
  satisfacao: Smile,
  exame: FlaskConical,
  desafio: Trophy,
  mensagem: MessageCircle,
  comunicado: Megaphone,
  conquista: Award,
  novidade: Rocket,
  sino: Bell,
  interessado: UserPlus,
  contrato: FileSignature,
  pago: CircleCheck,
};

/** Situação (âmbar pede ação, vermelho é atraso) ou categoria, como no resto do app; o tipo desconhecido fica neutro. */
function corDoIcone(icone: IconeDoSino, { cores, identificacao }: ReturnType<typeof useTema>): { cor: string; fundo: string } {
  switch (icone) {
    case 'alerta': case 'pausa': return { cor: cores.atencao, fundo: cores.atencaoSuave };
    case 'cobranca': return { cor: cores.perigo, fundo: cores.perigoSuave };
    case 'nota': case 'retorno': return identificacao.VIOLETA;
    case 'exame': case 'calendario': return identificacao.CIANO;
    case 'treino': case 'novidade': case 'interessado': return identificacao.AZUL;
    case 'comunicado': case 'desafio': case 'mensagem': case 'conquista': return identificacao.INDIGO;
    case 'satisfacao': return identificacao.MAGENTA;
    case 'contrato': return identificacao.VIOLETA;
    case 'pago': return { cor: cores.sucesso, fundo: cores.sucessoSuave };
    default: return { cor: cores.textoSuave, fundo: cores.superficie3 };
  }
}

/** O que o leitor de tela ouve depois do item: o que o toque faz. */
const dicaDoToque = ({ abre }: LinhaDoSino) =>
  (abre === 'destino' ? 'Abre a tela e marca como lida' : abre ? 'Abre o texto completo e marca como lida' : 'Marca como lida');

/**
 * As linhas do sino por período ("Hoje", "Ontem", "Esta semana", "Mais antigas"). A não lida tem o ponto na cor de ação, o título em
 * negrito, o fundo mais claro e "não lida" no nome. O "…" marca de volta (ou marca sem abrir).
 */
export function ListaDoSino({ grupos, aoTocar, aoMarcar, aoDesmarcar, podeMarcar }: {
  grupos: readonly { rotulo: string; linhas: LinhaDoSino[] }[];
  aoTocar: (linha: LinhaDoSino) => void;
  aoMarcar: (linha: LinhaDoSino) => void;
  aoDesmarcar: (linha: LinhaDoSino) => void;
  /** Falso sem internet ou sem saber o que já foi visto: o "…" some. */
  podeMarcar: boolean;
}) {
  const [menu, setMenu] = useState<LinhaDoSino | null>(null);
  return (
    <View style={estilos.grupos}>
      {grupos.map((g) => (
        <View key={g.rotulo} style={estilos.grupo}>
          <Texto variante="secao" nivel={3} style={estilos.periodo}>{g.rotulo}</Texto>
          <View role="list" style={estilos.itens}>
            {g.linhas.map((l) => <Linha key={l.id} linha={l} aoTocar={() => aoTocar(l)} aoAbrirMenu={podeMarcar ? () => setMenu(l) : undefined} />)}
          </View>
        </View>
      ))}
      {menu ? (
        <FolhaDeAcoes titulo={menu.titulo} aoFechar={() => setMenu(null)} acoes={[menu.lida
          ? { rotulo: 'Marcar como não lida', Icone: Mail, aoTocar: () => aoDesmarcar(menu) }
          : { rotulo: 'Marcar como lida', Icone: MailOpen, aoTocar: () => aoMarcar(menu) }]} />
      ) : null}
    </View>
  );
}

function Linha({ linha, aoTocar, aoAbrirMenu }: { linha: LinhaDoSino; aoTocar: () => void; aoAbrirMenu?: () => void }) {
  const tema = useTema();
  const { cores } = tema;
  const icone = iconeDoTipo(linha.tipo);
  const Icone = ICONES[icone];
  const { cor, fundo } = corDoIcone(icone, tema);
  const nome = [linha.titulo, linha.texto, linha.quando, linha.lida ? null : 'não lida'].filter(Boolean).join('. ');
  return (
    <View role="listitem" style={[estilos.linha, !linha.lida && { backgroundColor: cores.superficie2 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={nome} accessibilityHint={dicaDoToque(linha)}
        testID={`item-do-sino-${linha.id}`} onPress={aoTocar}
        style={(estado) => [estilos.toque, sobre(estado) && { backgroundColor: cores.sobre }]}>
        <View aria-hidden style={[estilos.icone, { backgroundColor: fundo }]}>
          <Icone size={18} color={cor} strokeWidth={2} />
          {linha.lida ? null : (
            <View testID={`nao-lida-${linha.id}`} style={[estilos.ponto, { backgroundColor: cores.acao, borderColor: cores.superficie2 }]} />
          )}
        </View>
        <View style={estilos.textos}>
          <Texto style={[estilos.titulo, { fontFamily: linha.lida ? fontes.normal : fontes.semi }]}>{linha.titulo}</Texto>
          {linha.texto || linha.quando ? (
            <View style={estilos.segunda}>
              <Texto variante="suave" numberOfLines={1} style={estilos.descricao}>{linha.texto}</Texto>
              <Texto variante="pequeno" numerico style={estilos.quando}>{linha.quando}</Texto>
            </View>
          ) : null}
        </View>
      </Pressable>
      {aoAbrirMenu ? <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações: ${linha.titulo}`} aoTocar={aoAbrirMenu} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  periodo: { paddingHorizontal: espaco(1) },
  itens: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', borderRadius: RAIO_CONTROLE },
  toque: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  icone: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // No canto do ícone, com o contorno do fundo da linha: lida ou não, o texto não muda de lugar.
  ponto: { position: 'absolute', top: -2, left: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  // Sem corte: o título quebra e quem corta é só a descrição.
  titulo: { fontSize: 15, lineHeight: 21 },
  segunda: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  descricao: { flex: 1, minWidth: 0 },
  quando: { flexShrink: 0 },
});
