import { router, type Href } from 'expo-router';
import { ArrowUp, ChevronDown, ChevronUp, ShieldCheck, Undo2 } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ModoDaGamificacao, PatenteDasRegras, RegrasDaGamificacao, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { degraus, regrasDasPatentes, RITMO_DA_ESTIMATIVA, tempoEstimado, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { listaDaPatente } from '../../dominio/filtrosDeAlunos';
import { nomeDaPatente, progressoDaPatente, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { PatenteComEnfeites } from '../../ui/EnfeitesDaPatente';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { Patente } from '../../ui/Patente';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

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
  const detalhe = patentes.find((p) => p.codigo === aberta);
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
          {detalhe ? <Detalhe patente={detalhe} modo={regras.modo} meu={meu} comLinkDaLista={comLinkDaLista} /> : null}
        </>
      ) : (
        <View style={estilos.lista}>
          {patentes.map((p) => (
            <Fragment key={p.codigo}>
              {botao(p)}
              {p.codigo === aberta ? <Detalhe patente={p} modo={regras.modo} meu={meu} comLinkDaLista={comLinkDaLista} /> : null}
            </Fragment>
          ))}
        </View>
      )}
      <ListaComIcones compacta itens={comIcones(regrasDasPatentes(regras), [ArrowUp, ShieldCheck, Undo2])} />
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
      <PatenteComEnfeites patente={{ codigo: p.codigo }} tamanho={64} />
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

function Detalhe({ patente: p, modo, meu, comLinkDaLista }: {
  patente: PatenteDasRegras; modo: ModoDaGamificacao; meu?: ResumoDaGamificacao; comLinkDaLista?: boolean;
}) {
  const { cores } = useTema();
  const tempo = tempoEstimado(p.semanasEstimadas, modo);
  const minhaDivisao = meu?.patente.codigo === p.codigo ? meu.patente.inicio : null;
  return (
    <View testID={`detalhe-${p.codigo}`} role="group" aria-label={p.nome} style={[estilos.detalhe, { borderColor: cores.divisor }]}>
      <View style={estilos.divisoes}>
        {degraus([p]).map((d) => (
          <View key={d.inicio} style={estilos.divisao}>
            <Patente patente={d} tamanho={56} />
            <Texto style={[estilos.nome, estilos.centrado]}>{nomeDaPatente(d)}</Texto>
            <Texto variante="pequeno" numerico style={estilos.centrado}>{textoDoXp(d.inicio)}</Texto>
            {d.inicio === minhaDivisao ? <Texto variante="pequeno" cor={cores.texto} style={[estilos.marca, estilos.centrado]}>Você está aqui</Texto> : null}
          </View>
        ))}
      </View>
      <Texto variante="suave">
        {tempo ? `Leva cerca de ${tempo} para chegar, ${RITMO_DA_ESTIMATIVA[modo]}.` : 'É onde todo mundo começa.'}
      </Texto>
      {p.alunos ? <AlunosDaPatente key={p.codigo} alunos={p.alunos} lista={comLinkDaLista ? listaDaPatente(p.codigo) : undefined} /> : null}
    </View>
  );
}

function AlunosDaPatente({ alunos, lista }: { alunos: readonly { id: string; nome: string }[]; lista?: Href }) {
  const { cores } = useTema();
  const { limite, mostrarMais } = useMostrarMais('alunos-da-patente');
  if (!alunos.length) return <Texto variante="suave">Nenhum aluno nesta patente agora.</Texto>;
  return (
    <View style={estilos.alunos}>
      <Texto variante="rotulo">Alunos nesta patente</Texto>
      <View role="list" style={estilos.nomes}>
        {alunos.slice(0, limite).map((a) => {
          const ficha = `/treinador/alunos/${a.id}` as Href;
          return (
            <View key={a.id} role="listitem" style={estilos.itemDoNome}>
              <Pressable accessibilityRole="link" accessibilityLabel={a.nome} {...propsDeLink(ficha, () => router.push(ficha))}
                style={(estado) => [estilos.link, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
                <Texto numberOfLines={1} style={estilos.sublinhado}>{a.nome}</Texto>
              </Pressable>
            </View>
          );
        })}
      </View>
      <MostrarMais limite={limite} total={alunos.length} aoMostrarMais={mostrarMais} />
      {lista ? (
        <Pressable accessibilityRole="link" {...propsDeLink(lista, () => router.push(lista))}
          style={(estado) => [estilos.link, estilos.verNaLista, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
          <Texto style={estilos.sublinhado}>Ver na lista de alunos</Texto>
        </Pressable>
      ) : null}
    </View>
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
  detalhe: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(2), gap: espaco(2) },
  divisoes: { flexDirection: 'row', gap: espaco(1) },
  divisao: { flex: 1, minWidth: 0, alignItems: 'center', gap: espaco(0.25) },
  alunos: { gap: espaco(0.5) },
  // O recuo negativo alinha o primeiro nome com o rótulo; o fundo do hover fica com folga.
  nomes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1), marginHorizontal: -espaco(1) },
  itemDoNome: { maxWidth: '100%' },
  link: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  sublinhado: { textDecorationLine: 'underline' },
  verNaLista: { alignSelf: 'flex-start', marginHorizontal: -espaco(1) },
});
