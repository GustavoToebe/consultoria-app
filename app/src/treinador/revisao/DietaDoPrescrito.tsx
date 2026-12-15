import { Pill, Utensils } from 'lucide-react-native';
import { useId } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { textoDaAgua, totalDoDia } from '../../dominio/dieta';
import { SEM_DADO } from '../../dominio/formatos';
import type { GrupoPorMomento, LinhaDoPrescrito, RefeicaoDoPrescrito, SecaoDoPrescrito } from '../../dominio/prescritoDaAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { gramasNaTela, kcalComParcial, kcalNaTela, MACROS, MarcaDoMacro, macroPorExtenso, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { Bloco, CabecalhoFixo, CabecalhoQueRecolhe, estiloDoTituloDoBloco, type AtalhoDoBloco, type BlocosRecolhiveis } from './BlocosDoPrescrito';

/**
 * A dieta, os suplementos e a medicação do "Prescrição no envio" (ajustes de 11/12): cada refeição um bloco que abre e
 * fecha, com o nome, o horário e a kcal da opção A (e os macros, já somados, embaixo dela) na faixa do cabeçalho; cada
 * momento dos suplementos e da medicação um bloco fixo. Os itens como antes: nome à esquerda, quantidade à direita.
 */

/**
 * Os atalhos das refeições, na ordem da tela, no chip das abas de sessão do editor: ícone de refeição, horário, nome
 * (com variações, "V2 · Almoço") e a kcal da opção A na caixinha (sem itens, sem caixinha). No estreito (`curto`) o nome
 * vira o rótulo curto ("R1"; com variações, "V2 R1") e o nome inteiro fica na dica.
 */
export const atalhosDasRefeicoes = (secoes: SecaoDoPrescrito[], curto: boolean): AtalhoDoBloco[] =>
  secoes.flatMap((s, i) => s.refeicoes.map((r) => ({
    chave: r.chave, rotulo: r.atalho, titulo: r.tituloDoAtalho, recolhivel: true, Icone: Utensils,
    apoio: curto ? null : r.horario,
    nome: curto ? r.atalho : secoes.length > 1 ? `V${i + 1} · ${r.nome}` : r.nome,
    contagem: r.totais && r.totais.kcal !== null ? kcalNaTela(r.totais.kcal) : null,
  })));

/** Os atalhos dos momentos dos suplementos e da medicação: nome do momento e quantos itens. Não recolhem. */
export const atalhosDosMomentos = (grupos: GrupoPorMomento[]): AtalhoDoBloco[] =>
  grupos.map((g) => ({ chave: g.chave, rotulo: g.momento, titulo: g.momento, recolhivel: false, Icone: Pill, nome: g.momento, contagem: g.itens.length }));

/**
 * Uma linha por item: o nome à esquerda (quebra sem empurrar) e a quantidade à direita, alinhada, em algarismos
 * tabulares da mesma fonte do texto; divisória suave entre os itens. Quantidade ausente = "—", nunca inventada.
 */
function Linhas({ linhas, vazio }: { linhas: LinhaDoPrescrito[]; vazio: string }) {
  const { cores } = useTema();
  if (linhas.length === 0) return <Texto variante="suave">{vazio}</Texto>;
  return (
    <View role="list">
      {linhas.map((l, i) => (
        <View key={l.chave} role="listitem" testID="linha-do-prescrito" style={[estilos.linha, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
          <Texto style={[estilos.nomeDoItem, { color: cores.texto }]}>{l.nome}</Texto>
          <Texto testID="quantidade" style={[estilos.quantidade, { color: l.detalhe ? cores.texto : cores.textoSuave }]}>{l.detalhe ?? SEM_DADO}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Suplementos e medicação: um bloco por momento ("Primeira refeição"), no mesmo padrão das refeições. */
export function PorMomento({ grupos, vazio, estado }: { grupos: GrupoPorMomento[]; vazio: string; estado: BlocosRecolhiveis }) {
  const { cores } = useTema();
  if (grupos.length === 0) return <Texto variante="suave">{vazio}</Texto>;
  return (
    <View style={estilos.blocos}>
      {grupos.map((g) => (
        <Bloco key={g.chave} registrar={(no) => estado.registrar(g.chave, no)}>
          <CabecalhoFixo><Texto style={[estiloDoTituloDoBloco, { color: cores.texto }]}>{g.momento}</Texto></CabecalhoFixo>
          <View style={estilos.corpo}><Linhas linhas={g.itens} vazio="" /></View>
        </Bloco>
      ))}
    </View>
  );
}

export function DietaDoPrescrito({ secoes, aguaLitros, estado, margem }: {
  secoes: SecaoDoPrescrito[]; aguaLitros: number | null; estado: BlocosRecolhiveis; margem: number;
}) {
  const { cores } = useTema();
  const agua = textoDaAgua(aguaLitros);
  // Tab até uma refeição escondida sob o topo grudado: o navegador a traz para logo abaixo dele (WCAG 2.4.11).
  const abaixoDoTopo = { scrollMarginTop: margem } as unknown as ViewStyle;
  return (
    <View style={estilos.secoes}>
      {secoes.map((s) => (
        <View key={s.chave} style={estilos.blocos}>
          {s.rotulo ? <Texto variante="secao" nivel={3}>{s.rotulo}</Texto> : null}
          {s.refeicoes.length === 0 ? <Texto variante="suave">Sem refeições.</Texto> : null}
          {s.refeicoes.map((r) => (
            <Bloco key={r.chave} registrar={(no) => estado.registrar(r.chave, no)}>
              <Refeicao refeicao={r} aberto={!estado.fechados.has(r.chave)} aoAlternar={() => estado.alternar(r.chave)} estiloDoTitulo={abaixoDoTopo} />
            </Bloco>
          ))}
          {s.refeicoes.length > 0 ? (
            <View style={[estilos.total, { borderTopColor: cores.divisor }]}>
              <Texto variante="rotulo">Total do dia (opção A)</Texto>
              <ValoresDaDieta totais={totalDoDia(s.paraOTotal)} inicio />
            </View>
          ) : null}
        </View>
      ))}
      {agua ? <Texto variante="pequeno" style={estilos.tabular}>{`Água: ${agua}`}</Texto> : null}
    </View>
  );
}

function Refeicao({ refeicao: r, aberto, aoAlternar, estiloDoTitulo }: { refeicao: RefeicaoDoPrescrito; aberto: boolean; aoAlternar: () => void; estiloDoTitulo: ViewStyle }) {
  const { cores } = useTema();
  const id = `refeicao-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const kcal = r.totais && r.totais.kcal !== null ? kcalComParcial(r.totais) : null;
  // Os macros já vêm somados com a kcal (`somar`); refeição sem nenhum deles não mostra a linha.
  const totais = r.totais;
  const macros = totais && MACROS.some((m) => totais[m.chave] !== null) ? totais : null;
  return (
    <>
      <CabecalhoQueRecolhe aberto={aberto} aoAlternar={aoAlternar} idDoCorpo={id} estiloDoTitulo={estiloDoTitulo}
        rotuloAcessivel={[r.nome, r.horario, kcal].filter(Boolean).join(', ')}>
        <View style={estilos.cabecalho}>
          <Texto style={[estiloDoTituloDoBloco, estilos.nomeDaRefeicao, { color: cores.texto }]}>
            {r.nome}
            {r.horario ? <Texto variante="suave" style={estilos.tabular}>{` · ${r.horario}`}</Texto> : null}
          </Texto>
          {kcal ? <Texto variante="pequeno" style={[estilos.tabular, { color: cores.texto }]}>{kcal}</Texto> : null}
        </View>
        {macros ? (
          <View style={estilos.macros}>
            {MACROS.map((m) => (
              <View key={m.chave} style={estilos.macro}>
                <MarcaDoMacro cor={m.cor} />
                <Texto variante="pequeno" style={estilos.tabular} aria-hidden>{`${m.curto} ${gramasNaTela(macros[m.chave])}`}</Texto>
                <Texto style={estilos.soParaLeitor}>{macroPorExtenso(m.nome, macros[m.chave])}</Texto>
              </View>
            ))}
          </View>
        ) : null}
      </CabecalhoQueRecolhe>
      {aberto ? (
        <View nativeID={id} style={[estilos.corpo, estilos.corpoDaRefeicao]}>
          <Linhas linhas={r.itens} vazio="Sem itens." />
          {r.outrasOpcoes > 0 ? <Texto variante="pequeno">{r.outrasOpcoes === 1 ? 'Mais 1 opção para o aluno escolher.' : `Mais ${r.outrasOpcoes} opções para o aluno escolher.`}</Texto> : null}
        </View>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  secoes: { gap: espaco(3) },
  blocos: { gap: espaco(1.5) },
  corpo: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  corpoDaRefeicao: { gap: espaco(0.5), paddingBottom: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(2) },
  nomeDaRefeicao: { flexShrink: 1 },
  macros: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: espaco(1.25), rowGap: 2, marginTop: 2 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(2), paddingVertical: espaco(1) },
  nomeDoItem: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20 },
  quantidade: { flexShrink: 0, textAlign: 'right', fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  tabular: { fontVariant: ['tabular-nums'] },
  total: { gap: espaco(0.5), paddingTop: espaco(1.5), borderTopWidth: 1 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
