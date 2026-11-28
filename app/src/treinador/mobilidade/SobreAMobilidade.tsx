import { StyleSheet, View } from 'react-native';

import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';

/** Limite das orientações (o `@Size(max = 2000)` de `receitas/ConteudoMobilidade` na API). */
const ORIENTACOES_MAXIMO = 2000;

/**
 * Orientações do plano ou do modelo de mobilidade: um campo normal que acompanha o texto, de 3 a 8 linhas (depois rola), até
 * 2.000 caracteres (28/11). No plano do aluno fica na largura de leitura; no "Sobre o modelo", na largura toda do cartão
 * (`larguraToda`), sem vão vazio ao lado.
 */
export function OrientacoesDaMobilidade({ valor, aoMudar, larguraToda = false }: { valor: string; aoMudar: (orientacoes: string) => void; larguraToda?: boolean }) {
  return (
    <View style={larguraToda ? null : estilos.leitura}>
      <CampoQueCresce rotulo="Orientações (opcional)" valor={valor} linhas={3} maximoDeLinhas={8} maxLength={ORIENTACOES_MAXIMO}
        ajuda="O aluno lê antes das seções." aoMudar={aoMudar} />
    </View>
  );
}

/**
 * O cartão "Sobre o modelo" dos modelos do Planejamento (`EditorModelo`; 28/11): Nome (1/3) e Descrição (2/3) na mesma
 * linha, alinhados pelo topo, empilhados quando o cartão não tem ~620 px; a Descrição nasce com 1 linha, da altura do Nome,
 * e cresce até 4. Na mobilidade (`orientacoes`), embaixo, as Orientações na largura toda do cartão. Na mobilidade ele mora
 * na coluna da seção, acima dela, e é o 1º item do índice (`SecoesDeMobilidade`). Nome e descrição são da receita (o
 * `EditorModelo` os guarda); as orientações, do conteúdo.
 */
export function SobreOModelo({ nome, descricao, maximoDaDescricao, erroDoNome, orientacoes, aoMudarNome, aoMudarDescricao }: {
  nome: string;
  descricao: string;
  maximoDaDescricao: number;
  erroDoNome: string | null;
  /** Só a mobilidade tem orientações. */
  orientacoes?: { valor: string; aoMudar: (orientacoes: string) => void };
  aoMudarNome: (nome: string) => void;
  aoMudarDescricao: (descricao: string) => void;
}) {
  return (
    <Cartao titulo="Sobre o modelo">
      <View style={estilos.campos}>
        <View style={estilos.nome}>
          <Campo rotulo="Nome do modelo" valor={nome} aoMudar={aoMudarNome} maxLength={120} erro={erroDoNome} />
        </View>
        <View style={estilos.descricao}>
          <CampoQueCresce rotulo="Descrição (opcional)" valor={descricao} linhas={1} maximoDeLinhas={4} maxLength={maximoDaDescricao} aoMudar={aoMudarDescricao} />
        </View>
      </View>
      {orientacoes ? <OrientacoesDaMobilidade valor={orientacoes.valor} aoMudar={orientacoes.aoMudar} larguraToda /> : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  // Sem teto (28/11): os dois campos dividem a linha inteira do cartão.
  campos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(2), rowGap: espaco(2) },
  // 1/3 e 2/3 exatos: a base e o crescimento na mesma razão (1 : 2). Abaixo de 600 + o vão a Descrição desce.
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  descricao: { flexGrow: 2, flexShrink: 1, flexBasis: 400, minWidth: 0 },
});
