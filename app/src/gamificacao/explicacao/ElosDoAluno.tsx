import { ArrowUp, ChevronDown, ChevronUp, ShieldCheck, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { EstiloDoElo, PatenteDoAluno, RegrasDaGamificacao, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { useRelogioDaCena } from '../../aluno/conquistas/patente/relogio';
import { BrilhoQuePassa } from '../../aluno/conquistas/patente/SimboloNovo';
import { EloComBrilho } from '../../comunidade/EloComBrilho';
import { parte, pulo, raioDeDentro } from '../../dominio/desenhoDaPatente';
import { degraus, regrasDasPatentes, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { elosDoAluno, nomeDaPatente, progressoDaPatente, romano, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { arteDoElo } from '../../ui/artesDoElo';
import { PatenteComEnfeites, quadroDaPatente } from '../../ui/EnfeitesDaPatente';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Patente } from '../../ui/Patente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { textoParaChegar } from './DetalheDaPatente';

/** Corpo em que a lista e o elo aberto cabem lado a lado, no tamanho de texto padrão. */
const LADO_A_LADO = 600;
const SIMBOLO_GRANDE = 176;

type Elo = ReturnType<typeof elosDoAluno>[number];

const situacao = ({ atual, falta }: Elo): string => (atual ? 'Você está aqui' : falta ? `Faltam ${textoDoXp(falta)}` : 'Você já passou por aqui');

/**
 * Os elos para o aluno, com a Lenda em cima: quantos alunos há em cada um (só o número), onde ele está e quanto falta. Com
 * espaço, o elo escolhido fica ao lado da lista e começa no dele; no celular ele abre embaixo da própria linha.
 */
export function ElosDoAluno({ regras, meu, largura }: { regras: RegrasDaGamificacao; meu: ResumoDaGamificacao; largura: number }) {
  const { fatorTexto } = useTema();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const aoLado = largura >= LADO_A_LADO * fatorTexto;
  const aberto = escolhido ?? (aoLado ? meu.patente.codigo : null);
  const elos = elosDoAluno(regras.patentes, meu.patente.codigo, meu.xp);
  const detalhe = (e: Elo) => <EloAberto key={e.codigo} elo={e} meu={meu.patente} estilo={meu.estiloDoElo} chegada={textoParaChegar(e, regras.modo)} />;
  return (
    <View style={estilos.bloco}>
      <Texto>{`Você está em ${nomeDaPatente(meu.patente)}. ${progressoDaPatente(meu.xp, meu.patente, meu.seguinte).texto}`}</Texto>
      <View style={aoLado ? estilos.colunas : null}>
        <View role="list" aria-label="Do maior para o menor" style={[estilos.lista, aoLado ? estilos.metade : null]}>
          {elos.map((e) => (
            <View key={e.codigo} role="listitem" style={estilos.lista}>
              <LinhaDoElo elo={e} estilo={meu.estiloDoElo} aberto={e.codigo === aberto} aoLado={aoLado} aoTocar={() => setEscolhido(!aoLado && e.codigo === aberto ? null : e.codigo)} />
              {!aoLado && e.codigo === aberto ? detalhe(e) : null}
            </View>
          ))}
        </View>
        {aoLado ? <View style={estilos.metade}>{elos.filter((e) => e.codigo === aberto).map(detalhe)}</View> : null}
      </View>
      <ListaComIcones compacta itens={comIcones(regrasDasPatentes(regras), [ArrowUp, ShieldCheck, Undo2])} />
    </View>
  );
}

function LinhaDoElo({ elo: e, estilo, aberto, aoLado, aoTocar }: { elo: Elo; estilo?: EstiloDoElo; aberto: boolean; aoLado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const Seta = aberto ? ChevronUp : ChevronDown;
  const alunos = e.total == null ? null : textoDosAlunos(e.total);
  const xp = textoDoXp(e.divisoes[0].xp);
  return (
    <Pressable testID={`patente-${e.codigo}`} accessibilityRole="button" {...(aoLado ? { 'aria-pressed': aberto } : { 'aria-expanded': aberto })}
      accessibilityLabel={[e.nome, xp, situacao(e), alunos].filter(Boolean).join(', ')} onPress={aoTocar}
      style={(estado) => [estilos.linha, aoLado ? null : estilos.linhaEstreita, {
        backgroundColor: aberto || sobre(estado) ? cores.sobre : cores.superficie2,
        borderColor: aberto || e.atual ? cores.bordaCampo : 'transparent',
      }]}>
      <PatenteComEnfeites patente={{ codigo: e.codigo }} estilo={estilo} tamanho={aoLado ? 48 : 40} />
      <View style={estilos.textos}>
        <Texto style={estilos.forte}>{e.nome}</Texto>
        <Texto variante="pequeno" numerico>{xp}</Texto>
        {e.atual || e.falta ? <Texto variante="pequeno" numerico cor={e.atual ? cores.texto : undefined} style={e.atual ? estilos.forte : null}>{situacao(e)}</Texto> : null}
      </View>
      {alunos ? <Texto variante="pequeno" numerico cor={e.total ? cores.texto : undefined}>{alunos}</Texto> : null}
      {aoLado ? null : <Seta size={18} color={cores.textoSuave} aria-hidden />}
    </Pressable>
  );
}

/** O elo grande, com as três divisões; o tempo é uma estimativa. */
function EloAberto({ elo: e, meu, estilo, chegada }: { elo: Elo; meu: PatenteDoAluno; estilo?: EstiloDoElo; chegada: string }) {
  const { cores } = useTema();
  const divisoes = degraus([e]);
  return (
    <View testID={`detalhe-${e.codigo}`} role="group" aria-label={e.nome} style={[estilos.detalhe, { borderColor: cores.divisor }]}>
      <EloGrande elo={e} estilo={estilo} />
      <View>
        <Texto variante="titulo" nivel={3} style={estilos.centro}>{e.nome}</Texto>
        <Texto style={estilos.centro}>{`${situacao(e)}.`}</Texto>
        <Texto variante="suave" style={estilos.centro}>{chegada}</Texto>
      </View>
      {divisoes.length > 1 ? (
        <View role="list" aria-label="Divisões" style={estilos.divisoes}>
          {divisoes.map((d) => {
            const minha = e.atual && d.inicio === meu.inicio;
            return (
              <View key={d.inicio} role="listitem" style={[estilos.divisao, { backgroundColor: cores.superficie2, borderColor: minha ? cores.bordaCampo : 'transparent' }]}>
                <Patente patente={d} estilo={estilo} tamanho={44} />
                <Texto style={[estilos.forte, estilos.centro]}>{romano(d.divisao ?? 0)}</Texto>
                <Texto variante="pequeno" numerico style={estilos.centro}>{textoDoXp(d.inicio)}</Texto>
                {minha ? <Texto variante="pequeno" cor={cores.texto} style={[estilos.forte, estilos.centro]}>Você está aqui</Texto> : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const DURACAO = 1;
const nada = () => undefined;

/** Entra com um pulo e, no Lapidado, recebe um brilho (a faixa tem o recorte da pedra), uma vez; com "Reduzir animações", só o desenho. */
function EloGrande({ elo, estilo }: { elo: Elo; estilo?: EstiloDoElo }) {
  const parado = useMovimentoReduzido();
  const { cena, vida } = useRelogioDaCena({ fim: DURACAO, marca: DURACAO, parado, aoMarcar: nada });
  const entrada = useAnimatedStyle(() => {
    const q = parte(cena.get(), 0, 0.4);
    return { opacity: Math.min(1, q * 4), transform: [{ scale: q < 1 ? 0.6 + 0.4 * pulo(q) : 1 }] };
  });
  const { lado, alto } = quadroDaPatente(elo.codigo);
  const escala = SIMBOLO_GRANDE / lado;
  const raio = raioDeDentro(elo.codigo) * escala;
  return (
    <Animated.View testID="elo-grande" aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.simbolo, entrada]}>
      <EloComBrilho elo={{ codigo: elo.codigo, nome: elo.nome }} estilo={estilo} tamanho={SIMBOLO_GRANDE} />
      {parado || arteDoElo(estilo, elo) ? null : (
        <View style={[estilos.brilho, { left: SIMBOLO_GRANDE / 2 - raio, top: alto * escala - raio, width: raio * 2, height: raio * 2 }]}>
          <BrilhoQuePassa centro={raio} raio={raio} escala={escala} vida={vida} inicio={0.35} />
        </View>
      )}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  metade: { flex: 1, minWidth: 0 },
  lista: { gap: espaco(0.75) },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1),
    borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  textos: { flex: 1, minWidth: 0 },
  linhaEstreita: { gap: espaco(1), paddingHorizontal: espaco(1) },
  forte: { fontFamily: fontes.semi },
  centro: { textAlign: 'center' },
  detalhe: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(2), gap: espaco(2) },
  divisoes: { flexDirection: 'row', gap: espaco(1) },
  divisao: { flex: 1, minWidth: 0, alignItems: 'center', gap: espaco(0.5), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  simbolo: { alignSelf: 'center' },
  brilho: { position: 'absolute' },
});
