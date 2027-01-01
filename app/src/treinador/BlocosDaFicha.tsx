import { Fragment, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { abaixoDasColunas, colunaUnica, colunasDaAbaDados, colunasDoFormulario, formularioEmLinha, larguraMaximaDasColunas, ordemNumaColuna, pecaQueEstica, tetoDaColunaUnica, type ColunaDaAbaDados, type SecaoDosDados } from '../dominio/colunasDaFicha';
import type { BlocoDaFicha } from '../dominio/fichaDoAluno';
import { espaco, LARGURA_EDITOR_DE_CAMPOS } from '../tema/tokens';
import { useFaixaMedidaDaTela } from '../ui/Tela';
import { CartaoLesoes, useLesoes } from './CartaoLesoes';
import { MARCA_DO_QUE_FICA_EMBAIXO, marcaDaPecaMovel, marcaDeAssentando, useColunasEquilibradas } from './useColunasEquilibradas';

/**
 * Uma coluna da aba: as seções dos Dados que a abrem (postas pelo `DadosDoAluno`) e os blocos que vêm depois; `teto`, a largura
 * máxima dela; `noFormulario`, a proporção da coluna do formulário de edição que começa nela (`colunasDoFormulario`).
 */
export interface ColunaDaFicha {
  secoes: SecaoDosDados[]; blocos: ReactNode[]; proporcao: number; teto?: number; noFormulario?: number;
  /** A coluna do arranjo (nomes das peças): o `DadosDoAluno` escolhe por ela a seção que estica (`pecaQueEstica`) quando a coluna não tem bloco. */
  arranjo: ColunaDaAbaDados;
  /** O formulário de edição com os quatro cartões lado a lado (o mesmo valor em todas as colunas). */
  formularioEmLinha?: boolean;
}

const VAO = espaco(3);

/**
 * Arranjo da aba Ficha do aluno (Ficha › Dados; regra em `dominio/colunasDaFicha.colunasDaAbaDados`, planos
 * `docs/planos/ficha-dados-colunas-independentes.md` e `tela-larga-revisao-2.md`). A partir da faixa `normal` da `Tela`
 * (`useFaixaDaTela`, 4.10): duas colunas independentes, 3 para 2, cada uma uma pilha com o mesmo vão: Identificação ›
 * Contato e endereço › Redes sociais (sempre, 01/12) › Plano contratado à esquerda; Configuração do acompanhamento › Objetivo e observações › Acesso ao app ›
 * Prazo de acesso (24/12) à direita; e a Anamnese e o Histórico de lesões embaixo das duas, na largura delas (`abaixoDasColunas`). Com a largura medida da aba (`largura`, a do cabeçalho da ficha) para
 * três colunas (2560 e 3440 com o menu aberto), três pilhas: Identificação › Contato › Redes › Objetivo; Plano › Lesões;
 * Acompanhamento › Acesso › Prazo, com a Anamnese embaixo das três (15/12). As seções são do `DadosDoAluno`, que recebe as colunas (`colunas`). Numa coluna (faixa
 * `compacta`): os Dados e, depois, Lesões ativas › Plano › Acesso › Prazo › Anamnese › Histórico (as recuperadas). Só aparece o que
 * `blocos` traz (`blocosDaAba`); as lesões são buscadas uma vez aqui e repartidas. Em duas colunas com a esquerda vazia (na
 * edição, sem o Plano contratado), uma coluna só, com o Histórico, na largura que a esquerda teria (`colunaUnica`, 24/11).
 * Desde 30/12, "Objetivo e observações" e "Prazo de acesso" vão para a coluna que deixa todas terminarem mais perto, medida
 * uma vez com os dados na tela (`useColunasEquilibradas`).
 */
export function BlocosDaFicha({ alunoId, blocos, largura, editando, bloco, aoAssentar }: {
  alunoId: string; blocos: readonly BlocoDaFicha[];
  /** A ficha está editando os Dados: as seções saem das colunas (o formulário fica em cima). */
  editando: boolean;
  /** Largura medida da aba: decide entre duas e três colunas. */
  largura: number;
  /** As colunas pararam de se rearrumar (`useColunasEquilibradas`). */
  aoAssentar?: (assentado: boolean) => void;
  /**
   * `colunas` só chega ao `dadosDoAluno`, em duas ou três colunas; `esticar`, ao último bloco de cada coluna (o cartão cresce
   * até a base da linha, `pecaQueEstica`).
   */
  bloco: (b: BlocoDaFicha, colunas?: ColunaDaFicha[], esticar?: boolean) => ReactNode;
}) {
  const faixa = useFaixaMedidaDaTela();
  const tem = (b: BlocoDaFicha) => blocos.includes(b);
  const lesoes = useLesoes(tem('lesoes') ? alunoId : null);
  const raiz = useRef<View>(null);
  const { arranjo, aVista } = useColunasEquilibradas(raiz, faixa ? colunasDaAbaDados(faixa, largura, VAO, blocos) : null, { alunoId, largura, vao: VAO, parado: editando, medido: !!faixa, aoAssentar });
  // Sem a medida da `Tela`, espera: montar numa coluna e remontar em duas buscaria tudo de novo.
  if (!faixa) return null;
  const maximo = larguraMaximaDasColunas(arranjo, VAO, faixa);
  // Numa só (a esquerda vazia), na largura que a esquerda teria nas duas.
  const formulario = colunasDoFormulario(arranjo);
  const emLinha = formularioEmLinha(arranjo, Math.min(largura, maximo ?? largura), VAO);
  // Editando em três colunas, a das seções some (o formulário fica em cima) e as duas que sobram dividem a aba toda, sem teto.
  const teto = arranjo?.length === 3 ? (editando ? undefined : LARGURA_EDITOR_DE_CAMPOS) : colunaUnica(arranjo, editando) ? tetoDaColunaUnica(Math.min(largura, maximo ?? largura), VAO) : undefined;
  // Sem embrulho em volta do bloco: um que não desenha nada (as lesões fora do `CartaoLesoes`) não ocupa um vão da pilha.
  const colunas = arranjo?.map((c, i) => {
    // Com os Dados (texto B, 15/12; na edição também, 15/12) a sobra fica no fim da coluna; só o bloco sozinho nela estica
    // (na edição as seções não estão na coluna: o formulário fica em cima).
    const estica = !tem('dadosDoAluno') ? pecaQueEstica(c, editando, () => true)
      : (editando ? 0 : c.secoes.length) === 0 && c.blocos.length === 1 ? c.blocos[0] : null;
    return {
      secoes: c.secoes, proporcao: c.proporcao, teto, noFormulario: formulario?.[i], formularioEmLinha: emLinha, arranjo: c,
      blocos: c.blocos.map((b) => (b === 'lesoes'
        ? <CartaoLesoes key={b} alunoId={alunoId} carga={lesoes} parte="tudo" esticar={b === estica} />
        : b === 'prazoDeAcesso' ? <View key={b} style={b === estica ? estilos.cresce : undefined} {...marcaDaPecaMovel(b)}>{bloco(b, undefined, b === estica)}</View>
          : <Fragment key={b}>{bloco(b, undefined, b === estica)}</Fragment>)),
    };
  });
  return (
    // Em duas colunas (normal e larga) a aba ocupa a largura do conteúdo (D1, 25/11); em três, cada coluna para no editor de
    // campos; com a coluna única, ela e o Histórico (o formulário de edição tem a mesma largura da leitura, 25/11).
    <View ref={raiz} style={[estilos.aba, { maxWidth: maximo }]} {...marcaDeAssentando(aVista)}>
      {tem('dadosDoAluno') ? bloco('dadosDoAluno', colunas) : colunas ? <ColunasDaFicha colunas={colunas.map((c) => ({ conteudo: c.blocos, proporcao: c.proporcao, teto: c.teto }))} /> : null}
      {/* Embaixo das colunas, na largura delas somada (ou na da coluna única): a Anamnese (15/12) e, em duas colunas, o
          Histórico de lesões (24/11; em três, ele fica no meio, e a Anamnese ocupa as três, sem o teto de cada coluna). O embrulho fica sempre (a parte "tudo" sempre desenha), para
          não remontar ao entrar na edição. */}
      {abaixoDasColunas(arranjo, blocos).map((b) => (
        <View key={b} style={{ maxWidth: arranjo?.length === 3 ? undefined : teto }} {...MARCA_DO_QUE_FICA_EMBAIXO}>{b === 'lesoes' ? <CartaoLesoes alunoId={alunoId} carga={lesoes} parte="tudo" /> : bloco(b)}</View>
      ))}
      {!colunas ? ordemNumaColuna(blocos).map((p) => (
        p === 'lesoesAtivas' ? <CartaoLesoes key={p} alunoId={alunoId} carga={lesoes} parte="ativas" />
          : p === 'lesoesRecuperadas' ? <CartaoLesoes key={p} alunoId={alunoId} carga={lesoes} parte="recuperadas" />
            : <Fragment key={p}>{bloco(p)}</Fragment>
      )) : null}
    </View>
  );
}

/**
 * As colunas da aba (3:2 ou 1:1,2:1), alinhadas pelo topo (09/12). Na edição o último cartão de cada uma cresce até a base
 * (quem o desenha recebe `esticar`, `pecaQueEstica`); na leitura só o cartão sozinho numa coluna estica e, com dois ou mais,
 * a diferença fica no fim da coluna (15/12), com o vão de sempre entre eles. Coluna sem nada (a das seções, durante a edição) não é desenhada; a chave de cada uma é a posição no arranjo, então
 * as outras não remontam. Cada uma para no `teto` dela (em três, `LARGURA_EDITOR_DE_CAMPOS`; a coluna única, o da esquerda).
 */
export function ColunasDaFicha({ colunas }: {
  colunas: { conteudo: ReactNode[]; proporcao: number; teto?: number }[];
}) {
  return (
    // `colunasLivres` (15/12): as colunas podem acabar em alturas diferentes (a diferença fica no fim da mais curta); o
    // teste-guarda "sem faixa vazia" não as cobra (`e2e/sem-faixa-vazia/colunas.ts`).
    <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      {colunas.map((c, i) => (c.conteudo.length ? (
        <View key={`coluna-${i}`} style={[estilos.coluna, { flex: c.proporcao, maxWidth: c.teto }]}>{c.conteudo}</View>
      ) : null))}
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: VAO },
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  coluna: { minWidth: 0, gap: VAO },
  cresce: { flexGrow: 1 },
});
