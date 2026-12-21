import { Dumbbell, Gauge, Layers, Link2, Repeat, Weight, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import { barraDoTipo } from '../../aluno/PartesDaSerie';
import { corDoTipoDeSerie } from '../../dominio/corDaSerie';
import { chipsDoTipo, explicacaoSemONome, REGRAS_DE_PROGRESSAO, tamanhoDaCombinacao, textoDoRodape, type ParteDoChip } from '../../dominio/leituraDaMetodologia';
import { NOME_FIXO_DA_COMBINACAO, NOME_FIXO_DA_TECNICA, rotuloDoPapel, tipoTrabalho } from '../../dominio/metodologia';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { ColunasDaMetodologia, GeralEmColunas } from './ColunasDaMetodologia';

/**
 * Instruções longas param em 3 linhas, com "Ver tudo": com mais, a coluna delas passava ~150 px da do rodapé (uma linha) e
 * abria um vão no "Geral" (teste-guarda de 120 px em `e2e/metodologia-leitura.spec.ts`).
 */
const LINHAS_DAS_INSTRUCOES = 3;
const ICONE_DO_CHIP: Record<ParteDoChip, LucideIcon> = { repeticoes: Repeat, carga: Weight, esforco: Gauge };

/**
 * A metodologia só para ler (visualização do modelo, Frente 4 passo 3; reorganizada em 21/12): o arranjo do
 * `CartaoMetodologia` (o "Geral" em três colunas e as três listas em colunas pelo conteúdo, `ColunasDaMetodologia`), com o
 * que cada item diz por extenso e nenhum controle: sem campo, ⋯, "Adicionar" nem a troca livre do aluno (opção da
 * consultoria que grava na hora; fica só no editor). Cada tipo mostra a prescrição padrão em chips; a explicação ocupa a
 * largura do item, sem o nome repetido no começo (`explicacaoSemONome`, só na exibição).
 */
export function MetodologiaEmLeitura({ configuracao: c }: { configuracao: Partial<Configuracao> | null }) {
  const { identificacao } = useTema();
  // Só o que veio salvo: o que falta fica "—" ou vazio, nunca a metodologia padrão no lugar.
  const tipos = c?.tipos ?? [];
  const tecnicas = c?.tecnicas ?? [];
  const combinacoes = c?.combinacoes ?? [];
  const ws = tipoTrabalho(c);
  const regra = REGRAS_DE_PROGRESSAO.find((r) => r.valor === (c?.regraDeProgressao ?? 'ATINGIR_TOPO'))?.rotulo;
  return (
    <View style={estilos.pagina}>
      <Cartao titulo="Geral">
        <GeralEmColunas partes={{
          carga: <View style={estilos.coluna}>
            <Dado rotulo="Arredondar a sugestão de carga do aluno para" valor={c?.arredondamentoKg == null ? null : `${String(c.arredondamentoKg).replace('.', ',')} kg`} />
            <Dado rotulo="Progressão automática na série de trabalho" valor={regra} />
          </View>,
          instrucoes: <Instrucoes texto={c?.instrucoesTreino} />,
          rodape: <Dado rotulo="Rodapé do PDF" valor={textoDoRodape(c?.rodapePdf)} />,
        }} />
      </Cartao>
      <ColunasDaMetodologia listas={{
        tipos: <Lista titulo={`Tipos de série · ${tipos.length}`} descricao="Para que cada série serve." vazio="Nenhum tipo de série.">
          {tipos.map((t) => {
            const nome = t.nome.trim() || t.codigo;
            const chave = corDoTipoDeSerie(t.codigo, t.papel);
            return <Item key={t.codigo} titulo={nome} apoio={rotuloDoPapel(t.papel)} explicacao={explicacaoSemONome(t.explicacao, nome, t.codigo)}
              chips={chipsDoTipo(t, ws).map((p) => ({ texto: p.texto, Icone: ICONE_DO_CHIP[p.parte] }))} rotuloDosChips={`Prescrição padrão de ${nome}`}
              style={barraDoTipo(chave ? identificacao?.[chave]?.cor ?? null : null)} />;
          })}
        </Lista>,
        tecnicas: <Lista titulo={`Técnicas · ${tecnicas.length}`} descricao="O que o aluno lê em cada técnica." vazio="Nenhuma técnica. As séries ficam só com 'Nenhuma'.">
          {tecnicas.map((t) => {
            const nome = t.nome.trim() || NOME_FIXO_DA_TECNICA[t.tipo] || t.tipo;
            return <Item key={t.tipo} Icone={Dumbbell} titulo={nome} explicacao={explicacaoSemONome(t.explicacao, nome, t.tipo)} />;
          })}
        </Lista>,
        combinacoes: <Lista titulo={`Combinações de exercícios · ${combinacoes.length}`} descricao="Como juntar exercícios na sessão." vazio="Nenhuma combinação.">
          {combinacoes.map((k) => {
            const nome = k.nome.trim() || NOME_FIXO_DA_COMBINACAO[k.tipo] || k.tipo;
            return <Item key={k.tipo} Icone={Link2} titulo={nome} explicacao={explicacaoSemONome(k.explicacao, nome, k.tipo)}
              chips={[{ texto: tamanhoDaCombinacao(k.tipo), Icone: Layers }]} rotuloDosChips={`Tamanho de ${nome}`} />;
          })}
        </Lista>,
      }} />
    </View>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <View style={estilos.dado}>
      <Texto variante="rotulo">{rotulo}</Texto>
      <Texto>{valor?.trim() || '—'}</Texto>
    </View>
  );
}

/** As instruções do treino: até 3 linhas e "Ver tudo" quando passam disso. */
function Instrucoes({ texto }: { texto: string | null | undefined }) {
  const [inteiro, setInteiro] = useState(false);
  const valor = texto?.trim() ?? '';
  // shortcut: "longo" é estimado por linhas e caracteres (~60 por linha na coluna de 320), não medido; medir se cortar texto curto.
  const longo = valor.split('\n').length > LINHAS_DAS_INSTRUCOES || valor.length > LINHAS_DAS_INSTRUCOES * 60;
  return (
    <View style={estilos.dado}>
      <Texto variante="rotulo">Instruções do treino (vão no fim do PDF)</Texto>
      <Texto numberOfLines={longo && !inteiro ? LINHAS_DAS_INSTRUCOES : undefined}>{valor || '—'}</Texto>
      {longo ? <View style={estilos.verTudo}>
        <Botao rotulo={inteiro ? 'Ver menos' : 'Ver tudo'} tipo="fantasma" aoTocar={() => setInteiro(!inteiro)}
          rotuloAcessivel={inteiro ? 'Ver menos das instruções do treino' : 'Ver tudo das instruções do treino'} />
      </View> : null}
    </View>
  );
}

function Lista({ titulo, descricao, vazio, children }: { titulo: string; descricao: string; vazio: string; children: ReactNode[] }) {
  return (
    <Cartao titulo={titulo} descricao={descricao}>
      {children.length ? <View role="list" style={estilos.itens}>{children}</View> : <Texto variante="suave">{vazio}</Texto>}
    </Cartao>
  );
}

/**
 * Um item da lista na largura toda: o ícone da lista à esquerda (técnicas e combinações; os tipos têm a faixa na cor do tipo),
 * o nome com o papel, os chips (prescrição padrão ou tamanho) e a explicação sem limite de largura.
 */
function Item({ titulo, apoio, explicacao, chips = [], rotuloDosChips, Icone, style }: {
  titulo: string; apoio?: string; explicacao: string; chips?: { texto: string; Icone: LucideIcon }[]; rotuloDosChips?: string;
  Icone?: LucideIcon; style?: StyleProp<ViewStyle>;
}) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.borda }, style]}>
      {Icone ? <View style={estilos.icone}><Icone size={18} color={cores.textoSuave} aria-hidden /></View> : null}
      <View style={estilos.conteudo}>
        <View style={estilos.cabeca}>
          <Texto variante="bloco" nivel={3}>{titulo}</Texto>
          {apoio ? <Texto variante="pequeno">{apoio}</Texto> : null}
        </View>
        {chips.length ? <View role="list" aria-label={rotuloDosChips} style={estilos.chips}>
          {chips.map((chip) => <Chip key={chip.texto} {...chip} />)}
        </View> : null}
        {explicacao ? <Texto variante="pequeno">{explicacao}</Texto> : null}
      </View>
    </View>
  );
}

/** Chip neutro de leitura (cor não é sinal aqui): ícone, número tabular e texto de 13 px. */
function Chip({ texto, Icone }: { texto: string; Icone: LucideIcon }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.chip, { backgroundColor: cores.superficie3, borderColor: cores.borda }]}>
      <Icone size={14} color={cores.textoSuave} aria-hidden />
      <Texto variante="pequeno" numerico cor={cores.texto} style={estilos.textoDoChip}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  pagina: { gap: espaco(2) },
  coluna: { gap: espaco(2) },
  dado: { gap: 2 },
  verTudo: { alignSelf: 'flex-start' },
  itens: { gap: espaco(1) },
  item: { flexDirection: 'row', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  icone: { paddingTop: 2 },
  conteudo: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  cabeca: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  // O chip nunca passa da largura do item: o texto quebra dentro dele em vez de vazar (390 px).
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), maxWidth: '100%', borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1), paddingVertical: 2 },
  textoDoChip: { flexShrink: 1 },
});
