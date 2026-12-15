import { Dumbbell } from 'lucide-react-native';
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
import { Bloco, CabecalhoQueRecolhe, estiloDoTituloDoBloco, type AtalhoDoBloco, type BlocosRecolhiveis } from './BlocosDoPrescrito';

/**
 * O treino do "Prescrição no envio" (`docs/planos/prescricao-no-envio-10-12.md`): cada dia um bloco que abre e fecha
 * (nasce aberto, pedido do Gustavo, exceção à 4.8 do documento de design), o dia de folga num bloco de uma linha e as
 * séries de cada exercício em selos na cor do tipo, os mesmos do editor (`Selo categoria` pela preferência "Cor das
 * séries"). O estado dos dias fechados (`useBlocosRecolhiveis`) mora em quem desenha o painel: os atalhos ficam no topo
 * grudado e a lista embaixo.
 */

/**
 * Os atalhos dos dias, no chip das abas de sessão do editor: ícone do tipo, dia curto, nome e quantos exercícios (o
 * `DESCANSO` sem contagem); o nome inteiro na dica; a folga apagada e sem abrir. `nomeCompacto` ("Qui", "A") é o que o
 * chip mostra quando os completos não cabem na faixa.
 */
export const atalhosDosDias = (dias: DiaDoPrescrito[]): AtalhoDoBloco[] => {
  const compactos = rotulosCompactosDosDias(dias);
  return dias.map((d, i) => ({
    chave: d.chave, rotulo: d.atalho, titulo: d.titulo, apagado: d.folga, recolhivel: !d.folga, nomeCompacto: compactos[i],
    Icone: ICONE_DA_SESSAO[d.tipo] ?? Dumbbell, apoio: d.dia, nome: d.nome, contagem: d.descanso ? null : d.exercicios.length,
  }));
};

/** As chaves dos dias que abrem e fecham (a folga é uma linha). */
export const blocosDosDias = (dias: DiaDoPrescrito[]) => dias.filter((d) => !d.folga).map((d) => d.chave);

/** Os dias, na ordem do plano, cada um num bloco. */
export function DiasDoPrescrito({ dias, estado, margem }: { dias: DiaDoPrescrito[]; estado: BlocosRecolhiveis; margem: number }) {
  // Tab até um dia escondido sob o topo grudado: o navegador o traz para logo abaixo dele (WCAG 2.4.11).
  const abaixoDoTopo = { scrollMarginTop: margem } as unknown as ViewStyle;
  if (dias.length === 0) return <Texto variante="suave">O treino publicado não tem divisões.</Texto>;
  return (
    <View style={estilos.lista}>
      {dias.map((d) => (
        <Bloco key={d.chave} registrar={(no) => estado.registrar(d.chave, no)}>
          {d.folga
            ? <Texto variante="suave" testID="dia-de-folga" style={estilos.folga}>{d.linhaDaFolga}</Texto>
            : <BlocoDoDia dia={d} aberto={!estado.fechados.has(d.chave)} aoAlternar={() => estado.alternar(d.chave)} estiloDoTitulo={abaixoDoTopo} />}
        </Bloco>
      ))}
    </View>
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
                {e.selos.length === 0 ? <Texto variante="pequeno">Sem séries.</Texto> : (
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
 * Um grupo de séries: o selo curto na cor do tipo ("2× 6–8 · Working set · 1 RIR" no PC, "2× 6–8 · WS · 1 RIR" no celular)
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
  lista: { gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1) },
  titulo: { ...estiloDoTituloDoBloco, flexShrink: 1, flexGrow: 1 },
  totais: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  folga: { paddingVertical: espaco(1), paddingHorizontal: espaco(1.5), fontVariant: ['tabular-nums'] },
  corpo: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.5) },
  exercicios: { gap: espaco(2) },
  exercicio: { gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
