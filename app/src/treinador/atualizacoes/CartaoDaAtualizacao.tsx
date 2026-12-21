import { router, usePathname, type Href } from 'expo-router';
import { CalendarDays, ChevronRight, Dumbbell, Flag, Folder, History, Send, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ChaveDoChip, ChipDaAtualizacao } from '../../dominio/chipsDaAtualizacao';
import { mesmaTela } from '../../dominio/mesmaTela';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { comDica } from '../../ui/LinhaDaLista';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const ICONE: Record<ChaveDoChip, LucideIcon> = { enviada: Send, data: CalendarDays, pasta: Folder, anterior: History, treino: Dumbbell };
const TABULAR = { fontVariant: ['tabular-nums' as const] };
const TAMANHO_DO_AVATAR = 36;
/** Altura de linha do nome (`bloco`, 22): o cabeçalho reserva as duas linhas que o nome pode ter. */
const LINHA_DO_NOME = 22;

/** Uma informação da linha, sempre numa linha só (o chip desce inteiro para a linha de baixo, nunca quebra no meio). */
function Chip({ chip }: { chip: ChipDaAtualizacao }) {
  const { cores } = useTema();
  const ambar = chip.tom === 'ambar';
  const cor = ambar ? cores.atencao : cores.textoSuave;
  const Icone = ICONE[chip.chave];
  return (
    <View testID="chip-da-atualizacao" ref={chip.dica ? comDica(chip.dica) : undefined}
      style={[estilos.chip, { backgroundColor: ambar ? cores.atencaoSuave : cores.superficie3, borderColor: ambar ? 'transparent' : cores.borda }]}>
      <Icone size={14} color={cor} strokeWidth={2.25} aria-hidden />
      <Texto variante="pequeno" numberOfLines={1} cor={cor} style={[estilos.textoDoChip, TABULAR]}>{chip.texto}</Texto>
    </View>
  );
}

/**
 * O cartão de uma atualização na lista do treinador (15/12): linha 1, o avatar ao lado do nome (até 2 linhas, o nome inteiro na
 * dica) e à direita o selo da situação e a seta; linha 2, os chips (e o responsável, miniatura no fim); depois os pontos de
 * atenção, se houver. O cabeçalho tem sempre a altura de duas linhas de nome, para os cartões da mesma linha da grade
 * ficarem alinhados. O cartão todo é o link.
 */
export function CartaoDaAtualizacao({ nome, selo, chips, atencao, responsavel, href, rotulo }: {
  nome: string;
  selo: { texto: string; tipo: TipoSelo; Icone?: LucideIcon };
  chips: readonly ChipDaAtualizacao[];
  atencao: { textos: readonly string[]; mais: number };
  responsavel: string | null;
  href: Href;
  rotulo: string;
}) {
  const { cores, fatorTexto } = useTema();
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  const [aceso, setAceso] = useState(false);
  const abrir = () => { if (!mesmaTela(caminho, href)) confirmar(() => router.navigate(href)); };
  const doNome = (n: number): ReactNode => <Texto variante="bloco" numberOfLines={n}>{nome}</Texto>;
  return (
    <Pressable
      testID="cartao-da-atualizacao"
      accessibilityRole="link"
      accessibilityLabel={rotulo}
      {...propsDeLink(href, abrir)}
      onHoverIn={() => setAceso(true)} onHoverOut={() => setAceso(false)} onPressIn={() => setAceso(true)} onPressOut={() => setAceso(false)}
      style={[estilos.cartao, { borderColor: cores.divisor, backgroundColor: aceso ? cores.sobre : cores.superficie2 }]}>
      <View style={[estilos.cabecalho, { minHeight: Math.max(TAMANHO_DO_AVATAR, Math.round(LINHA_DO_NOME * fatorTexto) * 2) }]}>
        <IniciaisDePerfil nome={nome} tamanho={TAMANHO_DO_AVATAR} />
        <View testID="nome-da-atualizacao" ref={comDica(nome)} style={estilos.nome}>{doNome(2)}</View>
        <View style={estilos.fixo}><Selo texto={selo.texto} tipo={selo.tipo} Icone={selo.Icone} /></View>
        <View style={estilos.fixo}><ChevronRight size={20} color={cores.textoSuave} /></View>
      </View>
      <View style={estilos.chips}>
        {chips.map((c) => <Chip key={c.chave} chip={c} />)}
        {responsavel ? <View ref={comDica(`Responsável: ${responsavel}`)} style={estilos.responsavel}><IniciaisDePerfil nome={responsavel} tamanho={22} /></View> : null}
      </View>
      {atencao.textos.length ? (
        <View style={estilos.chips}>
          {atencao.textos.map((t) => <Selo key={t} texto={t} tipo="atencao" Icone={Flag} />)}
          {atencao.mais ? <Selo texto={`+${atencao.mais}`} tipo="neutro" pilula /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // `height: 100%`: na grade os cartões da mesma linha esticam até a altura do maior (a célula é esticada pelo flex).
  cartao: { height: '100%', borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { flex: 1, minWidth: 0 },
  fixo: { flexShrink: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  chip: { flexShrink: 0, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1), paddingVertical: 3 },
  textoDoChip: { flexShrink: 1 },
  responsavel: { marginLeft: 'auto', flexShrink: 0 },
});
