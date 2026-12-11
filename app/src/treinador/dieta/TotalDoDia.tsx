import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { algumValorParcial, descricaoDoTotalDoDia, type ItemSemValor, textoItensSemValor, totalDoDia } from '../../dominio/dieta';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, PALETA_DA_FIBRA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Alerta } from '../../ui/Estados';
import { useRolagem } from '../../ui/RolagemComTopo';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { AJUDA_DA_FIBRA_PARCIAL, AJUDA_DO_TOTAL_PARCIAL, type CorDoMacro, fibraParcial, gramasNaTela, kcalNaTela, MACROS, MarcaDoMacro } from '../../ui/ValoresDaDieta';
import { PorRefeicao } from './PorRefeicao';

/**
 * "Total do dia" (opção A de cada refeição) no formato do "Resumo da sessão" do treino (30/11): ladrilhos pequenos com o
 * número grande, Kcal neutra e P, C, G e Fibra pintados na cor do macro (`ui/superficiePintada`, a mesma do resumo; o
 * número segue neutro), e o "Por refeição" com as barras ao lado (faixa cheia, PC) ou embaixo (coluna fixa e celular).
 * "—" sem unidade quando nenhum item tem o valor (nunca zero); com só parte dos itens, a soma deles e "parcial" sob o
 * ladrilho, como a fibra (01/12). Item sem valor: aviso âmbar com "Mostrar o primeiro".
 * Com variações, soma as `refeicoes` da variação aberta (`rotulo` no título). A água saiu daqui: é configuração do plano.
 */
export function TotalDoDia({ refeicoes, rotulo, semValor, aoAbrirRefeicao, acoes }: {
  refeicoes: Refeicao[]; rotulo?: string | null; semValor: ItemSemValor[]; aoAbrirRefeicao: (uid: string) => void;
  /** À direita do título: o botão de recolher a 3ª coluna (10/12). */
  acoes?: ReactNode;
}) {
  const { rolarAte } = useRolagem();
  const t = totalDoDia(refeicoes);
  const parcial = fibraParcial(t);
  // Kcal e macros (hotfix de 01/12): a mesma legenda "parcial" da fibra sob cada ladrilho que soma só os itens com valor.
  const nota = (m: keyof typeof t.parcial) => (t.parcial[m] ? 'parcial' : undefined);
  const lido = (m: keyof typeof t.parcial) => (t.parcial[m] ? ', parcial' : '');
  const primeiro = semValor[0];
  return (
    <Cartao faixa titulo={rotulo ? `Total do dia · ${rotulo.trim() || 'Variação sem nome'}` : 'Total do dia'} descricao={descricaoDoTotalDoDia(refeicoes)} acoes={acoes}>
      <View style={estilos.faixa}>
        <View style={estilos.totais}>
          <View style={estilos.ladrilhos} role="list">
            <Ladrilho rotulo="Kcal" valor={t.kcal} unidade="kcal" nota={nota('kcal')} acessivel={`Calorias: ${t.kcal === null ? kcalNaTela(t.kcal) : `${kcalNaTela(t.kcal)} kcal`}${lido('kcal')}`} principal />
            {/* P, C, G e Fibra numa linha só, também na coluna de 400 px (a Kcal fica na linha de cima). */}
            <View style={estilos.macros}>
              {MACROS.map((m) => (
                <Ladrilho key={m.chave} rotulo={m.curto} valor={t[m.chave]} unidade="g" cor={m.cor} nota={nota(m.chave)} acessivel={`${m.nome}: ${gramasNaTela(t[m.chave])}${lido(m.chave)}`} />
              ))}
              {/* Fibra (V089): não entra na kcal; "(parcial)" quando algum item não tem a fibra. */}
              <Ladrilho rotulo="Fibra" valor={t.fibra} unidade="g" cor="FIBRA" nota={parcial ? 'parcial' : undefined}
                acessivel={`Fibra: ${gramasNaTela(t.fibra)}${parcial ? ', parcial' : ''}`} />
            </View>
          </View>
          {algumValorParcial(t) ? <Texto variante="pequeno" cor="suave">{`Valores parciais: ${AJUDA_DO_TOTAL_PARCIAL.toLowerCase()}`}</Texto> : null}
          {parcial ? <Texto variante="pequeno" cor="suave">{`Fibra parcial: ${AJUDA_DA_FIBRA_PARCIAL.toLowerCase()}`}</Texto> : null}
        </View>
        {/* Com uma refeição só o "Por refeição" não aparece (uma barra cheia não diz nada): sem a caixa, os totais ficam com a linha. */}
        {refeicoes.length > 1 ? (
          <View style={estilos.porRefeicao}>
            <PorRefeicao refeicoes={refeicoes} aoEscolher={(uid) => { aoAbrirRefeicao(uid); rolarAte([uid]); }} />
          </View>
        ) : null}
      </View>
      {primeiro ? (
        // Aviso, não erro: o total não soma esses itens (nada é inventado), e publicar não trava por isso.
        <Alerta tom="atencao" titulo={textoItensSemValor(semValor.length)}>
          <View style={estilos.acaoDoAviso}>
            <Botao rotulo="Mostrar o primeiro" rotuloAcessivel={`Mostrar o primeiro item sem valor: ${primeiro.nome || 'sem nome'}`} tipo="fantasma"
              aoTocar={() => { aoAbrirRefeicao(primeiro.refeicaoUid); rolarAte([primeiro.refeicaoUid]); }} />
          </View>
        </Alerta>
      ) : null}
    </Cartao>
  );
}

/** O número do ladrilho sem a unidade ("30,0", "2010"); "—" sem valor, e aí a unidade não aparece. */
const numeroDoLadrilho = (v: number | null, unidade: 'g' | 'kcal') => (unidade === 'kcal' ? kcalNaTela(v) : gramasNaTela(v).replace(/ g$/, ''));

/**
 * Um ladrilho do total, no desenho dos "Séries por tipo" do resumo do treino: rótulo pequeno com a marca da cor em cima e o
 * número grande embaixo. Com `cor`, o fundo é pintado na cor do macro (sem identificação no tema, fica neutro); a Kcal
 * (`principal`) é neutra e maior.
 */
function Ladrilho({ rotulo, valor, unidade, acessivel, cor, nota, principal }: {
  rotulo: string; valor: number | null; unidade: 'g' | 'kcal'; acessivel: string; cor?: CorDoMacro; nota?: string; principal?: boolean;
}) {
  const { cores, identificacao, variante } = useTema();
  const tinta = !cor ? undefined : cor === 'FIBRA' ? (identificacao ? PALETA_DA_FIBRA[variante] : undefined) : identificacao?.[cor]?.cor;
  const p = tinta ? superficiePintada(tinta, cores.superficie2, variante, cores) : null;
  return (
    <View role="listitem" accessibilityLabel={acessivel}
      style={[estilos.ladrilho, principal ? estilos.principal : null, { borderColor: p?.borda ?? cores.divisor }, p ? fundoPintado(p) : { backgroundColor: cores.superficie2 }]}>
      <View style={estilos.cabeca} aria-hidden>
        {cor ? <MarcaDoMacro cor={cor} /> : null}
        <Texto variante="pequeno" cor="suave" numberOfLines={1} style={estilos.flexivel}>{rotulo}</Texto>
      </View>
      <View style={estilos.linhaDoValor} aria-hidden>
        <Texto numerico style={principal ? estilos.numeroPrincipal : estilos.numero}>{numeroDoLadrilho(valor, unidade)}</Texto>
        {valor === null ? null : <Texto variante="pequeno" cor="suave">{unidade}</Texto>}
      </View>
      {nota ? <Texto variante="pequeno" cor="suave" aria-hidden>{nota}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Faixa cheia (PC abaixo de 1600 px): totais e "Por refeição" lado a lado; na coluna fixa e no celular, um embaixo do outro.
  // `stretch` (09/12, sem faixa vazia): lado a lado, os totais terminam na base do "Por refeição"; quebrados em duas linhas
  // (coluna fixa, celular), cada linha tem a própria altura e nada muda.
  faixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', columnGap: espaco(4), rowGap: espaco(2) },
  totais: { flexGrow: 1, flexShrink: 1, flexBasis: 340, maxWidth: 640, minWidth: 0, gap: espaco(1) },
  porRefeicao: { flexGrow: 1, flexShrink: 1, flexBasis: 300, maxWidth: 560, minWidth: 0 },
  // A Kcal sempre sozinha em cima e os quatro embaixo (30/11, correções). Ao lado do "Por refeição" (mais alto, cinco
  // refeições), o ladrilho da Kcal cresce até as duas colunas terminarem juntas, com o número no meio dele.
  ladrilhos: { flexGrow: 1, gap: espaco(1) },
  macros: { minWidth: 0, flexDirection: 'row', gap: espaco(1) },
  ladrilho: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, borderWidth: 1, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1), gap: 2 },
  // `auto`: na coluna, a base 0 do ladrilho deixaria a Kcal sem altura (o react-native-web zera a altura mínima).
  principal: { flexBasis: 'auto', paddingHorizontal: espaco(1.5), justifyContent: 'center' },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  flexivel: { flexShrink: 1 },
  // A unidade desce para a linha de baixo só quando o número não deixa espaço (390 px com valor de 3 dígitos).
  linhaDoValor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(0.5) },
  numero: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24 },
  numeroPrincipal: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  acaoDoAviso: { alignItems: 'flex-start', marginLeft: -espaco(1) },
});
