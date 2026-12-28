import { router } from 'expo-router';
import { ArrowRight, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ModoDaGamificacao, PatenteDasRegras, PatenteDoAluno, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { alunosDaPatente, filtrarAlunosDaPatente } from '../../dominio/alunosDaPatente';
import { degraus, RITMO_DA_ESTIMATIVA, tempoEstimado, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { listaDaPatente } from '../../dominio/filtrosDeAlunos';
import { nomeDaPatente, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Patente } from '../../ui/Patente';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { AlunosDaPatente, PatenteSemAlunos, type FiltroComPagina } from './AlunosDaPatente';

/** Corpo do cartão em que as três divisões cabem lado a lado com tudo numa linha; antes disso, o nome em cima do resto. */
const DIVISAO_NUMA_LINHA = 900;

interface Props {
  modo: ModoDaGamificacao;
  patentes: readonly PatenteDasRegras[];
  patente: PatenteDasRegras;
  /** Largura do corpo do cartão. */
  largura: number;
  /** As oito em linha: há largura para as divisões lado a lado. */
  emLinha: boolean;
  meu?: ResumoDaGamificacao;
  comLinkDaLista?: boolean;
}

/** A patente aberta: nome e tempo estimado, as divisões e, só para a equipe, os alunos dela (as divisões viram filtro). */
export function DetalheDaPatente({ modo, patentes, patente: p, largura, emLinha, meu, comLinkDaLista }: Props) {
  const { cores, fatorTexto } = useTema();
  const emDuasLinhas = emLinha && largura < DIVISAO_NUMA_LINHA * fatorTexto;
  const [filtro, setFiltro] = useState<FiltroComPagina>({ divisao: null, busca: '', ordem: 'SUBIR', pagina: 1 });
  const mudar = (parte: Partial<FiltroComPagina>) => setFiltro((f) => ({ ...f, pagina: 1, ...parte }));
  const tempo = tempoEstimado(p.semanasEstimadas, modo);
  const divisoes = degraus([p]);
  const alunos = p.alunos ? alunosDaPatente(patentes, p.codigo) : null;
  const escolhida = divisoes.find((d) => d.inicio === filtro.divisao);
  return (
    <View testID={`detalhe-${p.codigo}`} role="group" aria-label={p.nome} style={[estilos.detalhe, emLinha ? estilos.detalheLargo : null, { borderColor: cores.divisor }]}>
      <View>
        <View style={estilos.topo}>
          <Texto variante="subtitulo" nivel={3}>{p.nome}</Texto>
          {comLinkDaLista && alunos?.length ? <VerNaLista codigo={p.codigo} /> : null}
        </View>
        <Texto variante="suave">
          {tempo ? `Leva cerca de ${tempo} para chegar, ${RITMO_DA_ESTIMATIVA[modo]}.` : 'É onde todo mundo começa.'}
        </Texto>
      </View>
      {divisoes.length > 1 ? (
        <View role="group" aria-label="Divisões" style={emLinha ? estilos.divisoesEmLinha : estilos.divisoes}>
          {divisoes.map((d) => (
            <Divisao key={d.inicio} degrau={d} emDuasLinhas={emDuasLinhas} minha={meu?.patente.codigo === p.codigo && meu.patente.inicio === d.inicio}
              alunos={alunos?.filter((a) => a.degrau.inicio === d.inicio).length} escolhida={d === escolhida}
              aoTocar={alunos?.length ? () => mudar({ divisao: d === escolhida ? null : d.inicio }) : undefined} />
          ))}
        </View>
      ) : null}
      {!alunos ? null : alunos.length ? (
        <AlunosDaPatente nome={p.nome} alunos={filtrarAlunosDaPatente(alunos, filtro)} temParaOndeSubir={alunos[0].faltam !== null} largura={largura}
          filtro={filtro} aoMudar={mudar} divisao={escolhida ? nomeDaPatente(escolhida) : null} />
      ) : <PatenteSemAlunos patentes={patentes} codigo={p.codigo} />}
    </View>
  );
}

function VerNaLista({ codigo }: { codigo: PatenteDasRegras['codigo'] }) {
  const { cores } = useTema();
  const lista = listaDaPatente(codigo);
  return (
    <Pressable accessibilityRole="link" {...propsDeLink(lista, () => router.push(lista))}
      style={(estado) => [estilos.verNaLista, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      <Texto style={estilos.nome}>Ver na lista de alunos</Texto>
      <ArrowRight size={16} color={cores.texto} aria-hidden />
    </Pressable>
  );
}

/** "Ferro III · 0 XP · 96 alunos". Com `aoTocar` é filtro (a escolhida tem contorno e ✓); sem ele, só o texto. */
function Divisao({ degrau: d, emDuasLinhas, alunos, minha, escolhida, aoTocar }: {
  degrau: PatenteDoAluno; emDuasLinhas: boolean; alunos?: number; minha: boolean; escolhida: boolean; aoTocar?: () => void;
}) {
  const { cores } = useTema();
  const quebra = emDuasLinhas ? '\n' : ' · ';
  const resto = [textoDoXp(d.inicio), alunos === undefined ? null : textoDosAlunos(alunos)].filter(Boolean).join(' · ');
  const conteudo = (
    <>
      <Patente patente={d} tamanho={28} />
      <Texto variante="pequeno" numerico cor={minha ? cores.texto : undefined} style={estilos.encolhe}>
        <Texto style={estilos.nome}>{nomeDaPatente(d)}</Texto>
        {`${quebra}${resto}${minha ? `${quebra}Você está aqui` : ''}`}
      </Texto>
    </>
  );
  if (!aoTocar) return <View style={[estilos.divisao, emDuasLinhas ? estilos.terco : null]}>{conteudo}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${nomeDaPatente(d)} · ${resto}`} aria-pressed={escolhida} onPress={aoTocar}
      style={(estado) => [estilos.divisao, estilos.filtro, emDuasLinhas ? estilos.terco : estilos.lugarDaMarca, {
        backgroundColor: escolhida || sobre(estado) ? cores.sobre : cores.superficie2,
        borderColor: escolhida ? cores.bordaCampo : 'transparent',
      }]}>
      {conteudo}
      {/* Fora do fluxo: escolher não empurra as vizinhas nem quebra o texto. */}
      {escolhida ? <View style={[estilos.marca, emDuasLinhas ? null : estilos.marcaNoMeio]}><Check size={16} color={cores.texto} strokeWidth={2.5} aria-hidden /></View> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  detalhe: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1), gap: espaco(2) },
  detalheLargo: { padding: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  encolhe: { flexShrink: 1 },
  // Alvo de 44 sem abrir vão entre o nome da patente e a frase embaixo dele.
  verNaLista: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, marginVertical: -11, paddingHorizontal: espaco(1), marginRight: -espaco(1), borderRadius: RAIO_CONTROLE },
  divisoes: { gap: espaco(0.5) },
  divisoesEmLinha: { flexDirection: 'row', gap: espaco(1) },
  divisao: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: espaco(1), minHeight: 36 },
  filtro: { minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  lugarDaMarca: { paddingRight: espaco(4) },
  terco: { flex: 1, minWidth: 0, maxWidth: 260 },
  marca: { position: 'absolute', top: espaco(1), right: espaco(1) },
  marcaNoMeio: { top: 0, bottom: 0, justifyContent: 'center' },
});
