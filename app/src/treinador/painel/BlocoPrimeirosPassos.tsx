import { router, type Href } from 'expo-router';
import {
  Apple, Bell, CalendarDays, Check, ChevronDown, ChevronUp, ClipboardList, Dumbbell, Eye, FileSignature, Link2, Lock, MessagesSquare, Palette, Send,
  Users, UsersRound, Wallet, X, LibraryBig, type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { MarcaDosPrimeirosPassos } from '../../api/tipos';
import { ALVO_PRIMEIROS_PASSOS } from '../../dominio/passeio';
import {
  FRASE_CONCLUIDO, FRASE_CONCLUIDO_SEM_OPCIONAIS, resumoDosFeitos, TITULO_CONCLUIDO, TITULO_DO_BLOCO, type BotaoDoPasso, type IconeDoPasso, type PassoMontado, type PrimeirosPassos,
} from '../../dominio/primeirosPassos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { useAlvoDoPasseio } from '../../ui/Passeio';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { FaixaDoPainel } from './FaixaDoPainel';

const ICONES: Record<IconeDoPasso, LucideIcon> = {
  marca: Palette, alunos: Users, plano: Dumbbell, acompanhamento: ClipboardList, ver: Eye, acesso: Send,
  receber: Wallet, contratos: FileSignature, lembretes: Bell, agenda: CalendarDays, equipe: UsersRound, modelos: LibraryBig, alimentos: Apple,
  comunidade: MessagesSquare, link: Link2,
};

/** Largura do bloco (já sem o menu) a partir da qual "Para começar" e "Aproveite mais" ficam lado a lado. */
const LADO_A_LADO = 1240;
/** Largura de "Aproveite mais" a partir da qual ele tem duas colunas. */
const DUAS_COLUNAS = 640;
/** Abaixo disto (celular) a linha do passo mostra "Abrir" em vez da ação inteira, e o opcional põe o botão embaixo do texto. */
const ESTREITO = 480;

interface Acoes {
  aoAbrir: (marca: MarcaDosPrimeirosPassos | undefined) => void;
  aoConferir: (marca: MarcaDosPrimeirosPassos) => void;
  conferindo: boolean;
}

/**
 * Primeiros passos no topo do Início (fora do "Editar"). "Para começar": o próximo passo aberto, com o único botão principal do
 * Início, os outros em uma linha e os feitos recolhidos; só ele conta no andamento. "Aproveite mais": os recursos opcionais, com o
 * ganho de cada um. Terminado, o título vira "Tudo pronto para atender" (`usePrimeirosPassos` o tira na visita seguinte).
 * No celular a faixa (uma linha só) fica com o título e a seta (ou o X); o andamento e o Dispensar vão para o corpo.
 */
export function BlocoPrimeirosPassos({ passos, aoDispensar, ...acoes }: { passos: PrimeirosPassos; aoDispensar: () => void } & Acoes) {
  const { cores } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const alvo = useAlvoDoPasseio(ALVO_PRIMEIROS_PASSOS);
  const [recolhido, setRecolhido] = useState(false);
  const { comecar, aproveite, concluido } = passos;
  const janela = useWindowDimensions().width;
  // Antes da medida vale a janela: o celular já abre no desenho dele, sem um quadro no do computador.
  const estreito = (largura || janela) < ESTREITO;
  const temAproveite = aproveite.faltam.length + aproveite.feitos.length > 0;
  const Seta = recolhido ? ChevronDown : ChevronUp;
  // A faixa tem uma linha só (`FaixaDoPainel`): no celular o andamento e o Dispensar não cabem ao lado do título.
  const celular = janela < LARGURA_MENU_LATERAL;
  const andamento = (
    <>
      <View style={estilos.progresso}>
        <Texto variante="rotulo" numerico cor={cores.texto}>{passos.progresso}</Texto>
        <View style={estilos.barra}>
          <BarraProgresso feitas={passos.feitos} total={passos.total} cor={cores.texto} trilho={cores.borda} rotulo="Para começar" valorEmTexto={`${passos.progresso} feitos`} />
        </View>
      </View>
      <Botao rotulo="Dispensar" rotuloAcessivel="Dispensar os primeiros passos" tipo="fantasma" aoTocar={aoDispensar} />
    </>
  );
  const noAlto = concluido ? (
    <IconeBotao Icone={X} moldura rotulo="Tirar os primeiros passos do Início" aoTocar={aoDispensar} />
  ) : (
    <>
      {celular ? null : andamento}
      <IconeBotao Icone={Seta} moldura rotulo={recolhido ? 'Mostrar os primeiros passos' : 'Recolher os primeiros passos'} aoTocar={() => setRecolhido((v) => !v)} />
    </>
  );
  const grupoComecar = (
    <Grupo titulo="Para começar">
      {concluido ? null : (
        <View role="list" style={estilos.linhas}>
          {comecar.faltam.map((p) => (p.id === passos.proximo
            ? <PassoAberto key={p.id} passo={p} {...acoes} />
            : <LinhaDoPasso key={p.id} passo={p} estreito={estreito} aoAbrir={acoes.aoAbrir} />))}
        </View>
      )}
      <Feitos passos={comecar.feitos} />
    </Grupo>
  );
  return (
    <Cartao cabecalho={<FaixaDoPainel ref={concluido ? undefined : alvo} titulo={concluido ? TITULO_CONCLUIDO : TITULO_DO_BLOCO} acoes={noAlto} />}>
      {/* No corpo e não na faixa: a frase tem mais de uma linha. */}
      {concluido ? <Texto variante="suave">{temAproveite ? FRASE_CONCLUIDO : FRASE_CONCLUIDO_SEM_OPCIONAIS}</Texto> : null}
      {celular && !concluido ? <View style={estilos.andamento}>{andamento}</View> : null}
      {recolhido && !concluido ? null : (
        <View onLayout={aoMedir} testID="primeiros-passos" style={[estilos.grupos, largura >= LADO_A_LADO && temAproveite ? estilos.ladoALado : null]}>
          <View style={largura >= LADO_A_LADO && temAproveite ? estilos.comecar : null}>{grupoComecar}</View>
          {temAproveite ? (
            <View style={largura >= LADO_A_LADO ? estilos.aproveite : null}>
              <Grupo titulo="Aproveite mais" detalhe="Opcional">
                <Grade gap={espaco(3)} colunas={(l) => (l >= DUAS_COLUNAS ? 2 : 1)}>
                  {aproveite.faltam.map((p) => <PassoOpcional key={p.id} passo={p} estreito={estreito} aoAbrir={acoes.aoAbrir} />)}
                </Grade>
                <Feitos passos={aproveite.feitos} />
              </Grupo>
            </View>
          ) : null}
        </View>
      )}
    </Cartao>
  );
}

function Grupo({ titulo, detalhe, children }: { titulo: string; detalhe?: string; children: ReactNode }) {
  return (
    <View style={estilos.grupo}>
      <View style={estilos.tituloDoGrupo}>
        <Texto variante="bloco" nivel={3}>{titulo}</Texto>
        {detalhe ? <Texto variante="suave">{detalhe}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

function abrir(b: BotaoDoPasso, aoAbrir: Acoes['aoAbrir']) {
  aoAbrir(b.marca);
  router.push(b.destino as Href);
}

function Numero({ n }: { n: number | null }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.numero, { borderColor: cores.bordaCampo }]}>
      <Texto variante="rotulo" numerico cor={cores.texto}>{String(n)}</Texto>
    </View>
  );
}

/** O próximo passo: aberto, com a frase e o botão principal; o segundo jeito de fazer (ou "Já conferi") ao lado dele. */
function PassoAberto({ passo, aoAbrir, aoConferir, conferindo }: { passo: PassoMontado } & Acoes) {
  const { cores } = useTema();
  const Icone = ICONES[passo.icone];
  const marca = passo.botoes.find((b) => b.marca)?.marca;
  return (
    <View role="listitem" style={[estilos.aberto, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
      <Numero n={passo.numero} />
      <View style={estilos.textoDoAberto}>
        <View style={estilos.tituloDoAberto}>
          <Icone size={18} color={cores.texto} />
          <Texto variante="bloco" style={estilos.encolhe}>{passo.titulo}</Texto>
        </View>
        <Texto variante="suave">{passo.frase}</Texto>
        <LinhaDeAcoes>
          {passo.botoes.map((b, i) => (
            <Botao key={b.rotulo} rotulo={b.rotulo} tipo={i === 0 ? 'primario' : 'secundario'} aoTocar={() => abrir(b, aoAbrir)} />
          ))}
          {marca ? <Botao rotulo="Já conferi" rotuloAcessivel={`Já conferi: ${passo.titulo}`} tipo="secundario" Icone={Check} carregando={conferindo} aoTocar={() => aoConferir(marca)} /> : null}
        </LinhaDeAcoes>
      </View>
    </View>
  );
}

/** Passo que falta, em uma linha: o botão fica colado ao texto (nunca na outra ponta) ou, se ainda não dá, o motivo. */
function LinhaDoPasso({ passo, estreito, aoAbrir }: { passo: PassoMontado; estreito: boolean; aoAbrir: Acoes['aoAbrir'] }) {
  const { cores } = useTema();
  const Icone = ICONES[passo.icone];
  const botao = passo.botoes[0];
  return (
    <View role="listitem" style={estilos.linha}>
      <Numero n={passo.numero} />
      {estreito ? null : <Icone size={18} color={cores.textoSuave} />}
      <Texto style={estreito ? estilos.flex : estilos.tituloDaLinha}>{passo.titulo}</Texto>
      {botao ? (
        <Botao tamanho="pequeno" tipo="secundario" rotulo={estreito ? 'Abrir' : botao.rotulo} rotuloAcessivel={estreito ? `Abrir: ${passo.titulo}` : `${botao.rotulo}: ${passo.titulo}`}
          aoTocar={() => abrir(botao, aoAbrir)} />
      ) : (
        <View style={[estilos.bloqueio, estreito ? estilos.bloqueioEmbaixo : null]}>
          <Lock size={14} color={cores.textoSuave} />
          <Texto variante="pequeno" style={estilos.encolhe}>{passo.bloqueio}</Texto>
        </View>
      )}
    </View>
  );
}

/** Recurso opcional: ícone, nome, o ganho e o botão ao lado (embaixo no celular). Sem número. */
function PassoOpcional({ passo, estreito, aoAbrir }: { passo: PassoMontado; estreito: boolean; aoAbrir: Acoes['aoAbrir'] }) {
  const { cores } = useTema();
  const Icone = ICONES[passo.icone];
  const botao = passo.botoes[0];
  const acao = botao ? (
    <Botao tamanho="pequeno" tipo="secundario" rotulo={botao.rotulo} rotuloAcessivel={`${botao.rotulo}: ${passo.titulo}`} aoTocar={() => abrir(botao, aoAbrir)} />
  ) : null;
  return (
    <View style={estilos.opcional}>
      <View style={[estilos.icone, { backgroundColor: cores.superficie2 }]}><Icone size={18} color={cores.texto} /></View>
      <View style={estilos.textoDoOpcional}>
        <Texto style={estilos.forte}>{passo.titulo}</Texto>
        <Texto variante="suave">{passo.frase}</Texto>
        {estreito ? acao : null}
      </View>
      {estreito ? null : acao}
    </View>
  );
}

/** "4 feitos", recolhido; aberto, só os nomes. */
function Feitos({ passos }: { passos: readonly PassoMontado[] }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  if (!passos.length) return null;
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} aria-expanded={aberto} onPress={() => setAberto((v) => !v)}
        style={(e) => [estilos.feitos, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
        <Check size={16} color={cores.sucesso} strokeWidth={2.5} />
        <Texto numerico cor={cores.textoSuave}>{resumoDosFeitos(passos.length)}</Texto>
        <Seta size={16} color={cores.textoSuave} />
      </Pressable>
      {aberto ? (
        <View role="list" style={estilos.listaDosFeitos}>
          {passos.map((p) => (
            <View key={p.id} role="listitem" style={estilos.itemFeito}>
              <Check size={16} color={cores.sucesso} strokeWidth={2.5} />
              <Texto variante="suave" style={estilos.encolhe}>{p.titulo}</Texto>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  encolhe: { flexShrink: 1 },
  progresso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  barra: { width: 96 },
  grupos: { gap: espaco(4) },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(5) },
  comecar: { flex: 2, minWidth: 0 },
  aproveite: { flex: 3, minWidth: 0 },
  grupo: { gap: espaco(1.5) },
  tituloDoGrupo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  linhas: { gap: espaco(0.5) },
  aberto: { flexDirection: 'row', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(2), marginBottom: espaco(1) },
  textoDoAberto: { flex: 1, minWidth: 0, gap: espaco(1), maxWidth: 560 },
  tituloDoAberto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 28 },
  // O recuo do passo aberto: os números de todos ficam na mesma coluna.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: espaco(1.5), minHeight: ALVO_TOQUE, paddingLeft: espaco(2) + 1 },
  tituloDaLinha: { flexShrink: 1, width: 280 },
  numero: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  bloqueio: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  bloqueioEmbaixo: { flexBasis: '100%', paddingLeft: 28 + espaco(1.5) },
  opcional: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  icone: { width: 36, height: 36, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textoDoOpcional: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, maxWidth: 380 },
  forte: { fontFamily: fontes.semi },
  feitos: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), marginLeft: -espaco(1), borderRadius: RAIO_CONTROLE },
  listaDosFeitos: { gap: espaco(1), paddingBottom: espaco(1) },
  itemFeito: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 24 },
  andamento: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
});
