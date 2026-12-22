import { StyleSheet, View } from 'react-native';

import { algumValorParcial, type Macro, type Totais } from '../dominio/dieta';
import { numeroParaTela, SEM_DADO } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import type { ChaveDeIdentificacao } from '../tema/tokens';
import { espaco, fontes, PALETA_DA_FIBRA } from '../tema/tokens';
import { CampoNumerico } from './Campos';
import { Texto } from './Texto';

/**
 * Os três macros com a marca de cor (guia premium pág. 10): proteína ciano, carboidrato azul, gordura violeta, das cores de
 * identificação (`useTema().identificacao`), nunca o verde e o vermelho de situação. A marca é decorativa: o nome (ou a
 * letra, nas linhas curtas) está sempre escrito ao lado. Uma peça só para o aluno e o treinador (editor e Biblioteca, guia
 * de 13/11 págs. 5 e 10): mesma cor, sigla e significado nos dois lados.
 */
export const MACROS = [
  { chave: 'proteina', nome: 'Proteína', curto: 'P', cor: 'CIANO' },
  { chave: 'carboidrato', nome: 'Carboidrato', curto: 'C', cor: 'AZUL' },
  { chave: 'gordura', nome: 'Gordura', curto: 'G', cor: 'VIOLETA' },
] as const satisfies readonly { chave: keyof Totais; nome: string; curto: string; cor: ChaveDeIdentificacao }[];

/** Cor de uma marca de macro: uma das de identificação, ou a da fibra (`PALETA_DA_FIBRA`, fora da identificação). */
export type CorDoMacro = ChaveDeIdentificacao | 'FIBRA';
/**
 * A fibra (V089) com a marca verde-lima (19/11), só no rótulo, no cabeçalho e ao lado do "Fibra X g": o texto e o número
 * continuam neutros. Fica fora de `MACROS` porque não é macro da kcal nem dos `Totais` (leitor e soma seguem só P, C e G; a
 * legenda a mostra depois do "G = gordura", onde a fibra pode aparecer).
 */
export const FIBRA = { chave: 'fibra', nome: 'Fibras', cor: 'FIBRA' } as const;

/** kcal sem casas; "—" sem valor (nunca zero inventado). */
export const kcalNaTela = (v: number | null) => (v === null ? SEM_DADO : numeroParaTela(v, 0));
/** Gramas sempre com uma casa ("30,0 g"), para a coluna alinhar; "—" sem valor, sem unidade. */
export const gramasNaTela = (v: number | null) => (v === null ? SEM_DADO : `${v.toFixed(1).replace('.', ',')} g`);
/** O que o leitor de tela diz no lugar da letra: "Proteína 4,0 g", "Gordura sem dado". */
export const macroPorExtenso = (nome: string, v: number | null) => `${nome} ${v === null ? 'sem dado' : gramasNaTela(v)}`;

/**
 * Valores com a fibra (V089), quando quem chama a conhece (`somar`, `totalDoDia`, o alimento). A fibra fica fora de
 * `MACROS`, da kcal e da legenda; tem só a marca própria (`FIBRA`). Ausente (`undefined`) = não se fala dela; nula = "—".
 */
export type ValoresComFibra = Totais & { fibra?: number | null; fibraCompleta?: boolean; parcial?: Partial<Record<Macro, boolean>>; semFibra?: number };
/** Ajuda do total parcial, uma vez por total do dia (o "(parcial)" vai junto de cada número). */
export const AJUDA_DA_FIBRA_PARCIAL = 'Há itens sem fibra informada.';
/** "Sem dado de fibra em 1 item." / "… em 3 itens.": a contagem dos itens que não entraram na fibra (só texto, o total não muda). */
const itensSemFibra = (n: number) => (n === 1 ? '1 item' : `${n} itens`);
export const textoDosItensSemFibra = (n: number) => `Sem dado de fibra em ${itensSemFibra(n)}.`;
/** A ajuda da fibra parcial com a contagem, quando a soma a traz (`somar`, `totalDoDia`); senão, a ajuda de sempre. */
export const ajudaDaFibraParcial = (t: ValoresComFibra) => (t.semFibra ? textoDosItensSemFibra(t.semFibra) : AJUDA_DA_FIBRA_PARCIAL);
/** Ajuda da kcal e dos macros parciais (hotfix de 01/12, a mesma regra da fibra), uma vez por total. */
export const AJUDA_DO_TOTAL_PARCIAL = 'Há itens sem valor informado.';
/** ", parcial" para o leitor depois de um valor que soma só uma parte dos itens. */
const parcialPorExtenso = (t: ValoresComFibra, m: Macro) => (t.parcial?.[m] ? ', parcial' : '');
/** "233 kcal" ou "233 kcal (parcial)": nas linhas compactas, um "(parcial)" só, depois da kcal, se algum dos quatro é parcial. */
export const kcalComParcial = (t: ValoresComFibra) => `${kcalNaTela(t.kcal)} kcal${t.kcal !== null && algumValorParcial(t) ? ' (parcial)' : ''}`;
/** Soma de só uma parte dos itens: há fibra somada e algum item sem ela. Nunca com "—". */
export const fibraParcial = (t: ValoresComFibra) => t.fibra != null && t.fibraCompleta === false;
/** "Fibra 2,8 g", "Fibra 12,0 g (parcial)" ou "Fibra —"; `null` quando os valores não trazem a fibra. */
export function textoDaFibra(t: ValoresComFibra): string | null {
  if (t.fibra === undefined) return null;
  return `Fibra ${gramasNaTela(t.fibra)}${fibraParcial(t) ? ' (parcial)' : ''}`;
}
/** A fibra para o leitor: "fibra 2,8 g", "fibra 12,0 g, parcial", "fibra sem dado" (ou nada, se os valores não a trazem). */
const fibraPorExtenso = (t: ValoresComFibra) =>
  (t.fibra === undefined ? [] : [`${macroPorExtenso('fibra', t.fibra)}${fibraParcial(t) ? ', parcial' : ''}`]);

/**
 * A linha inteira para o leitor de tela, na ordem da tela: "233 kcal, parcial, proteína 10,2 g, carboidrato 34,8 g, gordura
 * sem dado" (", parcial" depois de cada valor que soma só uma parte dos itens). `semKcal` (dieta "Sem kcal" do aluno, D1 de
 * 14/12): a kcal não entra, nem no leitor.
 */
export const valoresPorExtenso = (t: ValoresComFibra, semKcal = false) =>
  [...(semKcal ? [] : [t.kcal === null ? 'kcal sem dado' : `${kcalNaTela(t.kcal)} kcal${parcialPorExtenso(t, 'kcal')}`]),
    ...MACROS.map((m) => `${macroPorExtenso(m.nome.toLowerCase(), t[m.chave])}${parcialPorExtenso(t, m.chave)}`), ...fibraPorExtenso(t)].join(', ');

/**
 * Um total (subtotal da refeição, total da opção) numa frase só para o leitor de tela, "Total da opção A: 233 kcal,
 * proteína…", em vez de números soltos. Quem usa esconde do leitor o rótulo visível e a linha dos valores (`aria-hidden`).
 */
export function TotalParaLeitor({ rotulo, totais, semKcal = false }: { rotulo: string; totais: ValoresComFibra; semKcal?: boolean }) {
  return <Texto style={estilos.soParaLeitor}>{`${rotulo}: ${valoresPorExtenso(totais, semKcal)}`}</Texto>;
}

/** Algum dos três macros soma só uma parte dos itens: sem a kcal à vista, o "(parcial)" vai depois dos macros. */
export const macrosParciais = (t: ValoresComFibra) => MACROS.some((m) => t.parcial?.[m.chave]);

/** Quadradinho de 8 px na cor do macro; sem a cor (tema de teste, sem `identificacao`), não aparece, a da fibra também não. */
export function MarcaDoMacro({ cor }: { cor: CorDoMacro }) {
  const { identificacao, variante } = useTema();
  const c = cor === 'FIBRA' ? (identificacao ? PALETA_DA_FIBRA[variante] : undefined) : identificacao?.[cor]?.cor;
  return c ? <View aria-hidden style={[estilos.marca, { backgroundColor: c }]} /> : null;
}

/**
 * Linha dos valores de um item ou de uma opção: kcal e P, C e G, números tabulares, cada macro com a marca. À direita no
 * editor (coluna), à esquerda (`inicio`) embaixo do nome na dieta do aluno. Sem espaço, os macros descem juntos.
 * A letra é só visual: o leitor de tela ouve o nome inteiro, num texto que não aparece (`aria-label` num texto solto não
 * é lido de forma confiável na web). A fibra, quando os valores a trazem, vem depois dos macros com a marca dela e o
 * texto neutro e sem negrito (é dado de apoio; "Fibra 12,0 g (parcial)" anda inteiro, como o macro); sem valor, "Fibra —",
 * no editor e na dieta do aluno (Gustavo, 25/11: antes o aluno não a via quando faltava). Kcal ou macro que soma só os
 * itens com valor: um "(parcial)" depois da kcal (não um por número, para não poluir); o leitor ouve "parcial" em cada um.
 * `semKcal` (dieta "Sem kcal" do aluno, D1 de 14/12): sem a kcal; o "(parcial)" de algum macro vai depois dos macros.
 */
export function ValoresDaDieta({ totais: t, forte = false, inicio = false, semKcal = false }: {
  totais: ValoresComFibra; forte?: boolean; inicio?: boolean; semKcal?: boolean;
}) {
  const estilo = forte ? estilos.forte : undefined;
  const variante = forte ? 'corpo' : 'pequeno';
  const lado = inicio ? estilos.inicio : null;
  const fibra = textoDaFibra(t);
  return (
    <View style={[estilos.valores, lado]}>
      {semKcal ? null : <Texto variante={variante} numerico style={estilo}>{kcalComParcial(t)}</Texto>}
      <View style={[estilos.macros, lado]}>
        {MACROS.map((m) => (
          <View key={m.chave} style={estilos.macro}>
            <MarcaDoMacro cor={m.cor} />
            <Texto variante={variante} numerico style={estilo} numberOfLines={1} aria-hidden>{`${m.curto} ${gramasNaTela(t[m.chave])}`}</Texto>
            <Texto style={estilos.soParaLeitor}>{`${macroPorExtenso(m.nome, t[m.chave])}${parcialPorExtenso(t, m.chave)}`}</Texto>
          </View>
        ))}
      </View>
      {fibra ? (
        <View style={estilos.macro}>
          <MarcaDoMacro cor={FIBRA.cor} />
          <Texto variante={variante} numerico numberOfLines={1} style={forte ? estilos.fibraNoTotal : null}>{fibra}</Texto>
        </View>
      ) : null}
      {semKcal && macrosParciais(t) ? <Texto variante={variante} aria-hidden>(parcial)</Texto> : null}
    </View>
  );
}

/**
 * Legenda das siglas com as marcas, uma vez por lista (nunca por linha), na Biblioteca, na folha de alimentos da dieta e no
 * total do dia do aluno. "■ Fibra" vem depois do "G = gordura" (a marca dela, o nome neutro); `fibra={false}` a tira (dieta do
 * aluno sem nenhum item com fibra).
 */
export function LegendaDosMacros({ fibra = true }: { fibra?: boolean } = {}) {
  return (
    <View style={[estilos.macros, estilos.inicio]}>
      {MACROS.map((m) => (
        <View key={m.chave} style={estilos.macro}>
          <MarcaDoMacro cor={m.cor} />
          <Texto variante="pequeno">{`${m.curto} = ${m.nome.toLowerCase()}`}</Texto>
        </View>
      ))}
      {fibra ? (
        <View style={estilos.macro}>
          <MarcaDoMacro cor={FIBRA.cor} />
          <Texto variante="pequeno">Fibra</Texto>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Campo de um macro com a marca da cor antes do rótulo ("P (g)" no item manual, "Proteína (g)" no alimento). O nome
 * acessível começa pelo texto visível (WCAG 2.5.3, quem fala "P (g)" acha o campo) e traz o nome inteiro quando o rótulo é
 * só a sigla: "P (g), proteína". A cor não entra na caixa nem no número.
 */
export function CampoDoMacro({ macro, rotulo, valor, aoMudar, erro, rotuloOculto = false, mascara, ajudaForaDoCampo }: {
  macro: { nome: string; cor: CorDoMacro }; rotulo: string; valor: number | null; aoMudar: (v: number | null) => void; erro?: string | null;
  /** Sem a marca e o rótulo em cima (tabela da dieta: o cabeçalho da coluna já os mostra); o nome acessível não muda. */
  rotuloOculto?: boolean;
  mascara?: (texto: string) => string;
  /** Ajuda escrita noutro lugar da tela (linha abaixo da grade): o leitor de tela a ouve no campo. */
  ajudaForaDoCampo?: { id: string; texto: string };
}) {
  const { cores } = useTema();
  return (
    <View style={estilos.campo}>
      {rotuloOculto ? null : (
        <View style={estilos.macro} aria-hidden>
          <MarcaDoMacro cor={macro.cor} />
          <Texto variante="rotulo" cor={cores.texto} style={estilos.rotuloDoMacro}>{rotulo}</Texto>
        </View>
      )}
      <CampoNumerico rotulo={rotulo} rotuloOculto rotuloAcessivel={rotulo.includes(macro.nome) ? rotulo : `${rotulo}, ${macro.nome.toLowerCase()}`} valor={valor} aoMudar={aoMudar} erro={erro}
        mascara={mascara} ajudaForaDoCampo={ajudaForaDoCampo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
  valores: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, minWidth: 0, justifyContent: 'flex-end', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  // `flexShrink: 1` e `minWidth: 0`: sem eles a linha dos macros não quebra e passa por baixo do botão ao lado (390 px).
  macros: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, minWidth: 0, justifyContent: 'flex-end', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  inicio: { justifyContent: 'flex-start' },
  // Marca e "P 2,5 g" andam juntas: o macro inteiro passa para a linha de baixo, nunca se parte.
  macro: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: espaco(0.5) },
  // Sem espaço, o rótulo do campo quebra em duas linhas; nunca corta com "…".
  rotuloDoMacro: { flexShrink: 1 },
  marca: { width: 8, height: 8, borderRadius: 2 },
  forte: { fontFamily: fontes.semi },
  // No total (forte), a mesma família dos números ao lado, um peso abaixo: a fibra é apoio, não disputa com os macros.
  fibraNoTotal: { fontFamily: fontes.medio },
  // Fora da vista e sem ocupar lugar, mas na árvore de acessibilidade (opacidade 0 continua sendo lida).
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
