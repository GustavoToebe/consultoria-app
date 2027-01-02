import { CircleCheck, TriangleAlert } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { comDuvida, separarConferencia, textoDaConfianca, type GrupoDaConferencia, type ItemDaConferencia } from '../../../dominio/trazerPronto';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO, RAIO_CONTROLE, tingido } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Interruptor } from '../../../ui/Campos';
import { Alerta } from '../../../ui/Estados';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';

const AVISOS_MOSTRADOS = 5;

/** O nome da biblioteca que mais parece com o do texto; só a sugestão segura (`ehSegura`) chega aqui. */
export interface SugestaoDaConferencia { nome: string; nota: number; daTaco?: boolean; usar: () => void }

interface DoItem {
  /** `procurando` = a TACO ainda não respondeu; `null` = nada parecido o bastante. */
  sugestaoDe: (item: ItemDaConferencia) => SugestaoDaConferencia | 'procurando' | null;
  /** O que dá para corrigir no próprio item (séries, quantidade). */
  campos: (item: ItemDaConferencia) => ReactNode;
  /** O que abre um campo que está fechado ("Editar séries"), junto das outras ações. */
  editar?: (item: ItemDaConferencia) => { rotulo: string; aoTocar: () => void } | null;
  /** Abre a biblioteca (com o "criar"); nulo = sem acesso a ela. */
  aoEscolher: ((item: ItemDaConferencia) => void) | null;
  aoIgnorar: (uid: string) => void;
}

/**
 * Passo 2 do "Trazer pronto": o que foi achado, antes de entrar no editor. As dúvidas vêm primeiro, em âmbar; o resto, por
 * sessão ou refeição; por fim o que não foi reconhecido. A lista das dúvidas é a da entrada no passo: o item resolvido ou
 * ignorado fica no lugar. Não conhece treino nem dieta.
 * shortcut: desenha todos os itens de uma vez; virtualizar se aparecer arquivo com mais de umas 200 linhas.
 */
export function PassoConferir({ resumo, usarSugestoes, grupos, ignorados, avisos, naoReconhecidas, lembrar, ...doItem }: DoItem & {
  resumo: string;
  /** "Usar 3 sugestões" no título das dúvidas: todas as seguras de uma vez (o treino). */
  usarSugestoes?: { quantas: number; aoTocar: () => void };
  grupos: GrupoDaConferencia[];
  ignorados: readonly string[];
  avisos: readonly string[];
  naoReconhecidas: readonly string[];
  /** "Lembrar para as próximas vezes", depois de alguma escolha que o dicionário da consultoria pode guardar. */
  lembrar: { valor: boolean; aoMudar: (valor: boolean) => void } | null;
}) {
  const { cores } = useTema();
  const [primeiro] = useState(() => comDuvida(grupos));
  const [todosOsAvisos, setTodosOsAvisos] = useState(false);
  const { duvidas, reconhecidos } = separarConferencia(grupos, primeiro);
  const fora = new Set(ignorados);
  const faltam = duvidas.filter(({ item }) => item.duvidas.length > 0 && !fora.has(item.uid)).length;
  const cor = faltam ? cores.atencao : cores.sucesso;
  const Icone = faltam ? TriangleAlert : CircleCheck;
  const linha = (item: ItemDaConferencia, i: number, grupo: string | null) =>
    <LinhaDoItem key={item.uid} item={item} grupo={grupo} ignorado={fora.has(item.uid)} primeira={i === 0} {...doItem} />;
  return (
    <>
      <Texto variante="bloco" nivel={3}>{`Achamos ${resumo}`}</Texto>
      {duvidas.length ? (
        <View testID="duvidas" style={[estilos.caixa, { borderColor: cor }]}>
          <View style={[estilos.titulo, { backgroundColor: tingido(cor, cores.superficie) }]}>
            <Icone size={18} color={cor} strokeWidth={2.25} aria-hidden />
            <Texto variante="subtitulo" nivel={3} cor={cor} style={estilos.flexivel} aria-live="polite">
              {faltam === 0 ? 'Dúvidas resolvidas' : faltam === 1 ? '1 item para confirmar' : `${faltam} itens para confirmar`}
            </Texto>
            {usarSugestoes && usarSugestoes.quantas > 1 ? (
              <Botao rotulo={`Usar ${usarSugestoes.quantas} sugestões`} tipo="secundario" tamanho="pequeno" style={estilos.noFim} aoTocar={usarSugestoes.aoTocar} />
            ) : null}
          </View>
          {duvidas.map(({ item, grupo }, i) => linha(item, i, grupo))}
        </View>
      ) : null}
      {avisos.length ? (
        <Alerta tom="atencao" titulo="Avisos da leitura">
          {(todosOsAvisos ? avisos : avisos.slice(0, AVISOS_MOSTRADOS)).map((a) => <Texto key={a} variante="suave" cor={cores.texto}>{a}</Texto>)}
          {avisos.length > AVISOS_MOSTRADOS && !todosOsAvisos ? (
            <Botao rotulo={`Ver mais ${avisos.length - AVISOS_MOSTRADOS}`} tipo="fantasma" tamanho="pequeno" aoTocar={() => setTodosOsAvisos(true)} />
          ) : null}
        </Alerta>
      ) : null}
      {reconhecidos.map((g) => (
        <View key={g.uid} testID="grupo-reconhecido" style={estilos.grupo}>
          <Texto variante="subtitulo" nivel={3}>{g.titulo}</Texto>
          <View style={[estilos.caixa, { borderColor: cores.borda }]}>{g.itens.map((item, i) => linha(item, i, null))}</View>
        </View>
      ))}
      {naoReconhecidas.length ? (
        <View testID="nao-reconhecido" style={estilos.grupo}>
          <Texto variante="subtitulo" nivel={3}>{`Não reconhecido · ${naoReconhecidas.length} ${naoReconhecidas.length === 1 ? 'linha' : 'linhas'}`}</Texto>
          <Texto variante="suave">Ficam de fora. Se fizerem falta, volte e ajuste o texto, ou escreva direto no editor.</Texto>
          <View role="list" style={[estilos.linhas, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
            {naoReconhecidas.map((l, i) => <View key={i} role="listitem"><Texto variante="suave" cor={cores.texto} selectable>{l}</Texto></View>)}
          </View>
        </View>
      ) : null}
      {lembrar ? (
        <Interruptor rotulo="Lembrar para as próximas vezes" valor={lembrar.valor} aoMudar={lembrar.aoMudar}
          ajuda="A consultoria passa a reconhecer esses nomes aqui e na importação assistida." />
      ) : null}
    </>
  );
}

function LinhaDoItem({ item, grupo, ignorado, primeira, sugestaoDe, campos, editar, aoEscolher, aoIgnorar }: DoItem & {
  item: ItemDaConferencia; grupo: string | null; ignorado: boolean; primeira: boolean;
}) {
  const { cores } = useTema();
  const raiz = useRef<View>(null);
  const foraDaBiblioteca = !item.vinculado && item.duvidas.length > 0 && !ignorado;
  const sugestao = foraDaBiblioteca && aoEscolher ? sugestaoDe(item) : null;
  const achada = sugestao !== null && sugestao !== 'procurando' ? sugestao : null;
  const edicao = ignorado ? null : editar?.(item) ?? null;
  const escolher = !foraDaBiblioteca ? 'Trocar' : achada ? 'Escolher outro' : 'Escolher da biblioteca';
  return (
    <View ref={raiz} testID="item-da-conferencia" role="group" aria-label={item.nome} tabIndex={-1}
      style={[estilos.item, SEM_ANEL, primeira ? null : { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
      {/* Nas dúvidas (que dizem o grupo), o que se corrige fica sempre na linha de baixo, à esquerda; no resto, à direita do nome. */}
      <View style={[estilos.textos, grupo !== null ? estilos.linhaToda : null]}>
        <View style={estilos.nome}>
          <Texto cor={ignorado ? cores.textoSuave : cores.texto} style={[estilos.forte, ignorado ? estilos.riscado : null]}>{item.nome}</Texto>
          {ignorado ? <Selo texto="Ignorado" /> : item.duvidas.map((d) => <Selo key={d} texto={d} tipo="atencao" />)}
        </View>
        {grupo || item.detalhe || item.origem ? <Texto variante="pequeno">{[grupo, item.detalhe, item.origem].filter(Boolean).join(' · ')}</Texto> : null}
        {item.termo && item.termo.toLowerCase() !== item.nome.toLowerCase() ? <Texto variante="pequeno">{`No texto: “${item.termo}”`}</Texto> : null}
        {foraDaBiblioteca && aoEscolher ? (
          <View style={estilos.nome}>
            <Texto variante="pequeno" cor={cores.texto}>
              {sugestao === 'procurando' ? 'Procurando na TACO…' : achada ? `Sugestão: ${achada.nome} · ${textoDaConfianca(achada.nota)}` : 'Sem sugestão segura: escolha ou crie na biblioteca.'}
            </Texto>
            {achada?.daTaco ? <Selo texto="TACO" /> : null}
          </View>
        ) : null}
      </View>
      {ignorado ? null : campos(item)}
      <LinhaDeAcoes style={estilos.acoes}>
        {achada ? (
          <Botao rotulo="Usar sugestão" rotuloAcessivel={`Usar sugestão ${achada.nome} em ${item.termo}`} tipo="secundario" tamanho="pequeno"
            aoTocar={() => { achada.usar(); if (Platform.OS === 'web') (raiz.current as unknown as HTMLElement | null)?.focus?.(); }} />
        ) : null}
        {aoEscolher && !ignorado ? (
          <Botao rotulo={escolher} rotuloAcessivel={`${escolher}: ${item.nome}`}
            tipo={foraDaBiblioteca ? 'secundario' : 'fantasma'} tamanho="pequeno" aoTocar={() => aoEscolher(item)} />
        ) : null}
        {edicao ? <Botao rotulo={edicao.rotulo} rotuloAcessivel={`${edicao.rotulo}: ${item.nome}`} tipo="fantasma" tamanho="pequeno" aoTocar={edicao.aoTocar} /> : null}
        <Botao key="ignorar" rotulo={ignorado ? 'Trazer de volta' : 'Ignorar'} rotuloAcessivel={`${ignorado ? 'Trazer de volta' : 'Ignorar'}: ${item.nome}`}
          tipo="fantasma" tamanho="pequeno" aoTocar={() => aoIgnorar(item.uid)} />
      </LinhaDeAcoes>
    </View>
  );
}

const SEM_ANEL = Platform.OS === 'web' ? ({ outlineWidth: 0 } as unknown as ViewStyle) : null;

const estilos = StyleSheet.create({
  flexivel: { flexShrink: 1 },
  caixa: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  noFim: { marginLeft: 'auto' },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  grupo: { gap: espaco(1) },
  // Sem espaço (celular), o que se corrige e as ações descem para a linha de baixo.
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 2 },
  linhaToda: { flexBasis: '100%' },
  nome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  forte: { fontFamily: fontes.semi, flexShrink: 1 },
  riscado: { textDecorationLine: 'line-through' },
  acoes: { gap: espaco(0.5) },
  linhas: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(0.5) },
});
