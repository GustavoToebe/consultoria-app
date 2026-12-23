import { Dumbbell, PersonStanding } from 'lucide-react-native';
import { useId } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { rotulosCompactosDosDias } from '../../dominio/chipsCompactos';
import type { DiaDoPrescrito, SeloDaSerie } from '../../dominio/prescritoDaAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useCorDaSerie } from '../../ui/CamadaDaSerie';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { ICONE_DA_SESSAO } from '../treino/ChipDaSessao';
import { Bloco, BlocosEmColunas, CabecalhoQueRecolhe, estiloDoTituloDoBloco, type AtalhoDoBloco, type BlocosRecolhiveis } from './BlocosDoPrescrito';

/**
 * O treino e a mobilidade do "Prescrição no envio" (`docs/planos/prescricao-no-envio-22-12.md`): cada sessão (ou seção da
 * mobilidade) um cartão que abre e fecha (nasce aberto, pedido do Gustavo, exceção à 4.8 do documento de design), em colunas,
 * com as séries em selos na cor do tipo, os mesmos do editor (`Selo categoria` pela preferência "Cor das séries"); as folgas
 * juntas num cartão baixo, no fim. O estado dos cartões fechados (`useBlocosRecolhiveis`) mora em quem desenha o painel: os
 * atalhos ficam no topo grudado e a lista embaixo.
 */

/**
 * Os atalhos das sessões, no chip das abas de sessão do editor: ícone do tipo, dia curto, nome e quantos exercícios; o nome
 * inteiro na dica. `nomeCompacto` ("Qui", "A") é o que o chip mostra quando os completos não cabem na faixa.
 */
export const atalhosDosDias = (dias: DiaDoPrescrito[], mobilidade = false): AtalhoDoBloco[] => {
  const compactos = rotulosCompactosDosDias(dias);
  return dias.map((d, i) => ({
    chave: d.chave, rotulo: d.atalho, titulo: d.titulo, recolhivel: true, nomeCompacto: compactos[i],
    Icone: mobilidade ? PersonStanding : ICONE_DA_SESSAO[d.tipo] ?? Dumbbell, apoio: d.dia, nome: d.nome, contagem: d.exercicios.length,
  }));
};

/** Altura estimada do cartão, para escolher a coluna (não muda ao fechar um cartão: ninguém troca de lugar). */
const peso = (d: DiaDoPrescrito) => 2 + d.exercicios.reduce((n, e) => n + 1.5 + (e.textos?.length ?? Math.max(1, Math.ceil(e.selos.length / 2))), 0);

/** As sessões, na ordem do plano, e as folgas no fim. */
export function DiasDoPrescrito({ dias, folgas = [], estado, margem, umaColuna }: {
  dias: DiaDoPrescrito[]; folgas?: string[]; estado: BlocosRecolhiveis; margem: number; umaColuna?: boolean;
}) {
  // Tab até um dia escondido sob o topo grudado: o navegador o traz para logo abaixo dele (WCAG 2.4.11).
  const abaixoDoTopo = { scrollMarginTop: margem } as unknown as ViewStyle;
  return (
    <BlocosEmColunas umaColuna={umaColuna} cartoes={[
      ...dias.map((d) => ({ chave: d.chave, peso: peso(d), conteudo: (
        <Bloco registrar={(no) => estado.registrar(d.chave, no)}>
          <BlocoDoDia dia={d} aberto={!estado.fechados.has(d.chave)} aoAlternar={() => estado.alternar(d.chave)} estiloDoTitulo={abaixoDoTopo} />
        </Bloco>
      ) })),
      ...(folgas.length > 0 ? [{ chave: 'folgas', peso: 1, conteudo: (
        <Bloco style={estilos.folgas}>
          <View testID="dias-de-folga">{folgas.map((f) => <Texto key={f} variante="suave" style={estilos.tabular}>{f}</Texto>)}</View>
        </Bloco>
      ) }] : []),
    ]} />
  );
}

function BlocoDoDia({ dia, aberto, aoAlternar, estiloDoTitulo }: { dia: DiaDoPrescrito; aberto: boolean; aoAlternar: () => void; estiloDoTitulo: ViewStyle }) {
  const { cores } = useTema();
  const id = `dia-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <>
      <CabecalhoQueRecolhe aberto={aberto} aoAlternar={aoAlternar} rotuloAcessivel={`${dia.titulo}, ${dia.totais}`} idDoCorpo={id} estiloDoTitulo={estiloDoTitulo}>
        <View style={estilos.cabecalho}>
          <Texto style={[estilos.titulo, { color: cores.texto }]}>{dia.titulo}</Texto>
          <Texto variante="pequeno" style={estilos.totais}>{dia.totais}</Texto>
        </View>
      </CabecalhoQueRecolhe>
      {aberto ? (
        dia.exercicios.length === 0 ? <Texto variante="suave" style={estilos.corpo}>Sem exercícios.</Texto> : (
          <View role="list" nativeID={id} style={[estilos.corpo, estilos.exercicios]}>
            {dia.exercicios.map((e) => (
              <View key={e.chave} role="listitem" style={estilos.exercicio}>
                <Texto style={[estilos.nome, { color: cores.texto }]}>{e.nome}</Texto>
                {e.textos ? e.textos.map((t, i) => <Texto key={i} variante="pequeno">{t}</Texto>) : e.selos.length === 0 ? <Texto variante="pequeno">Sem séries.</Texto> : (
                  <View style={estilos.selos}>{e.selos.map((s) => <SeloDaSerieNaTela key={s.chave} selo={s} />)}</View>
                )}
              </View>
            ))}
          </View>
        )
      ) : null}
    </>
  );
}

/**
 * Um grupo de séries: o selo curto na cor do tipo ("Working 2× 6–8 · 1 RIR" no PC, "WS 2× 6–8 · 1 RIR" no celular)
 * e o texto inteiro ("2x6 a 8 - Working set · 1 RIR") para o leitor de tela e, na web, na dica do mouse; o selo sai da
 * leitura para não ler "Aquec." e "WS". Também nas séries feitas do registro aberto da lista de treinos concluídos (11/12).
 */
export function SeloDaSerieNaTela({ selo }: { selo: SeloDaSerie }) {
  const { categoria } = useCorDaSerie(selo.cor);
  const comDica = (no: View | null) => elementoDaWeb(no)?.setAttribute('title', selo.dica);
  return (
    <View testID="selo-da-serie">
      <View ref={comDica} aria-hidden>
        <Selo texto={selo.texto} categoria={categoria ?? undefined} pilula />
      </View>
      <Texto style={estilos.soParaLeitor}>{selo.dica}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Sempre em duas linhas: na mesma linha de cartões, um nome comprido não deixa um cabeçalho mais alto que os outros.
  cabecalho: { gap: 2 },
  titulo: estiloDoTituloDoBloco,
  totais: { fontVariant: ['tabular-nums'] },
  folgas: { paddingVertical: espaco(1), paddingHorizontal: espaco(1.5) },
  tabular: { fontVariant: ['tabular-nums'] },
  corpo: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.5) },
  exercicios: { gap: espaco(2) },
  exercicio: { gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
