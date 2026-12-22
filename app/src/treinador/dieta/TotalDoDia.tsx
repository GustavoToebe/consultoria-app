import { ArrowRight, Info, TriangleAlert } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { algumValorParcial, descricaoDoTotalDoDia, type ItemSemValor, linksDoAviso, textoItensSemValor, totalDoDia } from '../../dominio/dieta';
import { inteiroComMilhar } from '../../dominio/formatos';
import { colunasDaGradeDeIndicadores, VAO_DA_GRADE } from '../../dominio/gradeDeIndicadores';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, PALETA_DA_FIBRA } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Alerta } from '../../ui/Estados';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { useRolagem } from '../../ui/RolagemComTopo';
import { sobre } from '../../ui/sobre';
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
 * itens sem valor, com um link para cada ("Frutas · Lanche da manhã", até 5 e "e mais N"; 14/12), na largura do conteúdo.
 * As notas de parcial ficam no ⓘ ao lado do título. Com variações, soma as `refeicoes` da variação aberta (`rotulo` no título).
 */
export function TotalDoDia({ refeicoes, rotulo, semValor, aoAbrirRefeicao, aoIrAoItem, acoes }: {
  refeicoes: Refeicao[]; rotulo?: string | null; semValor: ItemSemValor[]; aoAbrirRefeicao: (uid: string) => void;
  /** Link do aviso: abre o item sem valor (sem ele, leitura, os itens ficam só listados). */
  aoIrAoItem?: (refeicaoUid: string, itemUid: string) => void;
  /** À direita do título: o botão de recolher a 3ª coluna (10/12). */
  acoes?: ReactNode;
}) {
  const { rolarAte } = useRolagem();
  const { fatorTexto, cores } = useTema();
  // A mesma conta da grade (mesma largura, mesmo mínimo): só para o número ficar menor quando os cinco não cabem numa linha.
  const { largura, aoMedir } = useFaixaDeLargura();
  const umaLinha = largura > 0 && colunasDaGradeDeIndicadores(largura, CARTOES, { minimo: MINIMO_DO_CARTAO, vao: VAO_DA_GRADE, fatorTexto }) === CARTOES;
  const t = totalDoDia(refeicoes);
  const parcial = fibraParcial(t);
  const nota = (m: keyof typeof t.parcial) => (t.parcial[m] ? 'parcial' : undefined);
  const lido = (m: keyof typeof t.parcial) => (t.parcial[m] ? ', parcial' : '');
  const { links, mais } = linksDoAviso(semValor);
  // As notas de parcial (antes duas linhas soltas embaixo dos cartões) viram a lista do ⓘ do título (14/12). O ⓘ abre a
  // lista logo abaixo do título, no fluxo: um balão por cima ficaria embaixo da descrição e dos cartões (cada `View` da web
  // é um contexto de empilhamento, e a linha do título do `Cartao` não sobe de camada).
  const [notasAbertas, setNotasAbertas] = useState(false);
  const notas = [
    algumValorParcial(t) ? { texto: `Valores parciais: ${AJUDA_DO_TOTAL_PARCIAL.toLowerCase()}`, fibra: false } : null,
    parcial ? { texto: `Fibra parcial: ${AJUDA_DA_FIBRA_PARCIAL.toLowerCase()}`, fibra: true } : null,
  ].filter((n): n is { texto: string; fibra: boolean } => n !== null);
  const dica = notas.length ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Sobre o total parcial" aria-expanded={notasAbertas}
      accessibilityState={{ expanded: notasAbertas }} onPress={() => setNotasAbertas((a) => !a)} style={estilos.alvoDaDica}>
      {(estado) => (
        <View style={[estilos.desenhoDaDica, { backgroundColor: sobre(estado) || notasAbertas ? cores.sobre : 'transparent' }]}>
          <Info size={18} color={notasAbertas ? cores.texto : cores.textoSuave} strokeWidth={2} />
        </View>
      )}
    </Pressable>
  ) : undefined;
  return (
    <Cartao faixa titulo={rotulo ? `Total do dia · ${rotulo.trim() || 'Variação sem nome'}` : 'Total do dia'} descricao={descricaoDoTotalDoDia(refeicoes)} acoes={acoes} aoLadoDoTitulo={dica}>
      <View style={estilos.corpo}>
        {notasAbertas && notas.length ? (
          <View role="list" testID="notas-do-total" style={estilos.notas}>
            {notas.map((n) => (
              <View role="listitem" key={n.texto} style={estilos.nota}>
                <View style={estilos.iconeDaNota} aria-hidden>{n.fibra ? <MarcaDoMacro cor="FIBRA" /> : <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.25} />}</View>
                <Texto variante="pequeno" style={estilos.flexivel}>{n.texto}</Texto>
              </View>
            ))}
          </View>
        ) : null}
        <View style={estilos.totais}>
          <View role="list" onLayout={aoMedir} testID="cartoes-do-total">
            <GradeDeIndicadores minimo={MINIMO_DO_CARTAO}>
              <Ladrilho rotulo="Calorias" valor={t.kcal} unidade="kcal" nota={nota('kcal')} grande={umaLinha}
                acessivel={`Calorias: ${t.kcal === null ? kcalNaTela(t.kcal) : `${inteiroComMilhar(Math.round(t.kcal))} kcal`}${lido('kcal')}`} />
              {MACROS.map((m) => (
                <Ladrilho key={m.chave} rotulo={m.nome} valor={t[m.chave]} unidade="g" cor={m.cor} nota={nota(m.chave)} grande={umaLinha}
                  acessivel={`${m.nome}: ${gramasNaTela(t[m.chave])}${lido(m.chave)}`} />
              ))}
              {/* Fibra (V089): não entra na kcal; "parcial" quando algum item não tem a fibra. */}
              <Ladrilho rotulo="Fibra" valor={t.fibra} unidade="g" cor="FIBRA" nota={parcial ? 'parcial' : undefined} grande={umaLinha}
                acessivel={`Fibra: ${gramasNaTela(t.fibra)}${parcial ? ', parcial' : ''}`} />
            </GradeDeIndicadores>
          </View>
        </View>
        {/* Com uma refeição só o "Por refeição" não aparece (uma barra cheia não diz nada). */}
        <PorRefeicao refeicoes={refeicoes} aoEscolher={(uid) => { aoAbrirRefeicao(uid); rolarAte([uid]); }} />
      </View>
      {links.length ? (
        // Aviso, não erro: o total não soma esses itens (nada é inventado), e publicar não trava por isso. Na largura do
        // conteúdo (regra "sem faixa vazia"); cada link abre o item, com o foco em "Trocar alimento".
        <View testID="aviso-sem-valor">
          <Alerta tom="atencao" titulo={textoItensSemValor(semValor.length)}>
            <View role="list" style={estilos.links}>
              {links.map((l) => {
                // Uma linha por item, dentro da caixa (15/12): a refeição primeiro, em negrito (é ela que distingue dois
                // "Legumes…"), o alimento cortado com reticências e a seta; o texto inteiro na dica e no nome acessível.
                const linha = (sublinhar: boolean) => (
                  <View style={estilos.linhaDoLink}>
                    <Texto numberOfLines={1} style={[estilos.ondeDoLink, { color: cores.texto }, sublinhar ? estilos.sublinhado : null]}>{l.onde}</Texto>
                    <Texto numberOfLines={1} style={[estilos.alimentoDoLink, { color: cores.texto }, sublinhar ? estilos.sublinhado : null]}>{l.alimento}</Texto>
                    {aoIrAoItem ? <ArrowRight size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden /> : null}
                  </View>
                );
                return (
                  <View role="listitem" key={l.itemUid} aria-label={aoIrAoItem ? undefined : l.texto} ref={comTitulo(l.texto)}>
                    {aoIrAoItem ? (
                      <Pressable accessibilityRole="link" accessibilityLabel={`Mostrar ${l.texto}`} style={estilos.link}
                        onPress={() => { aoIrAoItem(l.refeicaoUid, l.itemUid); if (Platform.OS !== 'web') rolarAte([l.refeicaoUid]); }}>
                        {(estado) => linha(sobre(estado) || !!(estado as { focused?: boolean }).focused)}
                      </Pressable>
                    ) : <View style={estilos.link}>{linha(false)}</View>}
                  </View>
                );
              })}
              {mais ? <View role="listitem" style={estilos.link}><Texto cor="suave">{`e mais ${mais}`}</Texto></View> : null}
            </View>
          </Alerta>
        </View>
      ) : null}
    </Cartao>
  );
}

/** A dica do mouse (web, `title`) com o texto inteiro da linha cortada; o react-native-web não repassa `title`. */
const comTitulo = (texto: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', texto);
};

/** O número do cartão sem a unidade ("30,0", "2.010"); "—" sem valor, e aí a unidade não aparece. `inteiro`: gramas sem casa. */
const numeroDoLadrilho = (v: number | null, unidade: 'g' | 'kcal', inteiro: boolean) =>
  (v !== null && (unidade === 'kcal' || inteiro) ? inteiroComMilhar(Math.round(v)) : gramasNaTela(v).replace(/ g$/, ''));

/**
 * Um cartão do total: rótulo pequeno com a marca da cor em cima, o número grande embaixo e a nota "parcial". Com `cor`, o
 * fundo é pintado na cor do macro (sem identificação no tema, fica neutro); a Kcal é neutra. `grande`: os cinco numa linha
 * (número de 30, o `destaque` dos indicadores); senão 22. `flexGrow`: a célula da grade estica e todos da linha ficam com a
 * mesma altura.
 */
export function Ladrilho({ rotulo, valor, unidade, acessivel, cor, nota, grande, inteiro = false }: {
  rotulo: string; valor: number | null; unidade: 'g' | 'kcal'; acessivel: string; cor?: CorDoMacro; nota?: string; grande: boolean; inteiro?: boolean;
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
        <Texto numerico style={grande ? estilos.numeroGrande : estilos.numero}>{numeroDoLadrilho(valor, unidade, inteiro)}</Texto>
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
  // Os itens um por linha, na largura da caixa (a coluna do Total do dia): nada passa da borda, o alimento corta com "…".
  links: { minWidth: 0 },
  link: { minHeight: ALVO_TOQUE, justifyContent: 'center', minWidth: 0 },
  linhaDoLink: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  // A refeição não encolhe antes do alimento, mas nunca passa da metade da linha (nome longo também corta).
  ondeDoLink: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20, flexShrink: 0, maxWidth: '50%' },
  alimentoDoLink: { fontFamily: fontes.normal, fontSize: 14, lineHeight: 20, flex: 1, minWidth: 0 },
  sublinhado: { textDecorationLine: 'underline' },
  notas: { gap: espaco(0.75), alignSelf: 'flex-start', maxWidth: '100%' },
  alvoDaDica: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: 8, marginVertical: -espaco(1) },
  desenhoDaDica: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  nota: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  iconeDaNota: { width: 16, height: 20, alignItems: 'center', justifyContent: 'center' },
});
