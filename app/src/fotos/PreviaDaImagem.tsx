import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { FotoDaLinha } from '../api/tipos';
import { LARGURA_IMAGEM, layoutDaImagem, rotuloDaData, type FormatoDaImagem, type RetanguloDaImagem } from '../dominio/comparacaoDeFotos';
import { ajustePadrao, type Enquadramento } from '../dominio/enquadramento';
import { dataParaTela } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { useEnderecoDoBlob } from '../ui/ImagemProtegida';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { GuiasDoEnquadramento, QuadroAjustavel, type EstadoDaFoto } from './QuadroAjustavel';

/** Enquadramento das fotos na folha de gerar (o Histórico do aluno e a ficha mostram a prévia parada). */
export interface EnquadrarNaPrevia {
  ajustes: Readonly<Record<string, Enquadramento>>;
  /** Formatos que saem além do da prévia ("Os dois": o Feed): o ajuste tem de valer neles também. */
  outrosFormatos: readonly FormatoDaImagem[];
  escolhida: string | null;
  aoAjustar: (fotoId: string, ajuste: Enquadramento, anuncio?: string) => void;
  aoCarregar: (fotoId: string, estado: EstadoDaFoto) => void;
  aoEscolher: (fotoId: string) => void;
  /** Guias por cima das fotos: só enquanto alguém mexe (`useGuiasDoGesto` de quem abre a folha, uma para as prévias todas). */
  guias: boolean;
  aoAtivar: (ativo: boolean) => void;
  /** Complemento do nome de cada quadro quando há duas prévias da mesma imagem ("no Feed retrato"). */
  sufixoDoNome?: string;
}

const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';

/**
 * Prévia de uma imagem da comparação na escala da tela, com a mesma geometria do arquivo gerado
 * (`layoutDaImagem`, espelho do `LayoutDaComparacao` do servidor): quadros sem borda nem canto, espaço de 8 px
 * escalado, foto cobrindo o quadro e a logo a 30% da largura, com a proporção dela, a 24 px do pé.
 */
export function PreviaDaImagem({ chave, rotulo, fotos, formato, largura, altura, logoUrl, baixar, enquadrar, nome = 'Prévia da imagem' }: {
  chave: string;
  rotulo: string;
  fotos: FotoDaLinha[];
  formato: FormatoDaImagem;
  largura: number;
  altura: number;
  /** Endereço da logo já resolvido, ou `null` sem logo. */
  logoUrl: string | null;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  enquadrar?: EnquadrarNaPrevia;
  /** Nome do grupo para o leitor de tela (com duas prévias, "Prévia da imagem, Feed retrato"). */
  nome?: string;
}) {
  const { cores } = useTema();
  const instrucoesId = useId();
  const [logo, setLogo] = useState<{ largura: number; altura: number } | null>(null);
  const escala = largura / LARGURA_IMAGEM;
  // Até a logo carregar, a conta usa um quadrado; o `onLoad` corrige para a proporção real.
  const layout = layoutDaImagem(formato, fotos.length, !!logoUrl, logo?.largura ?? 1, logo?.altura ?? 1);
  const naTela = (r: RetanguloDaImagem) => ({
    left: Math.round(r.x * escala), top: Math.round(r.y * escala),
    width: Math.round(r.largura * escala), height: Math.round(r.altura * escala),
  });
  return (
    // Fundo `#000` literal: é a cor do fundo da imagem gerada no servidor (não é cor de tela, por isso não é token).
    // A borda de 1 px fica por fora: a área da imagem mede exatamente `largura` × `altura`.
    <View style={[estilos.quadro, { width: largura + 2, height: altura + 2, backgroundColor: '#000', borderColor: cores.borda }]}>
      <View role="group" accessibilityLabel={nome} style={StyleSheet.absoluteFill}>
        {fotos.map((foto, i) => (enquadrar ? (
          <QuadroAjustavel
            key={foto.fotoId}
            chave={`gerar:${chave}:${foto.fotoId}`}
            descricao={`${rotulo}, ${dataParaTela(foto.data)}`}
            rotuloDaData={`${rotuloDaData(fotos, foto.data)}${enquadrar.sufixoDoNome ? ` ${enquadrar.sufixoDoNome}` : ''}`}
            carregar={() => baixar(foto)}
            estilo={naTela(layout.fotos[i])}
            quadro={layout.fotos[i]}
            outrosQuadros={enquadrar.outrosFormatos.map((f) => layoutDaImagem(f, fotos.length, false).fotos[i])}
            ajuste={enquadrar.ajustes[foto.fotoId] ?? ajustePadrao()}
            escolhida={enquadrar.escolhida === foto.fotoId}
            marcarEscolhida={fotos.length > 1}
            instrucoesId={instrucoesId}
            aoAjustar={(e, anuncio) => enquadrar.aoAjustar(foto.fotoId, e, anuncio)}
            aoCarregar={(estado) => enquadrar.aoCarregar(foto.fotoId, estado)}
            aoEscolher={() => enquadrar.aoEscolher(foto.fotoId)}
            aoAtivar={enquadrar.aoAtivar}
          />
        ) : (
          <Quadro key={foto.fotoId} chave={`gerar:${chave}:${foto.fotoId}`} descricao={`${rotulo}, ${dataParaTela(foto.data)}`} carregar={() => baixar(foto)} estilo={naTela(layout.fotos[i])} />
        )))}
      </View>
      {enquadrar?.guias ? <GuiasDoEnquadramento /> : null}
      {enquadrar && Platform.OS === 'web' ? (
        <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto variante="pequeno">{INSTRUCOES}</Texto></View>
      ) : null}
      {logoUrl && layout.logo ? (
        <Image
          source={{ uri: logoUrl }}
          contentFit="contain"
          accessibilityLabel="Logo da consultoria"
          pointerEvents="none"
          onLoad={(e) => { const { width, height } = e.source; if (width > 0 && height > 0) setLogo({ largura: width, altura: height }); }}
          style={[estilos.absoluto, naTela(layout.logo)]}
        />
      ) : null}
    </View>
  );
}

/** Um quadro da imagem: baixa a foto com o token, como a `ImagemProtegida`, mas sem a moldura dela (o arquivo não tem). */
function Quadro({ chave, descricao, carregar, estilo }: {
  chave: string;
  descricao: string;
  carregar: () => Promise<Blob>;
  estilo: { left: number; top: number; width: number; height: number };
}) {
  const { cores } = useTema();
  // O endereço nasce e morre no `useEnderecoDoBlob`: a resposta descartada por troca de chave não deixa `blob:` preso.
  const baixada = useCarregar(chave, carregar);
  const lida = useEnderecoDoBlob(baixada.dados);
  const endereco = lida.endereco;
  const erro = baixada.erro ?? (lida.erro || undefined);
  const recarregar = baixada.recarregar;
  if (erro) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${descricao}: não foi possível carregar. Tocar para tentar de novo`}
        onPress={recarregar} style={[estilos.absoluto, estilos.centro, estilo, { backgroundColor: cores.superficie2 }]}>
        <Texto variante="pequeno" style={estilos.textoCentro}>Tentar de novo</Texto>
      </Pressable>
    );
  }
  if (!endereco) return <View accessibilityRole="progressbar" accessibilityLabel={`Carregando: ${descricao}`} style={[estilos.absoluto, estilo, { backgroundColor: cores.superficie2 }]} />;
  return <Image source={{ uri: endereco }} cachePolicy="none" contentFit="cover" accessibilityLabel={descricao} style={[estilos.absoluto, estilo]} />;
}

const estilos = StyleSheet.create({
  quadro: { position: 'relative', overflow: 'hidden', borderWidth: 1 },
  absoluto: { position: 'absolute' },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 4 },
  textoCentro: { textAlign: 'center' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
