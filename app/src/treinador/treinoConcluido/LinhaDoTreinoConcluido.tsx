import { Play } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { arquivoDaFotoParaTreinador } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import { SEM_FOTO } from '../../dominio/midiaDoTreino';
import { dataRelativa } from '../../dominio/datasRelativas';
import { falaDeDor } from '../../dominio/painelDoTreinoConcluido';
import { tituloDoTreino } from '../../dominio/treinoConcluidoNaFicha';
import { useTema } from '../../tema/TemaProvider';
import { espaco, ESCURO, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { focoVeioDoTeclado } from '../../ui/focoDoTeclado';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { BotaoDeVisto } from './BotaoDeVisto';
import { ChipsDoTreino, SeloDor } from './PecasDoTreino';

const MINIATURA = 56;

/**
 * Um treino da lista "Treinos concluídos" da ficha (22/12). O cartão inteiro é um botão só, "Ver treino", por baixo do conteúdo: a
 * miniatura e o "Visto" ficam por cima dele, como irmãos (nunca botão dentro de botão), e o "Ver treino" escrito é só o desenho do mesmo
 * alvo. O comentário do aluno é o texto principal; visto, o cartão perde o fundo e o texto vai ao tom secundário (continua 4,5:1). As ações
 * têm largura fixa e, sem espaço, descem juntas para a linha de baixo pelo próprio CSS (`flexWrap`), sem medir nada.
 */
export function LinhaDoTreinoConcluido({ alunoId, sessao: s, hoje, reagir, salvando, aoAbrir, aoAbrirMidia, aoAlternarVisto }: {
  alunoId: string; sessao: SessaoConcluidaDoServidor; hoje: string;
  /** Com `REGISTRO_REAGIR`; sem ela o "Visto" é só o selo. */
  reagir: boolean; salvando: boolean; aoAbrir: () => void; aoAbrirMidia: () => void; aoAlternarVisto: () => void;
}) {
  const { cores, bordas } = useTema();
  const [aceso, setAceso] = useState(false);
  const [anel, setAnel] = useState(false);
  const titulo = `${tituloDoTreino(s)} · ${dataRelativa(s.data, hoje)}`;
  const visto = !!s.vistoEm;
  const comentario = s.comentario?.trim();
  const cor = visto ? cores.textoSuave : cores.texto;
  return (
    <View role="listitem" style={[estilos.cartao, { borderWidth: bordas.bloco, borderColor: cores.divisor, backgroundColor: aceso ? cores.sobre : visto ? 'transparent' : cores.superficie2 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver treino: ${titulo}`} onPress={aoAbrir}
        onHoverIn={() => setAceso(true)} onHoverOut={() => setAceso(false)} onPressIn={() => setAceso(true)} onPressOut={() => setAceso(false)}
        // O anel do `global.css` segue o raio do cartão, mas só para quem veio pelo teclado (a Folha devolve o foco por script).
        onFocus={() => setAnel(focoVeioDoTeclado())} onBlur={() => setAnel(false)}
        style={[StyleSheet.absoluteFill, estilos.alvo, Platform.OS === 'web' && !anel ? { outlineWidth: 0 } : null]} />
      <View style={estilos.conteudo}>
        <View style={estilos.registro}>
          <View style={estilos.textos}>
            <View style={estilos.titulo}>
              <Texto variante="bloco" cor={cor} style={estilos.encolhe}>{titulo}</Texto>
              {falaDeDor(s) ? <SeloDor /> : null}
              {visto && !reagir ? <Selo texto="Visto" tipo="sucesso" /> : null}
            </View>
            {comentario ? <Texto variante="corpo" cor={cor} numberOfLines={3} style={estilos.comentario}>{`“${comentario}”`}</Texto> : null}
            <ChipsDoTreino sessao={s} hoje={hoje} />
          </View>
          {s.capa && s.id ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${s.capa.tipo === 'FOTO' ? 'a foto' : 'o vídeo'}: ${titulo}`} onPress={aoAbrirMidia} style={estilos.miniatura}>
              {s.capa.tipo === 'FOTO' ? (
                <ImagemProtegida chave={`treino-foto:${s.capa.id}`} carregar={() => arquivoDaFotoParaTreinador(alunoId, s.id!, s.capa!.id)} descricao="Foto do treino" tamanho={MINIATURA} dentroDeBotao textoSemArquivo={SEM_FOTO} />
              ) : (
                <View style={[estilos.video, { backgroundColor: ESCURO.fundo, borderColor: cores.divisor }]}><Play size={20} color={ESCURO.texto} aria-hidden /></View>
              )}
            </Pressable>
          ) : null}
        </View>
        <View style={estilos.acoes}>
          <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.ver}><Texto style={estilos.rotuloDeVer}>Ver treino</Texto></View>
          {reagir ? <BotaoDeVisto sessao={s} treino={titulo} hoje={hoje} salvando={salvando} aoAlternar={aoAlternarVisto} /> : null}
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderRadius: RAIO },
  alvo: { borderRadius: RAIO },
  // `box-none` e `none`: o clique no texto, nos chips e no "Ver treino" cai no botão de baixo; só a miniatura e o "Visto" ficam por cima.
  conteudo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), columnGap: espaco(2), padding: espaco(1.5), pointerEvents: 'box-none' },
  registro: { flexGrow: 999, flexShrink: 1, flexBasis: 280, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), pointerEvents: 'box-none' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.75), pointerEvents: 'none' },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  encolhe: { flexShrink: 1 },
  comentario: { fontFamily: fontes.medio, fontSize: 16, lineHeight: 23 },
  miniatura: { flexShrink: 0, borderRadius: RAIO },
  video: { width: MINIATURA, height: MINIATURA, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  acoes: { flexGrow: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: espaco(1), pointerEvents: 'box-none' },
  ver: { width: 96, minHeight: 44, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  rotuloDeVer: { fontFamily: fontes.semi },
});
