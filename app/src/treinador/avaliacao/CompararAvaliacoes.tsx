import { FileDown, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvaliacaoFisica } from '../../api/avaliacaoFisicaTipos';
import type { MetaDoPeso } from '../../api/tipos';
import { COMPARAR_MAXIMO, medidasPreenchidas, origemDa, unidadeDa } from '../../dominio/avaliacaoFisica';
import { diferencaEntre, escolhidasEmOrdem, idsDasDuasUltimas, maisRecentesPrimeiro } from '../../dominio/comparacaoDeAvaliacoes';
import { dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { NoPlano } from '../../ui/NoPlano';
import { Texto } from '../../ui/Texto';
import { corDaVariacao } from './apresentacao';
import { FotosComparadas } from './FotosDaAvaliacao';

interface Props {
  /** Nulo = o próprio aluno (as fotos vêm pela rota dele). */
  alunoId: string | null;
  avaliacoes: AvaliacaoFisica[];
  meta: MetaDoPeso | null | undefined;
  aoFechar: () => void;
  /** PDF do comparativo das datas escolhidas; nulo quando não aparece (aluno sem internet ou sem a marca). */
  pdf: {
    gerando: boolean;
    aoBaixar: (ids: string[]) => void;
    /** Nome da medida que a Evolução mostra (vai no PDF se a pessoa ligar); nulo sem medida. */
    grafico: string | null;
    incluirGrafico: boolean;
    aoIncluirGrafico: (v: boolean) => void;
  } | null;
}

const ORDINAIS = ['Primeira', 'Segunda', 'Terceira', 'Quarta', 'Quinta'];

/**
 * "Comparar" do histórico: de 2 a 5 datas (23/12), a diferença da mais nova menos a mais antiga, medida por medida (com a seta
 * e a cor da meta nas colunas que a têm), e o valor de cada data para conferir. Abre nas duas últimas; da 3ª à 5ª entram
 * pelo "Adicionar data" (que põe as
 * escolhas na ordem das datas) e saem pelo X. Uma escolha nunca oferece a data de outra. O "Baixar comparativo" leva as mesmas datas.
 * Folha média (resultado, P1).
 */
export function FolhaComparar({ alunoId, avaliacoes, meta, aoFechar, pdf }: Props) {
  const { cores } = useTema();
  const [ids, setIds] = useState(() => idsDasDuasUltimas(avaliacoes));
  const opcoes = maisRecentesPrimeiro(avaliacoes).map((a) => {
    const n = medidasPreenchidas(a.medidas);
    const quem = origemDa(a) === 'ALUNO' ? ' · informado pelo aluno' : '';
    return { valor: a.id, rotulo: dataParaTela(a.data), detalhe: `${n} ${n === 1 ? 'medida' : 'medidas'}${quem}` };
  });
  const linhas = diferencaEntre(avaliacoes, ids, meta);
  const escolhidas = escolhidasEmOrdem(avaliacoes, ids);
  const datas = escolhidas.map((a) => dataParaTela(a.data));
  const origensMistas = new Set(escolhidas.map(origemDa)).size > 1;
  const unidadesMistas = new Set(escolhidas.map(unidadeDa)).size > 1;
  const mais = datas.length > 2;
  const proxima = ids.length < COMPARAR_MAXIMO ? opcoes.find((o) => !ids.includes(o.valor)) : undefined;
  const escolha = (valor: string, i: number) => {
    const rotulo = `${ORDINAIS[i]} data`;
    const daqui = opcoes.filter((o) => o.valor === valor || !ids.includes(o.valor));
    return (
      <View key={i} style={[estilos.escolha, mais && estilos.escolhaDeVarias]}>
        <View style={estilos.campo}>
          <EscolhaSuspensa rotulo={rotulo} valor={valor} opcoes={daqui} aoMudar={(v) => setIds(ids.map((x, k) => (k === i ? v : x)))}
            titulo={`${rotulo}: escolher a data`} semBusca={daqui.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar data" textoVazio="Nenhuma data encontrada." />
        </View>
        {i >= 2 ? <IconeBotao Icone={X} rotulo={`Tirar a ${rotulo.toLowerCase()}`} moldura aoTocar={() => setIds(ids.filter((_, k) => k !== i))} /> : null}
      </View>
    );
  };

  return (
    <Folha
      visivel
      largura={LARGURA_FOLHA_LARGA}
      titulo="Comparar avaliações"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} />
          {pdf ? (
            <NoPlano funcionalidade="PDF">
              <Botao rotulo="Baixar comparativo" tipo="secundario" Icone={FileDown} carregando={pdf.gerando} aoTocar={() => pdf.aoBaixar(ids)} />
            </NoPlano>
          ) : null}
        </>
      }>
      <View style={estilos.escolhas}>{ids.map(escolha)}</View>
      {proxima ? <Botao rotulo="Adicionar data" tipo="secundario" tamanho="pequeno" Icone={Plus} style={estilos.adicionar} aoTocar={() => setIds(escolhidasEmOrdem(avaliacoes, [...ids, proxima.valor]).map((a) => a.id))} /> : null}
      {datas.length >= 2 ? <Texto variante="pequeno">Diferença = {datas[datas.length - 1]} menos {datas[0]}.{mais ? ` Valores de ${datas.join(' → ')}.` : ''}</Texto> : null}
      {origensMistas ? (
        <Texto variante="pequeno">
          Informado pelo aluno: {escolhidas.filter((a) => origemDa(a) === 'ALUNO').map((a) => dataParaTela(a.data)).join(', ')}. A diferença só sai entre datas da mesma origem.
        </Texto>
      ) : null}
      {unidadesMistas ? <Texto variante="pequeno">Centímetros e polegadas vão em linhas separadas, sem conversão.</Texto> : null}
      {linhas.length === 0 ? <Texto variante="suave">Nenhuma medida nas datas escolhidas.</Texto> : (
        <View accessibilityRole="list" accessibilityLabel="Diferença entre as datas" style={[estilos.lista, { borderColor: cores.divisor }]}>
          {linhas.map((l, i) => (
            <View key={`${l.chave}-${l.unidade}`} role="listitem" accessible
              accessibilityLabel={`${l.nome}: ${l.variacao.falado || 'sem variação calculada'}. ${l.valores.replace(/→/g, 'para')}.`}
              style={[estilos.linha, i < linhas.length - 1 ? { borderBottomWidth: 1, borderColor: cores.divisor } : null]}>
              <Texto style={estilos.nome}>{l.nome}</Texto>
              <View style={estilos.numeros}>
                <Texto numerico cor={l.variacao.tom === 'neutro' ? cores.texto : corDaVariacao(l.variacao.tom, cores)} style={estilos.forte}>{l.variacao.texto}</Texto>
                {mais ? null : <Texto variante="pequeno" numerico>{l.valores}</Texto>}
              </View>
              {/* Com 3 ou 4 datas os valores não cabem ao lado do nome no celular: a linha inteira embaixo. */}
              {mais ? <Texto variante="pequeno" numerico style={estilos.todosOsValores}>{l.valores}</Texto> : null}
            </View>
          ))}
        </View>
      )}
      <FotosComparadas alunoId={alunoId} avaliacoes={escolhidas} />
      {pdf?.grafico ? (
        <NoPlano funcionalidade="PDF">
          <Interruptor rotulo="Incluir o gráfico da medida no PDF" valor={pdf.incluirGrafico} aoMudar={pdf.aoIncluirGrafico}
            ajuda={`O gráfico de ${pdf.grafico.toLowerCase()}, só com as ${mais ? 'datas escolhidas' : 'duas datas'}.`} />
        </NoPlano>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  escolhas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  escolha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1), flexGrow: 1, flexBasis: 220, minWidth: 0 },
  // Com 4 datas, as quatro escolhas ainda cabem numa linha da folha no PC.
  escolhaDeVarias: { flexBasis: 170 },
  campo: { flex: 1, minWidth: 0 },
  adicionar: { alignSelf: 'flex-start' },
  lista: { borderTopWidth: 1, borderBottomWidth: 1 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2), paddingVertical: espaco(1), minHeight: 48 },
  todosOsValores: { width: '100%' },
  nome: { flex: 1, minWidth: 0 },
  numeros: { alignItems: 'flex-end' },
  forte: { fontFamily: fontes.semi },
});
