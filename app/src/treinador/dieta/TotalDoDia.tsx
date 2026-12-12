import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { algumValorParcial, descricaoDoTotalDoDia, type ItemSemValor, textoItensSemValor, totalDoDia } from '../../dominio/dieta';
import { colunasDaGradeDeIndicadores, VAO_DA_GRADE } from '../../dominio/gradeDeIndicadores';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, PALETA_DA_FIBRA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Alerta } from '../../ui/Estados';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { useRolagem } from '../../ui/RolagemComTopo';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { AJUDA_DA_FIBRA_PARCIAL, AJUDA_DO_TOTAL_PARCIAL, type CorDoMacro, fibraParcial, gramasNaTela, kcalNaTela, MACROS, MarcaDoMacro } from '../../ui/ValoresDaDieta';
import { PorRefeicao } from './PorRefeicao';

/** Cartões do total: Calorias, os três macros e a Fibra. */
const CARTOES = 5;
/** Largura mínima de um cartão: "2010 kcal" e "245,5 g" no número grande (30) com o recuo. Abaixo disso, grade de 2 (ou 3). */
const MINIMO_DO_CARTAO = 150;

/**
 * "Total do dia" (opção A de cada refeição) em cartões (11/12, Gustavo: "só layout, dados de hoje"): Calorias, Proteína,
 * Carboidrato, Gordura e Fibra, cada um com o rótulo pequeno (a marca da cor no macro), o número grande e, quando soma só
 * os itens com valor, "parcial" embaixo (01/12). Os cinco dividem a linha toda quando cabem (`ui/GradeDeIndicadores`,
 * todos com a mesma altura); sem espaço (celular, a coluna fixa de 400 px do editor), 2 + 2 + 1, a Fibra sozinha na linha
 * de baixo, e o número menor. Kcal neutra; P, C, G e Fibra pintados na cor do macro (`ui/superficiePintada`; o número segue
 * neutro). "—" sem unidade quando nenhum item tem o valor (nunca zero). Embaixo, o "Por refeição" e o aviso âmbar dos
 * itens sem valor com "Mostrar o primeiro". Com variações, soma as `refeicoes` da variação aberta (`rotulo` no título).
 */
export function TotalDoDia({ refeicoes, rotulo, semValor, aoAbrirRefeicao, acoes }: {
  refeicoes: Refeicao[]; rotulo?: string | null; semValor: ItemSemValor[]; aoAbrirRefeicao: (uid: string) => void;
  /** À direita do título: o botão de recolher a 3ª coluna (10/12). */
  acoes?: ReactNode;
}) {
  const { rolarAte } = useRolagem();
  const { fatorTexto } = useTema();
  // A mesma conta da grade (mesma largura, mesmo mínimo): só para o número ficar menor quando os cinco não cabem numa linha.
  const { largura, aoMedir } = useFaixaDeLargura();
  const umaLinha = largura > 0 && colunasDaGradeDeIndicadores(largura, CARTOES, { minimo: MINIMO_DO_CARTAO, vao: VAO_DA_GRADE, fatorTexto }) === CARTOES;
  const t = totalDoDia(refeicoes);
  const parcial = fibraParcial(t);
  const nota = (m: keyof typeof t.parcial) => (t.parcial[m] ? 'parcial' : undefined);
  const lido = (m: keyof typeof t.parcial) => (t.parcial[m] ? ', parcial' : '');
  const primeiro = semValor[0];
  return (
    <Cartao faixa titulo={rotulo ? `Total do dia · ${rotulo.trim() || 'Variação sem nome'}` : 'Total do dia'} descricao={descricaoDoTotalDoDia(refeicoes)} acoes={acoes}>
      <View style={estilos.corpo}>
        <View style={estilos.totais}>
          <View role="list" onLayout={aoMedir} testID="cartoes-do-total">
            <GradeDeIndicadores minimo={MINIMO_DO_CARTAO}>
              <Ladrilho rotulo="Calorias" valor={t.kcal} unidade="kcal" nota={nota('kcal')} grande={umaLinha}
                acessivel={`Calorias: ${t.kcal === null ? kcalNaTela(t.kcal) : `${kcalNaTela(t.kcal)} kcal`}${lido('kcal')}`} />
              {MACROS.map((m) => (
                <Ladrilho key={m.chave} rotulo={m.nome} valor={t[m.chave]} unidade="g" cor={m.cor} nota={nota(m.chave)} grande={umaLinha}
                  acessivel={`${m.nome}: ${gramasNaTela(t[m.chave])}${lido(m.chave)}`} />
              ))}
              {/* Fibra (V089): não entra na kcal; "parcial" quando algum item não tem a fibra. */}
              <Ladrilho rotulo="Fibra" valor={t.fibra} unidade="g" cor="FIBRA" nota={parcial ? 'parcial' : undefined} grande={umaLinha}
                acessivel={`Fibra: ${gramasNaTela(t.fibra)}${parcial ? ', parcial' : ''}`} />
            </GradeDeIndicadores>
          </View>
          {algumValorParcial(t) ? <Texto variante="pequeno" cor="suave">{`Valores parciais: ${AJUDA_DO_TOTAL_PARCIAL.toLowerCase()}`}</Texto> : null}
          {parcial ? <Texto variante="pequeno" cor="suave">{`Fibra parcial: ${AJUDA_DA_FIBRA_PARCIAL.toLowerCase()}`}</Texto> : null}
        </View>
        {/* Com uma refeição só o "Por refeição" não aparece (uma barra cheia não diz nada). */}
        <PorRefeicao refeicoes={refeicoes} aoEscolher={(uid) => { aoAbrirRefeicao(uid); rolarAte([uid]); }} />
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

/** O número do cartão sem a unidade ("30,0", "2010"); "—" sem valor, e aí a unidade não aparece. */
const numeroDoLadrilho = (v: number | null, unidade: 'g' | 'kcal') => (unidade === 'kcal' ? kcalNaTela(v) : gramasNaTela(v).replace(/ g$/, ''));

/**
 * Um cartão do total: rótulo pequeno com a marca da cor em cima, o número grande embaixo e a nota "parcial". Com `cor`, o
 * fundo é pintado na cor do macro (sem identificação no tema, fica neutro); a Kcal é neutra. `grande`: os cinco numa linha
 * (número de 30, o `destaque` dos indicadores); senão 22. `flexGrow`: a célula da grade estica e todos da linha ficam com a
 * mesma altura.
 */
export function Ladrilho({ rotulo, valor, unidade, acessivel, cor, nota, grande }: {
  rotulo: string; valor: number | null; unidade: 'g' | 'kcal'; acessivel: string; cor?: CorDoMacro; nota?: string; grande: boolean;
}) {
  const { cores, identificacao, variante } = useTema();
  const tinta = !cor ? undefined : cor === 'FIBRA' ? (identificacao ? PALETA_DA_FIBRA[variante] : undefined) : identificacao?.[cor]?.cor;
  const p = tinta ? superficiePintada(tinta, cores.superficie2, variante, cores) : null;
  return (
    <View role="listitem" accessibilityLabel={acessivel}
      style={[estilos.ladrilho, grande ? estilos.ladrilhoGrande : null, { borderColor: p?.borda ?? cores.divisor }, p ? fundoPintado(p) : { backgroundColor: cores.superficie2 }]}>
      <View style={estilos.cabeca} aria-hidden>
        {cor ? <MarcaDoMacro cor={cor} /> : null}
        <Texto variante="rotulo" cor="suave" numberOfLines={1} style={estilos.flexivel}>{rotulo}</Texto>
      </View>
      <View style={estilos.linhaDoValor} aria-hidden>
        <Texto numerico style={grande ? estilos.numeroGrande : estilos.numero}>{numeroDoLadrilho(valor, unidade)}</Texto>
        {valor === null ? null : <Texto variante="pequeno" cor="suave">{unidade}</Texto>}
      </View>
      {nota ? <Texto variante="pequeno" cor="suave" aria-hidden>{nota}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Os cartões e as notas; embaixo, o "Por refeição" (o dobro do vão de dentro do grupo).
  corpo: { gap: espaco(2) },
  totais: { gap: espaco(1) },
  ladrilho: { flexGrow: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.5), gap: 2 },
  ladrilhoGrande: { paddingVertical: espaco(1.5), paddingHorizontal: espaco(2), gap: espaco(0.5) },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  flexivel: { flexShrink: 1 },
  // A unidade desce para a linha de baixo só quando o número não deixa espaço.
  linhaDoValor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(0.5) },
  numero: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  numeroGrande: { fontFamily: fontes.semi, fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  acaoDoAviso: { alignItems: 'flex-start', marginLeft: -espaco(1) },
});
