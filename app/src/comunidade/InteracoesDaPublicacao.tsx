import { MessageSquare, SmilePlus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { CodigoDeReacao, PostDoMural } from '../api/comunidadeTipos';
import { REACOES, reagiu, rotuloDaReacao, totalDaReacao } from '../dominio/comunidade';
import { inteiroComMilhar } from '../dominio/formatos';
import { reacoesComContagem, textoDosComentarios } from '../dominio/publicacoesDoMural';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { BalaoAncorado, elementoDaWeb, foraDe } from '../ui/Balao';
import { sobre } from '../ui/sobre';
import { useTabEntreGatilhoEBalao } from '../ui/tabDoBalao';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';

type Reagir = (codigo: CodigoDeReacao, ligar: boolean) => void;

/**
 * O pé de uma publicação (22/12), logo depois do conteúdo: só as reações que alguém marcou, com a contagem; "Reagir", que
 * abre as cinco num balão (nada empurra o cartão); e os comentários. "Você reagiu" fica no preenchimento, no contorno forte,
 * no negrito e no nome acessível, nunca só na cor. Sem `aoReagir`, as contagens ficam para leitura.
 */
export function InteracoesDaPublicacao({ post, aoReagir, ocupado, aoComentarios, podeComentar }: {
  post: Pick<PostDoMural, 'reacoes' | 'minhasReacoes' | 'totalComentarios' | 'autorNome'>;
  aoReagir?: Reagir;
  /** Um pedido deste post em curso: trava as reações até a resposta. */
  ocupado?: boolean;
  aoComentarios: () => void;
  podeComentar: boolean;
}) {
  const { cores } = useTema();
  const gatilho = useRef<View>(null);
  const comentarios = textoDosComentarios(post.totalComentarios, podeComentar);
  return (
    <View style={estilos.linha}>
      {reacoesComContagem(post).map((r) => {
        const total = totalDaReacao(post, r.codigo);
        const minha = reagiu(post, r.codigo);
        const rotulo = rotuloDaReacao(r.rotulo, total, minha);
        const desenho = (fundo: string) => (
          <View style={[estilos.pilula, { backgroundColor: minha ? cores.sobre : fundo, borderColor: minha ? cores.bordaCampo : cores.divisor }]}>
            <Texto aria-hidden style={estilos.emoji}>{r.emoji}</Texto>
            <Texto numerico aria-hidden cor={cores.texto} style={{ fontFamily: minha ? fontes.semi : fontes.medio }}>{inteiroComMilhar(total)}</Texto>
          </View>
        );
        if (!aoReagir) return <View key={r.codigo} accessible accessibilityLabel={rotulo}>{desenho('transparent')}</View>;
        return (
          <Pressable key={r.codigo} accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ disabled: !!ocupado, busy: !!ocupado }}
            aria-pressed={minha} disabled={ocupado} style={estilos.alvo}
            onPress={() => {
              // A última marca some com a contagem: o foco passa para o "Reagir" em vez de cair no começo da página.
              if (minha && total === 1) gatilho.current?.focus();
              aoReagir(r.codigo, !minha);
            }}>
            {(estado) => desenho(sobre(estado) ? cores.superficie2 : 'transparent')}
          </Pressable>
        );
      })}
      {aoReagir ? <BotaoReagir gatilho={gatilho} post={post} aoReagir={aoReagir} ocupado={ocupado} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${comentarios}, publicação de ${post.autorNome}`} onPress={aoComentarios}
        style={(estado) => [estilos.acao, sobre(estado) && { backgroundColor: cores.sobre }]}>
        <MessageSquare size={18} color={cores.texto} aria-hidden />
        <Texto variante="suave" cor={cores.texto}>{comentarios}</Texto>
      </Pressable>
    </View>
  );
}

function BotaoReagir({ gatilho, post, aoReagir, ocupado }: {
  gatilho: React.RefObject<View | null>;
  post: Pick<PostDoMural, 'reacoes' | 'minhasReacoes' | 'autorNome'>; aoReagir: Reagir; ocupado?: boolean;
}) {
  const { cores } = useTema();
  const balao = useRef<View>(null);
  const [aberto, setAberto] = useState(false);
  const fechar = (devolverFoco: boolean) => {
    setAberto(false);
    if (devolverFoco) gatilho.current?.focus();
  };
  useTeclado(aberto, ({ key }) => {
    if (key !== 'Escape') return false;
    fechar(true);
    return true;
  });
  useTabEntreGatilhoEBalao(Platform.OS === 'web' && aberto, gatilho, balao, () => setAberto(false));
  useEffect(() => {
    if (Platform.OS !== 'web' || !aberto) return undefined;
    const fora = (e: MouseEvent) => { if (foraDe(e.target, gatilho.current, balao.current)) setAberto(false); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto, gatilho]);
  return (
    <>
      <Pressable ref={gatilho} accessibilityRole="button" accessibilityLabel={`Reagir à publicação de ${post.autorNome}`}
        accessibilityState={{ expanded: aberto, busy: !!ocupado }} aria-expanded={aberto}
        // Ocupado não desabilita: o botão acabou de receber o foco de volta, e desabilitado o perderia.
        onPress={() => { if (!ocupado) setAberto((a) => !a); }}
        style={(estado) => [estilos.acao, (aberto || sobre(estado)) && { backgroundColor: cores.sobre }]}>
        <SmilePlus size={18} color={cores.texto} aria-hidden />
        <Texto variante="suave" cor={cores.texto}>Reagir</Texto>
      </Pressable>
      {aberto ? (
        <BalaoAncorado ancora={gatilho} lado="acima" balaoRef={balao} aoFechar={() => fechar(false)}
          propsDoBalao={{ role: 'group', 'aria-label': 'Escolher a reação' }}
          estilo={[estilos.balao, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo }]}>
          {REACOES.map((r) => {
            const minha = reagiu(post, r.codigo);
            return (
              <Pressable key={r.codigo} accessibilityRole="button" accessibilityLabel={minha ? `${r.rotulo}, você reagiu` : r.rotulo} aria-pressed={minha}
                onPress={() => {
                  fechar(elementoDaWeb(balao.current) !== null);
                  aoReagir(r.codigo, !minha);
                }}
                style={(estado) => [estilos.opcao, { borderColor: minha ? cores.bordaCampo : 'transparent', backgroundColor: minha || sobre(estado) ? cores.sobre : 'transparent' }]}>
                <Texto aria-hidden style={estilos.emojiGrande}>{r.emoji}</Texto>
              </Pressable>
            );
          })}
        </BalaoAncorado>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, justifyContent: 'center' },
  pilula: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5),
    minHeight: 32, minWidth: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: 16, borderWidth: 1,
  },
  emoji: { fontSize: 15, lineHeight: 20 },
  emojiGrande: { fontSize: 22, lineHeight: 28 },
  acao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1) },
  balao: { flexDirection: 'row', gap: 2, padding: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE + 4 },
  opcao: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
