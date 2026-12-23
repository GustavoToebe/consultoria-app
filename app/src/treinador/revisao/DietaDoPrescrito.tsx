import { ArrowLeftRight, Pill, Utensils } from 'lucide-react-native';
import { useId, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { algumValorParcial, opcaoDoTotalDoDia, textoDaAgua, totalDoDia, type TotaisComFibra } from '../../dominio/dieta';
import { inteiroComMilhar, SEM_DADO } from '../../dominio/formatos';
import type { GrupoPorMomento, LinhaDoPrescrito, RefeicaoDoPrescrito, SecaoDoPrescrito } from '../../dominio/prescritoDaAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { kcalNaTela, MACROS, MarcaDoMacro, TotalParaLeitor, valoresPorExtenso } from '../../ui/ValoresDaDieta';
import { Bloco, BlocosEmColunas, CabecalhoFixo, CabecalhoQueRecolhe, estiloDoTituloDoBloco, type AtalhoDoBloco, type BlocosRecolhiveis } from './BlocosDoPrescrito';

/**
 * A dieta, os suplementos e a medicação do "Prescrição no envio" (`docs/planos/prescricao-no-envio-22-12.md`): o total do dia
 * numa linha, as refeições em cartões lado a lado que abrem e fecham (nome, horário, kcal e macros da opção aberta) e cada
 * momento dos suplementos e da medicação num cartão fixo. A quantidade vem logo depois do nome, nunca na outra ponta.
 */

/**
 * Os atalhos das refeições, na ordem da tela, no chip das abas de sessão do editor: ícone de refeição, horário, nome e a kcal
 * da primeira opção na caixinha (sem itens, sem caixinha). No estreito (`curto`) o nome vira "R1" e o inteiro fica na dica.
 */
export const atalhosDasRefeicoes = (refeicoes: RefeicaoDoPrescrito[], curto: boolean): AtalhoDoBloco[] =>
  refeicoes.map((r) => {
    const kcal = r.opcoes[0]?.totais?.kcal ?? null;
    return {
      chave: r.chave, rotulo: r.atalho, titulo: r.nome, recolhivel: true, Icone: Utensils,
      apoio: curto ? null : r.horario, nome: curto ? r.atalho : r.nome, contagem: kcal === null ? null : kcalNaTela(kcal),
    };
  });

/** Os atalhos dos momentos dos suplementos e da medicação: nome do momento e quantos itens. Não recolhem. */
export const atalhosDosMomentos = (grupos: GrupoPorMomento[]): AtalhoDoBloco[] =>
  grupos.map((g) => ({ chave: g.chave, rotulo: g.momento, titulo: g.momento, recolhivel: false, Icone: Pill, nome: g.momento, contagem: g.itens.length }));

/** "1.623 kcal · P 120 · C 202 · G 38", gramas inteiras com a marca de cada macro; o leitor ouve a frase de `quem` por extenso. */
function LinhaDosValores({ totais: t, quem, forte }: { totais: TotaisComFibra; quem?: string; forte?: boolean }) {
  const { cores } = useTema();
  const inteiro = (v: number | null) => (v === null ? SEM_DADO : inteiroComMilhar(Math.round(v)));
  const estilo = [estilos.tabular, forte ? estilos.forte : null, { color: cores.texto }];
  return (
    <>
      <View aria-hidden style={estilos.valores}>
        <Texto variante="pequeno" style={estilo}>{`${inteiro(t.kcal)} kcal${t.kcal !== null && algumValorParcial(t) ? ' (parcial)' : ''}`}</Texto>
        {MACROS.map((m) => (
          <View key={m.chave} style={estilos.macro}>
            <MarcaDoMacro cor={m.cor} />
            <Texto variante="pequeno" style={estilo}>{`${m.curto} ${inteiro(t[m.chave])}`}</Texto>
          </View>
        ))}
      </View>
      {quem ? <TotalParaLeitor rotulo={quem} totais={t} /> : null}
    </>
  );
}

/**
 * Uma linha por item: o nome e, logo depois, a quantidade em destaque (descem juntos quando não cabem); embaixo, o que o
 * treinador escreveu. Quantidade ausente = "—", nunca inventada. Os substitutos abrem num popover.
 */
function Linhas({ linhas, vazio }: { linhas: LinhaDoPrescrito[]; vazio: string }) {
  const { cores } = useTema();
  if (linhas.length === 0) return <Texto variante="suave" style={estilos.semItens}>{vazio}</Texto>;
  return (
    <View role="list">
      {linhas.map((l, i) => (
        <View key={l.chave} role="listitem" testID="linha-do-prescrito" style={[estilos.item, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
          <View style={estilos.linha}>
            <Texto style={[estilos.nomeDoItem, { color: cores.texto }]}>{l.nome}</Texto>
            <Texto testID="quantidade" style={[estilos.quantidade, { color: l.detalhe ? cores.texto : cores.textoSuave }]}>{l.detalhe ?? SEM_DADO}</Texto>
            {l.substitutos?.length ? <Substitutos de={l.nome} textos={l.substitutos} /> : null}
          </View>
          {l.observacao ? <Texto variante="pequeno">{l.observacao}</Texto> : null}
        </View>
      ))}
    </View>
  );
}

function Substitutos({ de, textos }: { de: string; textos: string[] }) {
  const { cores } = useTema();
  const rotulo = textos.length === 1 ? '1 substituto' : `${textos.length} substitutos`;
  return (
    <DicaDeTexto rotulo={`${rotulo} de ${de}`} titulo={`Substitutos de ${de}`} texto={textos.join('; ')}
      itens={textos.map((texto) => ({ icone: ArrowLeftRight, texto }))} estiloDoAlvo={estilos.substitutos}
      desenho={({ aberto, sobre }) => (
        <>
          <ArrowLeftRight size={14} color={cores.textoSuave} strokeWidth={2} />
          <Texto variante="pequeno" style={{ color: aberto || sobre ? cores.texto : cores.textoSuave, textDecorationLine: 'underline' }}>{rotulo}</Texto>
        </>
      )} />
  );
}

/** Suplementos e medicação: um cartão por momento ("Primeira refeição"), no mesmo padrão das refeições. */
export function PorMomento({ grupos, estado, umaColuna }: { grupos: GrupoPorMomento[]; estado: BlocosRecolhiveis; umaColuna?: boolean }) {
  const { cores } = useTema();
  return (
    <BlocosEmColunas umaColuna={umaColuna} cartoes={grupos.map((g) => ({
      chave: g.chave, peso: 1.5 + g.itens.reduce((n, i) => n + (i.observacao ? 1.5 : 1), 0), conteudo: (
        <Bloco registrar={(no) => estado.registrar(g.chave, no)}>
          <CabecalhoFixo><Texto style={[estiloDoTituloDoBloco, { color: cores.texto }]}>{g.momento}</Texto></CabecalhoFixo>
          <View style={estilos.corpo}><Linhas linhas={g.itens} vazio="" /></View>
        </Bloco>
      ),
    }))} />
  );
}

/** O total do dia da variação (o mesmo do editor, `totalDoDia`: a primeira opção de cada refeição) e a água. */
function TotalDoDiaEmLinha({ secao, aguaLitros }: { secao: SecaoDoPrescrito; aguaLitros: number | null }) {
  const agua = textoDaAgua(aguaLitros);
  const comOpcoes = secao.refeicoes.some((r) => r.opcoes.length > 1);
  const rotulo = `Total do dia${comOpcoes ? ` (${opcaoDoTotalDoDia(secao.paraOTotal).nome})` : ''}`;
  if (secao.refeicoes.length === 0 && !agua) return null;
  return (
    <View testID="total-do-dia" style={estilos.total}>
      {secao.refeicoes.length > 0 ? (
        <>
          <Texto variante="rotulo" aria-hidden>{rotulo}</Texto>
          <LinhaDosValores totais={totalDoDia(secao.paraOTotal)} quem={rotulo} forte />
        </>
      ) : null}
      {agua ? <Texto variante="pequeno" style={estilos.tabular}>{`Água: ${agua}`}</Texto> : null}
    </View>
  );
}

/** A variação aberta (`secao`), com o seletor no topo quando há mais de uma. */
export function DietaDoPrescrito({ secoes, secao, aoMudarSecao, aguaLitros, estado, margem, umaColuna }: {
  secoes: SecaoDoPrescrito[]; secao: SecaoDoPrescrito; aoMudarSecao: (chave: string) => void;
  aguaLitros: number | null; estado: BlocosRecolhiveis; margem: number; umaColuna?: boolean;
}) {
  // Tab até uma refeição escondida sob o topo grudado: o navegador a traz para logo abaixo dele (WCAG 2.4.11).
  const abaixoDoTopo = { scrollMarginTop: margem } as unknown as ViewStyle;
  return (
    <View style={estilos.dieta}>
      {secoes.length > 1 ? (
        <Escolha descricao="Variação da dieta" valor={secao.chave} aoMudar={aoMudarSecao} opcoes={secoes.map((s) => ({ valor: s.chave, rotulo: s.rotulo ?? '' }))} />
      ) : null}
      <TotalDoDiaEmLinha secao={secao} aguaLitros={aguaLitros} />
      {secao.refeicoes.length === 0 ? <Texto variante="suave">Sem refeições nesta variação.</Texto> : (
        <BlocosEmColunas umaColuna={umaColuna} cartoes={secao.refeicoes.map((r) => ({
          chave: r.chave, peso: 2 + (r.opcoes[0]?.itens.length ?? 0) + (r.opcoes.length > 1 ? 1 : 0), conteudo: (
            <Bloco registrar={(no) => estado.registrar(r.chave, no)}>
              <Refeicao refeicao={r} aberto={!estado.fechados.has(r.chave)} aoAlternar={() => estado.alternar(r.chave)} estiloDoTitulo={abaixoDoTopo} />
            </Bloco>
          ),
        }))} />
      )}
    </View>
  );
}

function Refeicao({ refeicao: r, aberto, aoAlternar, estiloDoTitulo }: { refeicao: RefeicaoDoPrescrito; aberto: boolean; aoAlternar: () => void; estiloDoTitulo: ViewStyle }) {
  const { cores } = useTema();
  const id = `refeicao-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [escolhida, setEscolhida] = useState(0);
  const opcao = r.opcoes[escolhida] ?? r.opcoes[0];
  const totais = opcao?.totais ?? null;
  return (
    <>
      <CabecalhoQueRecolhe aberto={aberto} aoAlternar={aoAlternar} idDoCorpo={id} estiloDoTitulo={estiloDoTitulo}
        rotuloAcessivel={[r.nome, r.horario, totais ? valoresPorExtenso(totais) : null].filter(Boolean).join(', ')}>
        <View style={estilos.cabecalho}>
          <Texto style={[estiloDoTituloDoBloco, estilos.nomeDaRefeicao, { color: cores.texto }]}>
            {r.nome}
            {r.horario ? <Texto variante="suave" style={estilos.tabular}>{` · ${r.horario}`}</Texto> : null}
          </Texto>
          {totais ? <LinhaDosValores totais={totais} /> : null}
        </View>
      </CabecalhoQueRecolhe>
      {aberto ? (
        <View nativeID={id} style={estilos.corpo}>
          {r.opcoes.length > 1 ? (
            <View style={estilos.opcoes}>
              <Texto variante="rotulo" aria-hidden>Opção</Texto>
              <Escolha compacta descricao={`Opção de ${r.nome}`} valor={r.opcoes.indexOf(opcao)} aoMudar={setEscolhida}
                opcoes={r.opcoes.map((o, i) => ({ valor: i, rotulo: o.rotulo }))} />
            </View>
          ) : null}
          <Linhas linhas={opcao?.itens ?? []} vazio="Sem itens." />
        </View>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  dieta: { gap: espaco(1.5) },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5) },
  valores: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.25), rowGap: 2 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  corpo: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.5) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: 2 },
  nomeDaRefeicao: { flexShrink: 1 },
  item: { paddingVertical: espaco(1), gap: 2 },
  semItens: { paddingVertical: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  nomeDoItem: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  quantidade: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  // O alvo de 44 entra no recuo da linha (8 em cima e embaixo): a linha com substitutos fica só 8 px mais alta.
  substitutos: { minHeight: ALVO_TOQUE, marginVertical: -espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  tabular: { fontVariant: ['tabular-nums'] },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
});
