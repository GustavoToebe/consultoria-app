import { ArrowUp, ChevronDown, ChevronUp, ShieldCheck, Undo2 } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PatenteDasRegras, RegrasDaGamificacao, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { regrasDasPatentes, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { nomeDaPatente, progressoDaPatente, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Patente } from '../../ui/Patente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { DetalheDaPatente } from './DetalheDaPatente';

/** Largura do corpo do cartão em que as oito cabem lado a lado, no tamanho de texto padrão. */
const LARGURA_EM_LINHA = 600;

interface Props {
  regras: RegrasDaGamificacao;
  /** Largura do corpo do cartão, de quem monta a tela: decide entre a linha e a lista já no primeiro desenho. */
  largura: number;
  /** O aluno que está lendo: a patente dele nasce marcada e aberta. */
  meu?: ResumoDaGamificacao;
  /** Equipe com a gamificação ligada: a patente aberta leva à lista de alunos filtrada por ela. */
  comLinkDaLista?: boolean;
}

/** "As patentes": as oito da menor para a maior; tocar numa abre as divisões, o tempo estimado e (só para a equipe) os alunos. */
export function CartaoDasPatentes({ regras, largura, meu, comLinkDaLista }: Props) {
  const { patentes } = regras;
  const { fatorTexto } = useTema();
  const [aberta, setAberta] = useState<string | null>(meu?.patente.codigo ?? null);
  const emLinha = largura >= LARGURA_EM_LINHA * fatorTexto;
  const detalhe = (p: PatenteDasRegras) => (
    <DetalheDaPatente key={p.codigo} patentes={patentes} patente={p} largura={largura} emLinha={emLinha} meu={meu} comLinkDaLista={comLinkDaLista} />
  );
  const botao = (p: PatenteDasRegras) => (
    <BotaoDaPatente patente={p} emLinha={emLinha} aberta={p.codigo === aberta} minha={p.codigo === meu?.patente.codigo}
      aoTocar={() => setAberta(p.codigo === aberta ? null : p.codigo)} />
  );
  return (
    <Cartao titulo="As patentes"
      resumo={meu ? `Você está em ${nomeDaPatente(meu.patente)}. ${progressoDaPatente(meu.xp, meu.patente, meu.seguinte).texto}` : undefined}>
      {emLinha ? (
        <>
          <View role="list" aria-label="Da menor para a maior" style={estilos.fila}>
            {patentes.map((p) => <View key={p.codigo} role="listitem" style={estilos.celula}>{botao(p)}</View>)}
          </View>
          {patentes.filter((p) => p.codigo === aberta).map(detalhe)}
        </>
      ) : (
        <View style={estilos.lista}>
          {patentes.map((p) => (
            <Fragment key={p.codigo}>
              {botao(p)}
              {p.codigo === aberta ? detalhe(p) : null}
            </Fragment>
          ))}
        </View>
      )}
      <ListaComIcones compacta itens={comIcones(regrasDasPatentes(regras.xp), [ArrowUp, ShieldCheck, Undo2])} />
    </Cartao>
  );
}

function BotaoDaPatente({ patente: p, emLinha, aberta, minha, aoTocar }: {
  patente: PatenteDasRegras; emLinha: boolean; aberta: boolean; minha: boolean; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const Seta = aberta ? ChevronUp : ChevronDown;
  const xp = textoDoXp(p.divisoes[0].xp);
  const alunos = p.total == null ? null : textoDosAlunos(p.total);
  const centro = emLinha ? estilos.centrado : null;
  return (
    <Pressable testID={`patente-${p.codigo}`} accessibilityRole="button" accessibilityState={{ expanded: aberta }} aria-expanded={aberta}
      accessibilityLabel={[p.nome, xp, minha ? 'Sua patente' : null, alunos].filter(Boolean).join(', ')} onPress={aoTocar}
      style={(estado) => [estilos.botao, emLinha ? estilos.botaoEmLinha : estilos.botaoNaLista, {
        backgroundColor: aberta || sobre(estado) ? cores.sobre : cores.superficie2,
        borderColor: aberta || minha ? cores.bordaCampo : 'transparent',
      }]}>
      <Patente patente={{ codigo: p.codigo, nome: p.nome, inicio: p.divisoes[0].xp }} tamanho={emLinha ? 48 : 40} />
      <View style={emLinha ? null : estilos.textos}>
        <Texto style={[estilos.nome, centro]}>{p.nome}</Texto>
        <Texto variante="pequeno" numerico style={centro}>{xp}</Texto>
        {minha ? <Texto variante="pequeno" cor={cores.texto} style={[estilos.marca, centro]}>Sua patente</Texto> : null}
      </View>
      {alunos ? <Texto variante="pequeno" numerico cor={p.total ? cores.texto : undefined} style={centro}>{alunos}</Texto> : null}
      <View style={emLinha ? estilos.setaEmbaixo : null}><Seta size={18} color={cores.textoSuave} aria-hidden /></View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: espaco(0.5) },
  celula: { flex: 1, minWidth: 0 },
  lista: { gap: espaco(0.75) },
  botao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center' },
  botaoEmLinha: { flexGrow: 1, paddingVertical: espaco(1), gap: espaco(0.5) },
  botaoNaLista: { flexDirection: 'row', gap: espaco(1.5), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), minHeight: ALVO_TOQUE },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  marca: { fontFamily: fontes.semi },
  setaEmbaixo: { marginTop: 'auto' },
  centrado: { textAlign: 'center' },
});
