import { Image } from 'expo-image';
import { Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { LIMITES_FOTO_PERFIL } from '../dominio/fotoDePerfil';
import { useTema } from '../tema/TemaProvider';
import { CAMADA_DA_FOTO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { IniciaisDePerfil } from '../ui/FotoDePerfil';
import { useEnderecoDoBlob } from '../ui/ImagemProtegida';
import { useCarregar } from '../ui/useCarregar';

/** A foto de perfil sai do aparelho com no máximo este lado: é o tamanho de partida até a foto dizer o dela. */
const LADO_DA_FOTO = LIMITES_FOTO_PERFIL.lados[0];
/** O que a folha gasta além da foto: cabeçalho, rodapé de ações e respiros do corpo. */
const FOLGA_DA_FOLHA = 190;
const LADO_MINIMO = 160;
/** As iniciais não ganham nada com mais que isto: grandes, sem gritar mais que a ação de escolher a foto. */
const LADO_DAS_INICIAIS = 240;

interface Props {
  /** Muda quando a foto é outra (versão depois de trocar ou remover): o modal baixa de novo. */
  chave: string;
  carregar: () => Promise<Blob>;
  nome: string;
  /** `null` = só ver (sem `ALUNO_ALTERAR` ou aluno anonimizado): o modal só mostra a foto. */
  acoes: {
    temFoto: boolean;
    enviando: boolean;
    aoEscolher: (origem: 'galeria' | 'camera') => void;
    aoRemover: () => void;
  } | null;
  aoFechar: () => void;
  /** A confirmação de remover fica dentro da folha, para abrir por cima dela. */
  children?: ReactNode;
}

/**
 * Modal "Foto de perfil" da ficha (pedido de 11/12): a foto grande e redonda como o avatar, no maior tamanho que cabe sem
 * passar do tamanho dela (nunca ampliada), e embaixo as ações de sempre no rodapé da folha (P1): "Remover foto" (perigo) e
 * "Trocar foto"; sem foto, as iniciais grandes e "Escolher da galeria". Enviando, a foto fica com o indicador por cima.
 * A foto é baixada pela API com o token, como no avatar, e fica só na memória.
 */
export function ModalFotoDePerfil({ chave, carregar, nome, acoes, aoFechar, children }: Props) {
  const { height } = useWindowDimensions();
  const [largura, setLargura] = useState(0);
  const alturaMaxima = Math.max(LADO_MINIMO, Math.round(height * 0.88) - FOLGA_DA_FOLHA);
  const disponivel = Math.min(largura, alturaMaxima);
  const camera = Platform.OS !== 'web';
  const rodape = acoes ? (
    <>
      {acoes.temFoto ? <Botao rotulo="Remover foto" tipo="perigo" Icone={Trash2} desabilitado={acoes.enviando} aoTocar={acoes.aoRemover} /> : null}
      {camera ? <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} desabilitado={acoes.enviando} aoTocar={() => acoes.aoEscolher('camera')} /> : null}
      <Botao rotulo={acoes.temFoto ? 'Trocar foto' : 'Escolher da galeria'} Icone={ImagePlus} carregando={acoes.enviando}
        aoTocar={() => acoes.aoEscolher('galeria')} />
    </>
  ) : undefined;
  return (
    <Folha visivel titulo="Foto de perfil" aoFechar={aoFechar} rodape={rodape} statusDoRodape={acoes?.enviando ? 'Enviando a foto…' : undefined}>
      <View style={estilos.palco} onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))}>
        {/* Uma por versão: o tamanho natural da foto anterior não vale para a próxima. */}
        {disponivel > 0 ? <FotoGrande key={chave} chave={chave} carregar={carregar} nome={nome} disponivel={disponivel} enviando={!!acoes?.enviando} /> : null}
      </View>
      {children}
    </Folha>
  );
}

function FotoGrande({ chave, carregar, nome, disponivel, enviando }: { chave: string; carregar: () => Promise<Blob>; nome: string; disponivel: number; enviando: boolean }) {
  const { cores } = useTema();
  const [natural, setNatural] = useState<number | null>(null);
  const { dados: blob, erro } = useCarregar(chave, async () => {
    try {
      return await carregar();
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 404) return null;
      throw falha;
    }
  });
  const { endereco } = useEnderecoDoBlob(blob ?? undefined);
  const comFoto = !!blob && !!endereco;
  const semFoto = !blob && (blob === null || !!erro);
  // Nunca maior que a própria foto (no círculo, o lado menor dela) nem que o espaço da folha; as iniciais, no máximo 240.
  const ladoDaFoto = Math.floor(Math.min(natural ?? LADO_DA_FOTO, disponivel));
  const lado = semFoto ? Math.min(ladoDaFoto, LADO_DAS_INICIAIS) : ladoDaFoto;
  const circulo = { width: lado, height: lado, borderRadius: lado / 2 };
  // Sem foto, sem internet ou com erro, as iniciais (como o avatar); baixando, o círculo vazio do mesmo tamanho.
  const conteudo = comFoto ? (
    <Image source={{ uri: endereco }} cachePolicy="none" contentFit="cover" accessibilityLabel={`Foto de perfil de ${nome}`}
      onLoad={(e) => setNatural(Math.min(e.source.width, e.source.height) || null)}
      style={[circulo, estilos.borda, { borderColor: cores.borda }]} />
  ) : semFoto ? (
    <IniciaisDePerfil nome={nome} tamanho={lado} />
  ) : (
    <View style={[circulo, estilos.borda, { backgroundColor: cores.superficie2, borderColor: cores.borda }]} />
  );
  return (
    <View style={circulo} aria-busy={enviando || undefined}>
      {conteudo}
      {enviando ? (
        <View style={[StyleSheet.absoluteFill, circulo, estilos.camada, { backgroundColor: CAMADA_DA_FOTO.fundo }]}>
          <ActivityIndicator size="large" color={CAMADA_DA_FOTO.icone} accessibilityLabel="Enviando a foto" />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  palco: { alignItems: 'center' },
  borda: { borderWidth: 1 },
  camada: { alignItems: 'center', justifyContent: 'center' },
});
