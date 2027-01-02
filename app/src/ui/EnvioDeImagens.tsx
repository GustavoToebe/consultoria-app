import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { AreaDeEnvio } from './AreaDeEnvio';
import { AdicionarMais, GradeDeEnvio } from './GradeDeEnvio';
import { IconeBotao } from './IconeBotao';

type PropsDaArea = Omit<ComponentProps<typeof AreaDeEnvio>, 'varios' | 'acoes' | 'children' | 'style'>;

/**
 * Enviar várias imagens: sem nenhuma, a `AreaDeEnvio`; com alguma, as miniaturas na ordem, com ✕, e "Adicionar mais" no último
 * quadro, que ocupa o resto da linha. Soltar em cima da grade também adiciona.
 */
export function EnvioDeImagens({ imagens, rotuloDaGrade, nome, rotuloDeTirar, rotuloDoMais, aoTirar, cheia, ...area }: PropsDaArea & {
  imagens: readonly { chave: string; uri: string }[];
  rotuloDaGrade: string;
  /** O nome de cada uma: "Imagem" vira "Imagem 1". */
  nome: string;
  /** "Tirar a imagem" vira "Tirar a imagem 1". */
  rotuloDeTirar: string;
  rotuloDoMais: string;
  aoTirar: (indice: number) => void;
  /** Não cabe mais nenhuma: o motivo. Soltar ainda chama `aoSoltar`, para quem usa dizer o que não entrou. */
  cheia?: string;
}) {
  const { cores } = useTema();
  // Quem volta à tela com imagens não perde o foco para a grade.
  const [comecouVazio] = useState(imagens.length === 0);
  if (!imagens.length) return <AreaDeEnvio {...area} varios />;
  const { aoEscolher, aoSoltar, carregando = false, desabilitada = false, motivo, erros = [], testID = 'area-de-envio' } = area;
  return (
    <GradeDeEnvio rotulo={rotuloDaGrade} aoSoltar={aoSoltar} travada={carregando || desabilitada} erros={erros} focar={comecouVazio} testID={`${testID}-grade`}>
      {(porCima) => (
        <View role="list" style={estilos.grade}>
          {imagens.map((imagem, i) => (
            <View key={imagem.chave} role="listitem">
              <Image source={{ uri: imagem.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel={`${nome} ${i + 1}`}
                style={[estilos.imagem, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]} />
              <View style={estilos.tirar}>
                <IconeBotao compacto moldura Icone={X} rotulo={`${rotuloDeTirar} ${i + 1}`} desabilitado={desabilitada} motivo={motivo} aoTocar={() => aoTirar(i)} />
              </View>
            </View>
          ))}
          <View role="listitem" style={estilos.mais}>
            <AdicionarMais compacto rotulo={rotuloDoMais} aoTocar={aoEscolher} lendo={carregando} porCima={porCima && !cheia} motivo={desabilitada ? motivo : cheia} />
          </View>
        </View>
      )}
    </GradeDeEnvio>
  );
}

const LARGURA = 96;
const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  // As medidas da prévia das fotos antigas.
  imagem: { width: LARGURA, height: 128, borderWidth: 1, borderRadius: espaco(1) },
  tirar: { position: 'absolute', top: 0, right: 0 },
  mais: { flexGrow: 1, flexBasis: LARGURA },
});
