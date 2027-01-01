import { Medal, Play, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Desafio, MarcaDoDesafio, TentativaDoCampeonato } from '../../api/comunidadeTipos';
import { foiCorrigida, meuResultado, seloDaTentativa, tentativasUsadas, textoDaMarca, textoDoMotivoDaRecusa } from '../../dominio/campeonatoDeMarca';
import { dataHoraParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { SubtituloDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

interface Props {
  desafio: Desafio;
  marca: MarcaDoDesafio;
  aoVer: (t: TentativaDoCampeonato) => void;
  aoApagar: (t: TentativaDoCampeonato) => void;
  aoMostrarVideo: (mostrar: boolean) => void;
  /** Veio do aparelho, que não guarda o motivo da recusa: a linha dele não aparece. */
  doAparelho?: boolean;
}

/** A parte de quem participa: o resultado, o que a equipe decidiu de cada tentativa e a escolha de mostrar o vídeo. */
export function MinhasTentativas({ desafio, marca, aoVer, aoApagar, aoMostrarVideo, doAparelho = false }: Props) {
  const { cores } = useTema();
  const tentativas = desafio.minhasTentativas ?? [];
  const resultado = meuResultado(desafio);
  const maximo = marca.tentativasMaximas;
  return (
    <View style={estilos.blocos}>
      {resultado ? (
        <View style={estilos.resultado}>
          <Medal size={20} color={cores.textoSuave} aria-hidden />
          <Texto variante="bloco" style={estilos.encolher}>{resultado}</Texto>
        </View>
      ) : null}
      {tentativas.length ? (
        <View>
          <SubtituloDeDados>{`Suas tentativas (${tentativasUsadas(desafio)} de ${maximo})`}</SubtituloDeDados>
          <View role="list">
            {tentativas.map((t, i) => (
              <LinhaDaTentativa key={t.id} tentativa={t} doAparelho={doAparelho} marca={marca} comFio={i < tentativas.length - 1} aoVer={() => aoVer(t)} aoApagar={() => aoApagar(t)} />
            ))}
          </View>
        </View>
      ) : resultado ? null : (
        <Texto variante="suave">{`Você está participando e ainda não enviou nenhuma marca. ${maximo === 1 ? 'Você tem uma tentativa.' : `São até ${maximo} tentativas, e vale a melhor validada.`}`}</Texto>
      )}
      <Interruptor rotulo="Mostrar meu vídeo aos participantes" valor={!!desafio.mostrarVideo} aoMudar={aoMostrarVideo}
        ajuda={`Ligado, os participantes veem o vídeo da sua melhor marca ${marca.placarEscondido && desafio.situacao !== 'ENCERRADO' ? 'depois do resultado' : 'no placar'}. Você pode mudar quando quiser.`} />
    </View>
  );
}

function LinhaDaTentativa({ tentativa: t, marca, comFio, aoVer, aoApagar, doAparelho }: {
  tentativa: TentativaDoCampeonato; marca: MarcaDoDesafio; comFio: boolean; aoVer: () => void; aoApagar: () => void; doAparelho: boolean;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const selo = seloDaTentativa(t.situacao);
  const enviada = textoDaMarca(t.cargaKg, t.repeticoes, marca.criterio, unidade);
  const vale = textoDaMarca(t.cargaValidadaKg ?? t.cargaKg, t.repeticoesValidadas ?? t.repeticoes, marca.criterio, unidade);
  const naoTerminou = t.situacao === 'ENVIANDO';
  const apagavel = naoTerminou || t.situacao === 'AGUARDANDO';
  const vePlayer = t.temVideo && !naoTerminou;
  return (
    <View role="listitem" style={[estilos.linha, comFio ? { borderBottomWidth: 1, borderBottomColor: cores.divisor } : null]}>
      <View style={estilos.topo}>
        <Texto variante="bloco" numerico style={estilos.marca}>{vale}</Texto>
        <Selo texto={selo.texto} tipo={selo.tipo} />
      </View>
      {foiCorrigida(t) ? <Texto numerico>{`A equipe corrigiu. Você tinha enviado ${enviada}.`}</Texto> : null}
      {t.situacao === 'RECUSADA' && !doAparelho ? <Texto>{`Motivo: ${textoDoMotivoDaRecusa(t.motivo)}.${t.observacao ? ` ${t.observacao}` : ''}`}</Texto> : null}
      <Texto variante="pequeno" numerico>
        {naoTerminou ? 'O vídeo não chegou inteiro. Esta não gasta tentativa: envie a marca de novo.' : `Enviada em ${dataHoraParaTela(t.enviadaEm)}`}
      </Texto>
      {vePlayer || apagavel ? (
        <LinhaDeAcoes>
          {vePlayer ? <Botao rotulo="Ver vídeo" rotuloAcessivel={`Ver vídeo de ${vale}`} tipo="secundario" tamanho="pequeno" Icone={Play} aoTocar={aoVer} /> : null}
          {apagavel ? <Botao rotulo="Apagar" rotuloAcessivel={`Apagar tentativa de ${vale}`} tipo="secundario" tamanho="pequeno" Icone={Trash2} aoTocar={aoApagar} /> : null}
        </LinhaDeAcoes>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  resultado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  encolher: { flex: 1, minWidth: 0 },
  linha: { gap: espaco(0.5), paddingVertical: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  marca: { flexShrink: 1 },
});
