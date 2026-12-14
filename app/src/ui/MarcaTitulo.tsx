import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { urlDaApi } from '../api/cliente';
import type { Fonte, Marca } from '../api/tipos';
import { NOME_DO_PRODUTO } from '../dominio/produto';
import { useFamiliaCarregada } from '../tema/fontesDaMarca';
import { useTema } from '../tema/TemaProvider';
import { fontes, marcaParaTitulo } from '../tema/tokens';
import { useFundoDaArea } from './fundoDaArea';
import { Texto } from './Texto';

/**
 * Marca do treinador: a logo (se houver) ou o nome da consultoria. Com a fonte "Metal" o nome sai em Metal Mania
 * (o Saraiva gosta de logo estilo death/black metal). O nome usa a cor da marca em variante legível sobre o fundo
 * (`marcaParaTexto`). `nivel` faz dele o título da tela para o leitor de tela (h1 nas telas públicas e do aluno).
 */
export function MarcaTitulo({ marca, tamanho = 'medio', nivel, fundo }: {
  marca: Marca | null;
  tamanho?: 'pequeno' | 'medio' | 'grande';
  nivel?: 1 | 2 | 3;
  /** Fundo onde o nome fica, quando não é o da área (`useFundoDaArea`): a prévia da Marca desenha a paleta escolhida. */
  fundo?: string;
}) {
  const { cores, marca: doTema } = useTema();
  const daArea = useFundoDaArea();
  // A fonte de estilo carrega aqui, quando o nome aparece (sessão ou página pública); até lá, a Geist em negrito.
  const familia = useFamiliaCarregada(marca && !marca.logoUrl ? FAMILIAS[marca.fonteTitulo] ?? fontes.negrito : undefined);
  const grande = tamanho === 'grande';
  const pequeno = tamanho === 'pequeno';
  if (!marca) {
    return <Texto variante="titulo" nivel={nivel}>{NOME_DO_PRODUTO}</Texto>;
  }
  // A cor da própria marca (na tela de convite, antes do login, o tema ainda é neutro), legível contra o fundo onde o nome
  // fica: o da área (Cabeçalho, início do aluno e telas públicas ficam direto na `Tela`). A cor de sempre (contra a
  // `superficie3`) fica onde já passa nesse fundo (Claro, Escuro); na Areia, onde dava 4,19:1, vale a medida contra ele.
  const cor = marcaParaTitulo(marca.corPrimaria || doTema, fundo ?? daArea, fundo ?? cores.superficie3);
  if (marca.logoUrl) {
    return (
      <View accessibilityRole="image" accessibilityLabel={marca.nome}>
        <Image
          source={{ uri: urlDaApi(marca.logoUrl) }}
          style={grande ? estilos.logoGrande : pequeno ? estilos.logoPequena : estilos.logo}
          contentFit="contain"
          contentPosition={grande ? 'center' : 'left'}
        />
      </View>
    );
  }
  const metal = marca.fonteTitulo === 'METAL';
  return (
    <Texto
      nivel={nivel}
      numberOfLines={2}
      style={[
        { color: cor, fontFamily: familia },
        grande ? estilos.nomeGrande : pequeno ? estilos.nomePequeno : estilos.nome,
        metal && estilos.nomeMetal,
      ]}>
      {marca.nome}
    </Texto>
  );
}

/**
 * Família de cada fonte do nome da consultoria (a Padrão é a Geist em negrito). Vale no app, no menu e na prévia do e-mail;
 * o PDF e o e-mail de verdade não usam a fonte do nome (o PDF tem a fonte do modelo; o e-mail, a do sistema).
 */
export const FAMILIAS: Record<Fonte, string> = {
  PADRAO: fontes.negrito,
  METAL: fontes.metal,
  ESPORTIVA: fontes.esportiva,
  CONDENSADA: fontes.condensada,
  BLOCO: fontes.bloco,
  IMPACTO: fontes.impacto,
  VELOCIDADE: fontes.velocidade,
  TECNICA: fontes.tecnica,
  MILITAR: fontes.militar,
  GOTICA: fontes.gotica,
  PINCEL: fontes.pincel,
  UNIVERSITARIA: fontes.universitaria,
  ELEGANTE: fontes.elegante,
  ARREDONDADA: fontes.arredondada,
  FUTURISTA: fontes.futurista,
  QUADRINHOS: fontes.quadrinhos,
};

const estilos = StyleSheet.create({
  // Logo em selo (quase quadrada, como a do Saraiva Team) precisa de altura para o nome ser legível.
  logo: { height: 64, width: 160 },
  // Topo das telas públicas: a logo centrada na largura da coluna (as logos têm margem transparente própria, e à
  // esquerda ela ficava recuada e solta do título).
  logoGrande: { height: 144, width: '100%' },
  // Linha de topo do início do aluno: a marca discreta ao lado da foto.
  logoPequena: { height: 44, width: 120 },
  nome: { fontSize: 22, lineHeight: 28 },
  nomePequeno: { fontSize: 18, lineHeight: 24 },
  nomeGrande: { fontSize: 34, lineHeight: 42 },
  nomeMetal: { letterSpacing: 1 },
});
