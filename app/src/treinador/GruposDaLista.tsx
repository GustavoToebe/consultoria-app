import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { gruposNaEsquerda } from '../dominio/gruposEmDuasColunas';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { IniciaisDePerfil } from '../ui/FotoDePerfil';
import { Texto } from '../ui/Texto';
import { useFaixaDeLargura } from '../ui/useFaixaDeLargura';

/**
 * Peças da lista de alunos em grupos, usadas por Alunos e por Sem registro (15/12: as duas telas com o mesmo desenho, sem
 * versão paralela): os cartões de grupo em uma ou duas colunas, a bolinha do grupo e a célula do aluno.
 */

/** Espaço entre os cartões de grupo (24 px, o da `Tela` entre blocos). */
export const VAO_DOS_GRUPOS = espaco(3);

/**
 * Os cartões de grupo, um embaixo do outro, ou em duas colunas quando cabem duas listas inteiras (`gruposNaEsquerda`, pela
 * largura da própria lista). Em duas colunas o último cartão de cada uma estica até a base da mais alta (sem faixa vazia,
 * 09/12): a borda fecha na mesma linha e o vazio fica dentro do cartão, embaixo da lista.
 */
export function GradeDeGrupos({ linhas, cartao, esmaecido, travado }: {
  /** Quantas linhas cada grupo tem, na ordem da tela (para equilibrar as colunas). */
  linhas: readonly number[];
  /** O cartão do grupo `i`; `ultimoDaColuna` = estica até a base (`estiloDoUltimo`). */
  cartao: (i: number, ultimoDaColuna: boolean) => ReactNode;
  /** Filtro novo carregando: as linhas à vista são do anterior. */
  esmaecido?: boolean;
  travado?: boolean;
}) {
  const { fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const naEsquerda = gruposNaEsquerda(linhas, largura, { vao: VAO_DOS_GRUPOS, fatorTexto });
  const indices = linhas.map((_, i) => i);
  return (
    <View onLayout={aoMedir} style={[estilos.lista, naEsquerda !== null ? estilos.duasColunas : null, esmaecido ? estilos.esmaecido : null]}
      pointerEvents={travado ? 'none' : 'auto'}>
      {naEsquerda === null ? indices.map((i) => cartao(i, false)) : (
        <>
          <View style={estilos.coluna}>{indices.slice(0, naEsquerda).map((i) => cartao(i, i === naEsquerda - 1))}</View>
          <View style={estilos.coluna}>{indices.slice(naEsquerda).map((i) => cartao(i, i === linhas.length - 1))}</View>
        </>
      )}
    </View>
  );
}

/** O estilo do último cartão de uma coluna (cresce até a base da coluna mais alta). */
export const estiloDoUltimo = (ultimoDaColuna: boolean) => (ultimoDaColuna ? { flexGrow: 1 } : undefined);

/** Bolinha na cor do grupo, na faixa do cartão; decorativa, porque o título já diz o grupo. */
export function BolinhaDoGrupo({ cor }: { cor: string }) {
  return <View accessible={false} aria-hidden style={[estilos.bolinha, { backgroundColor: cor }]} />;
}

/** Célula "Aluno": iniciais, nome em negrito (até 2 linhas) e, embaixo, os selos que a tela tiver. */
export function CelulaDoAluno({ nome, children }: { nome: string; children?: ReactNode }) {
  return (
    <View style={estilos.celulaAluno}>
      <IniciaisDePerfil nome={nome} tamanho={36} />
      <View style={estilos.nomeESelos}>
        <Texto variante="bloco" numberOfLines={2}>{nome}</Texto>
        {children}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: VAO_DOS_GRUPOS },
  duasColunas: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { flex: 1, minWidth: 0, gap: VAO_DOS_GRUPOS },
  esmaecido: { opacity: 0.6 },
  bolinha: { width: 10, height: 10, borderRadius: 5 },
  celulaAluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minWidth: 0 },
  nomeESelos: { flexShrink: 1, gap: espaco(0.5) },
});
