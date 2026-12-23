import type { LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colunasDaGradeDeIndicadores, linhasDaGrade } from '../dominio/gradeDeIndicadores';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../tema/tokens';
import { Texto } from './Texto';

/** Cor do ícone: `neutro` (texto suave, o padrão), `sucesso`, `aviso` (atenção) e `perigo`; o texto não muda de cor. */
export type TomDaLista = 'neutro' | 'sucesso' | 'aviso' | 'perigo';

interface BaseDoItem {
  /** Uma frase curta; pode levar um link no meio (o "Cobranças" do "Quem recebe e por onde"). */
  texto: ReactNode;
  /** Sobrescreve o `tom` da lista neste item. */
  tom?: TomDaLista;
  /** Glossário de métricas: o termo, em negrito acima do texto. */
  nome?: string;
  /** Glossário de métricas: o resto da definição, à vista depois do "ver mais" do próprio item. */
  mais?: string;
}

/** Cada item tem um ícone ou, numa lista de passos (15/12, "Como fechar o período" da pasta), o número no lugar dele. */
export type ItemComIcone = BaseDoItem & ({ icone: LucideIcon; numero?: undefined } | { numero: number; icone?: undefined });

/**
 * Frases do domínio (tupla `as const`) com um ícone cada, na mesma ordem: o tipo exige um ícone por frase, então frase
 * nova (ou a menos) no domínio sem ajustar os ícones não compila.
 */
export function comIcones<T extends readonly string[]>(textos: T, icones: { readonly [K in keyof T]: LucideIcon }): ItemComIcone[] {
  return textos.map((texto, i) => ({ icone: (icones as readonly LucideIcon[])[i], texto }));
}

/** Célula mínima de um item de texto em `colunas="auto"`: ícone, vão e ~28 caracteres por linha. */
const MINIMO_DA_CELULA_AUTO = 220;
const MAXIMO_DE_COLUNAS = 4;

/** Colunas do modo `auto`: as que cabem na largura (até 4), sem linha incompleta pelo `linhasDaGrade`; sem largura, 1. */
export function colunasAutomaticas(larguraDisponivel: number | undefined, total: number): number {
  if (!larguraDisponivel || total <= 1) return 1;
  return Math.min(MAXIMO_DE_COLUNAS, colunasDaGradeDeIndicadores(larguraDisponivel, total, { minimo: MINIMO_DA_CELULA_AUTO, vao: VAO }));
}

/** Largura máxima de um item em colunas (22/12): em tela larga os itens ficam juntos à esquerda, sem ir de ponta a ponta. */
export const LARGURA_DO_ITEM = 420;

/** O vão entre as colunas e entre as linhas (o `VAO_DAS_COLUNAS` dos Lembretes, onde a peça nasceu). */
const VAO = espaco(3);

/**
 * Lista de regras curtas, cada uma com um ícone `textoSuave` à esquerda (nasceu no "Quem recebe e por onde" dos Lembretes,
 * 28/11; peça compartilhada desde 11/12, também no "Como funciona" da InfinitePay). `colunas` vem de quem usa, já no primeiro
 * desenho (pela largura da área, nunca medida aqui: a lista não salta de uma coluna para várias). Em 2 a 4 colunas os itens
 * ficam juntos à esquerda, com vão fixo e até `LARGURA_DO_ITEM` cada (22/12); a linha incompleta (`linhasDaGrade`: 5 em 4
 * colunas = 3 + 2) segue as colunas da de cima e os itens da linha ficam com a mesma altura; em 1, um embaixo do outro.
 * `role="list"`: o leitor de tela anuncia quantos itens são.
 */
export function ListaComIcones({ itens, colunas = 1, titulo, tom = 'neutro', larguraDisponivel, compacta = false }: {
  itens: readonly ItemComIcone[];
  /** `auto` pede `larguraDisponivel` (a da área, já sem a folga) e escolhe 1 a 4 colunas; sem ela, 1. */
  colunas?: 1 | 2 | 3 | 4 | 'auto';
  /** Rótulo curto acima da lista (em `role="group"` com o mesmo nome para o leitor de tela). */
  titulo?: string;
  /** Tom padrão dos ícones; cada item pode trazer o seu. */
  tom?: TomDaLista;
  larguraDisponivel?: number;
  /** Vão de lista (8 px) em vez do de parágrafo (24 px), para regras curtas dentro de um formulário ("Editar membro", 15/12). */
  compacta?: boolean;
}) {
  const celulas = itens.map((item, i) => <Item key={i} icone={item.icone} numero={item.numero} tom={item.tom ?? tom} nome={item.nome} mais={item.mais}>{item.texto}</Item>);
  const n = colunas === 'auto' ? colunasAutomaticas(larguraDisponivel, celulas.length) : colunas;
  const vao = compacta ? { gap: espaco(1) } : undefined;
  const lista = n === 1 ? <View role="list" style={[estilos.pilha, vao]}>{celulas}</View> : <EmColunas celulas={celulas} colunas={n} vao={vao} />;
  if (!titulo) return lista;
  return (
    <View role="group" aria-label={titulo} style={estilos.comTitulo}>
      <Texto variante="rotulo">{titulo}</Texto>
      {lista}
    </View>
  );
}

function EmColunas({ celulas, colunas, vao }: { celulas: ReactNode[]; colunas: number; vao?: { gap: number } }) {
  const tamanhos = linhasDaGrade(celulas.length, colunas);
  const inicios = tamanhos.map((_, i) => tamanhos.slice(0, i).reduce((soma, n) => soma + n, 0));
  return (
    <View role="list" style={[estilos.pilha, vao]}>
      {tamanhos.map((n, i) => (
        <View key={i} style={[estilos.linha, vao]}>
          {celulas.slice(inicios[i], inicios[i] + n).map((celula, j) => <View key={j} style={estilos.celula}>{celula}</View>)}
          {Array.from({ length: tamanhos[0] - n }, (_, j) => <View key={`sobra-${j}`} style={estilos.celula} />)}
        </View>
      ))}
    </View>
  );
}

function Item({ icone: Icone, numero, tom, nome, mais, children }: { icone?: LucideIcon; numero?: number; tom: TomDaLista; nome?: string; mais?: string; children: ReactNode }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const cor = tom === 'aviso' ? cores.atencao : tom === 'perigo' ? cores.perigo : tom === 'sucesso' ? cores.sucesso : cores.textoSuave;
  const texto = mais && aberto
    ? <Texto variante="pequeno" style={estilos.texto}>{children}{` ${mais}`}</Texto>
    : <Texto variante="pequeno" style={estilos.texto}>{children}</Texto>;
  return (
    <View role="listitem" style={estilos.item}>
      {Icone ? <Icone size={18} color={cor} aria-hidden /> : (
        <View style={[estilos.numero, { borderColor: cores.bordaCampo }]}>
          <Texto variante="pequeno" numerico cor={cores.texto} style={estilos.textoDoNumero}>{numero}</Texto>
        </View>
      )}
      {nome || mais ? (
        <View style={estilos.texto}>
          {nome ? <Texto variante="pequeno" cor={cores.texto} style={estilos.nome}>{nome}</Texto> : null}
          {texto}
          {mais ? (
            <Pressable accessibilityRole="button" aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
              accessibilityLabel={`${aberto ? 'Ver menos' : 'Ver mais'}${nome ? `: ${nome}` : ''}`}
              onPress={() => setAberto((v) => !v)} style={estilos.verMais}>
              <Texto variante="pequeno" cor={cores.texto} style={estilos.link}>{aberto ? 'ver menos' : 'ver mais'}</Texto>
            </Pressable>
          ) : null}
        </View>
      ) : texto}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: VAO },
  comTitulo: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  celula: { flex: 1, minWidth: 0, maxWidth: LARGURA_DO_ITEM },
  item: { flexDirection: 'row', gap: espaco(1.5), alignItems: 'flex-start' },
  texto: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
  // O número do passo no lugar do ícone: o mesmo canto (18 px de largura útil), num círculo fino.
  numero: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: -1 },
  textoDoNumero: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
  // Alvo de toque de 44 px (o link fica no topo dele, rente ao texto); só a largura do rótulo.
  verMais: { alignSelf: 'flex-start', minHeight: ALVO_TOQUE, paddingTop: espaco(0.5) },
  link: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
