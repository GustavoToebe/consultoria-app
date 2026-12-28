import { ArrowUp, ChevronDown, ChevronUp, ShieldCheck, Undo2 } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PatenteDasRegras, RegrasDaGamificacao } from '../../api/gamificacaoTipos';
import { regrasDasPatentes, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { PatenteComEnfeites } from '../../ui/EnfeitesDaPatente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { DetalheDaPatente } from './DetalheDaPatente';

/** Largura do corpo do cartão em que as oito cabem lado a lado, no tamanho de texto padrão. */
const LARGURA_EM_LINHA = 600;

interface Props {
  regras: RegrasDaGamificacao;
  /** Largura do corpo do cartão, de quem monta a tela: decide entre a linha e a lista já no primeiro desenho. */
  largura: number;
  /** Com a gamificação ligada: o elo aberto leva à lista de alunos filtrada por ele. */
  comLinkDaLista?: boolean;
}

/** "Os elos" para a equipe: os oito do menor para o maior; tocar num abre as divisões, o tempo estimado e os alunos. O do aluno é `ElosDoAluno`. */
export function CartaoDasPatentes({ regras, largura, comLinkDaLista }: Props) {
  const { patentes } = regras;
  const { fatorTexto } = useTema();
  const [aberta, setAberta] = useState<string | null>(null);
  const emLinha = largura >= LARGURA_EM_LINHA * fatorTexto;
  const detalhe = (p: PatenteDasRegras) => (
    <DetalheDaPatente key={p.codigo} modo={regras.modo} patentes={patentes} patente={p} largura={largura} emLinha={emLinha} comLinkDaLista={comLinkDaLista} />
  );
  const botao = (p: PatenteDasRegras) => (
    <BotaoDaPatente patente={p} emLinha={emLinha} aberta={p.codigo === aberta}
      aoTocar={() => setAberta(p.codigo === aberta ? null : p.codigo)} />
  );
  return (
    <Cartao titulo="Os elos">
      {emLinha ? (
        <>
          <View role="list" aria-label="Do menor para o maior" style={estilos.fila}>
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
      <ListaComIcones compacta itens={comIcones(regrasDasPatentes(regras), [ArrowUp, ShieldCheck, Undo2])} />
    </Cartao>
  );
}

function BotaoDaPatente({ patente: p, emLinha, aberta, aoTocar }: {
  patente: PatenteDasRegras; emLinha: boolean; aberta: boolean; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const Seta = aberta ? ChevronUp : ChevronDown;
  const xp = textoDoXp(p.divisoes[0].xp);
  const alunos = p.total == null ? null : textoDosAlunos(p.total);
  const centro = emLinha ? estilos.centrado : null;
  return (
    <Pressable testID={`patente-${p.codigo}`} accessibilityRole="button" accessibilityState={{ expanded: aberta }} aria-expanded={aberta}
      accessibilityLabel={[p.nome, xp, alunos].filter(Boolean).join(', ')} onPress={aoTocar}
      style={(estado) => [estilos.botao, emLinha ? estilos.botaoEmLinha : estilos.botaoNaLista, {
        backgroundColor: aberta || sobre(estado) ? cores.sobre : cores.superficie2,
        borderColor: aberta ? cores.bordaCampo : 'transparent',
      }]}>
      <PatenteComEnfeites patente={{ codigo: p.codigo }} tamanho={64} />
      <View style={emLinha ? null : estilos.textos}>
        <Texto style={[estilos.nome, centro]}>{p.nome}</Texto>
        <Texto variante="pequeno" numerico style={centro}>{xp}</Texto>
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
  setaEmbaixo: { marginTop: 'auto' },
  centrado: { textAlign: 'center' },
});
