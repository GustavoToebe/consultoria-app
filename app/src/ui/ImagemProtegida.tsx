import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, RAIO } from '../tema/tokens';
import { ErroApi } from '../api/cliente';
import { Texto } from './Texto';
import { useCarregar } from './useCarregar';

/**
 * Endereço que o componente de imagem entende, feito do `Blob` já baixado pela API (com token): na web um `blob:` da
 * página; no celular um `data:` na memória. Nunca vira arquivo no aparelho nem link direto para o bucket.
 */
export async function enderecoDaImagem(blob: Blob): Promise<string> {
  if (Platform.OS === 'web') return URL.createObjectURL(blob);
  return new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    leitor.readAsDataURL(blob);
  });
}

const soltar = (endereco: string | undefined) => {
  if (endereco?.startsWith('blob:')) URL.revokeObjectURL(endereco);
};

/**
 * Endereço de um `Blob` baixado (`enderecoDaImagem`), dono da vida dele: o `blob:` é criado aqui e solto quando o blob
 * muda ou o componente sai. Quem busca devolve o Blob, nunca o endereço: o `useCarregar` descarta a resposta que chega
 * depois de a chave mudar, e um endereço criado lá dentro ficaria preso na página (foto do aluno). Até o novo ficar pronto,
 * o anterior continua (a foto não pisca). `erro` = não deu para ler este blob (no celular, o `FileReader`).
 */
export function useEnderecoDoBlob(blob: Blob | undefined): { endereco: string | undefined; emDia: boolean; erro: boolean } {
  const [estado, setEstado] = useState<{ blob: Blob; endereco?: string; erro?: true }>();
  useEffect(() => {
    if (!blob) return;
    let vivo = true;
    enderecoDaImagem(blob).then(
      (endereco) => (vivo ? setEstado({ blob, endereco }) : soltar(endereco)),
      () => vivo && setEstado({ blob, erro: true }),
    );
    return () => {
      vivo = false;
    };
  }, [blob]);
  const endereco = estado?.endereco;
  useEffect(() => () => soltar(endereco), [endereco]);
  const emDia = blob !== undefined && estado?.blob === blob;
  return { endereco, emDia, erro: emDia && estado?.erro === true };
}

interface Props {
  /** Muda quando a imagem é outra (id da foto). */
  chave: string;
  carregar: () => Promise<Blob>;
  /** Texto para o leitor de tela. */
  descricao: string;
  tamanho?: number;
  /** Com `aoTocar` a miniatura vira botão (ex.: abrir ampliada). */
  aoTocar?: () => void;
  /** Retângulo em vez de quadrado (imagem de pergunta). */
  altura?: number;
  /** `contain` mostra a imagem inteira (escala, aparelho); padrão `cover` (foto em miniatura). */
  ajuste?: 'cover' | 'contain';
  /**
   * A caixa segue a proporção da imagem depois de carregada (largura = `tamanho`; até `alturaMaxima`): imagem de
   * referência inteira, sem faixas vazias em volta. Antes de carregar, usa `altura`.
   */
  proporcional?: boolean;
  alturaMaxima?: number;
  /**
   * Quem usa já envolve a miniatura num botão (abrir a foto): no erro ela mostra só o aviso, sem outro botão dentro dele.
   * Tentar de novo fica com o que o botão de fora abre (o visualizador baixa a foto de novo).
   */
  dentroDeBotao?: boolean;
  /** O que dizer quando o arquivo não existe mais (404): sem "Tentar de novo", que não traria nada. */
  textoSemArquivo?: string;
}

/** Miniatura de foto que só existe atrás da API: baixa com o token, mostra e solta o endereço ao sair da tela. */
export function ImagemProtegida({ chave, carregar, descricao, tamanho = 96, aoTocar, altura, ajuste = 'cover', proporcional, alturaMaxima, dentroDeBotao, textoSemArquivo }: Props) {
  const { cores } = useTema();
  const [razao, setRazao] = useState<number | null>(null);
  const baixada = useCarregar(chave, carregar);
  const lida = useEnderecoDoBlob(baixada.dados);
  const endereco = lida.endereco;
  const erro = baixada.erro ?? (lida.erro || undefined);
  const carregando = baixada.carregando || !lida.emDia;
  const recarregar = baixada.recarregar;
  const alturaDaCaixa = proporcional && razao ? Math.min(alturaMaxima ?? Number.POSITIVE_INFINITY, Math.round(tamanho / razao)) : altura ?? tamanho;
  const caixa = [estilos.caixa, { width: tamanho, height: alturaDaCaixa, maxWidth: '100%' as const, borderColor: cores.divisor, backgroundColor: cores.superficie2 }];
  const sumiu = !!textoSemArquivo && erro instanceof ErroApi && erro.status === 404;
  if (erro && (dentroDeBotao || sumiu)) {
    return (
      <View style={[caixa, estilos.centro]}>
        <Texto variante="pequeno" style={{ textAlign: 'center' }}>{sumiu ? textoSemArquivo : 'Não carregou'}</Texto>
      </View>
    );
  }
  if (erro) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${descricao}: não foi possível carregar. Tocar para tentar de novo`}
        onPress={recarregar} style={[caixa, estilos.centro]}>
        <Texto variante="pequeno" style={{ textAlign: 'center' }}>Tentar de novo</Texto>
      </Pressable>
    );
  }
  if (carregando || !endereco) {
    return <View accessibilityRole="progressbar" accessibilityLabel={`Carregando: ${descricao}`} style={caixa} />;
  }
  const imagem = <Image source={{ uri: endereco }} cachePolicy="none" accessibilityLabel={descricao} contentFit={ajuste} style={estilos.imagem}
    onLoad={proporcional ? (e) => { const { width, height } = e.source; if (width > 0 && height > 0) setRazao(width / height); } : undefined} />;
  return aoTocar ? (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={descricao} onPress={aoTocar}
      style={[caixa, { minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE }]}>{imagem}</Pressable>
  ) : (
    <View style={caixa}>{imagem}</View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 4 },
  imagem: { width: '100%', height: '100%' },
});
