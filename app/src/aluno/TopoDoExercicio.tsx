import { router, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Sessao } from '../api/tipos';
import type { ProgressoDoExercicio } from '../dominio/telaDoExercicio';
import type { RegistroDoVolume } from '../dominio/treinoAoVivo';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { useFundoDaArea } from '../ui/fundoDaArea';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { ResumoAoVivo } from './ResumoAoVivo';

/**
 * Topo fixo da tela do exercício (25/11): voltar, "Quarta - Pernas" e "Exercício 1 de 5", uma barra por exercício da sessão
 * e, logo abaixo, o resumo ao vivo (Duração, Volume e Séries; só com "Concluir treino" ligado, `ResumoAoVivo`). Neutro: a
 * barra cheia é `texto`, o trilho `superficie3`. Fica por cima da rolagem (`zIndex`): o balão do ⓘ do volume abre para baixo.
 */
export function TopoDoExercicio({ titulo, posicao, voltar, progresso, atual, versaoId, sessao, data, hoje, registroDe, bloco }: {
  titulo: string;
  posicao: string;
  /** Para onde a seta leva: sair da execução vai à tela Treino (30/11), não ao histórico de navegação. */
  voltar: Href;
  progresso: ProgressoDoExercicio[];
  /** Índice do exercício aberto. */
  atual: number;
  versaoId: string;
  /** A sessão como vale no dia (alternativas no lugar dos principais), para o volume. */
  sessao: Sessao;
  data: string;
  hoje: string;
  registroDe: (serieUid: string) => RegistroDoVolume | undefined;
  /**
   * Na web larga, o bloco do conteúdo medido pela rota (`esquerda` a partir da borda deste topo): o topo se alinha a ele, e
   * não à janela (a barra de rolagem da página desloca o conteúdo). Sem ele, centralizado no teto do aluno.
   */
  bloco?: { esquerda: number; largura: number } | null;
}) {
  const { cores } = useTema();
  const fundo = useFundoDaArea();
  const { confirmar } = useSaidaGuardada();
  const completos = progresso.filter((x) => x.completo).length;
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: fundo, borderBottomWidth: 1, borderBottomColor: cores.divisor, zIndex: 1 }}>
      <View style={[estilos.conteudo, bloco && { marginLeft: bloco.esquerda, width: bloco.largura, maxWidth: undefined, paddingHorizontal: 0, alignSelf: 'flex-start' }]}>
        <View style={estilos.linha}>
          <IconeBotao Icone={ArrowLeft} rotulo="Voltar" moldura aoTocar={() => confirmar(() => router.replace(voltar))} />
          <View style={estilos.textos}>
            <Texto style={estilos.titulo} numberOfLines={1}>{titulo}</Texto>
            <Texto variante="pequeno" numerico>{posicao}</Texto>
          </View>
        </View>
        <View style={estilos.barras} accessible accessibilityRole="progressbar"
          accessibilityLabel={`Exercícios completos: ${completos} de ${progresso.length}`}>
          {progresso.map((x, i) => (
            <View key={x.uid} style={[estilos.trilho, { backgroundColor: cores.superficie3 }, i === atual && { height: 6 }]}>
              <View style={[estilos.cheio, { width: `${x.total > 0 ? Math.min(1, x.feitas / x.total) * 100 : 0}%`, backgroundColor: cores.texto }]} />
            </View>
          ))}
        </View>
        <ResumoAoVivo versaoId={versaoId} sessao={sessao} data={data} hoje={hoje} registroDe={registroDe} />
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  conteudo: { width: '100%', paddingHorizontal: espaco(2), paddingTop: espaco(0.5), paddingBottom: espaco(1), gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22 },
  barras: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  trilho: { flex: 1, height: 4, borderRadius: 3, overflow: 'hidden' },
  cheio: { height: '100%' },
});
