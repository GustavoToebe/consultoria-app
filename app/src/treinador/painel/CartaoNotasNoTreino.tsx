import { ChevronRight } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import { sessoesConcluidasDoAlunoParaTreinador } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import {
  contagemDasNotas, limiteDeNotasNoBloco, linhaDaNota, notasParaVer, NOTAS_NAO_CARREGARAM, PERIODO_DAS_NOTAS, sessaoDaNota, temMaisNotas,
  textoDaContagem, TITULO_DAS_NOTAS, TREINO_NAO_ENCONTRADO, VAZIO_DAS_NOTAS,
} from '../../dominio/avisosDeNota';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import type { Fonte } from '../../dominio/painelDoInicio';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FolhaTreinoConcluido } from '../treinoConcluido/FolhaTreinoConcluido';

/**
 * Corpo do bloco "Notas para ver" do Início (D7 e D15, regra `NOTA_NO_TREINO`; o título, os 14 dias e o Todos/Meus ficam na
 * faixa do `BlocoDoPainel`): uma linha por nota que o treinador ainda não abriu, com o aluno, o exercício, o dia do treino e
 * um trecho curto da nota (cortado no servidor; o bloco só existe com `ALUNO_SENSIVEL_LER`). Pequeno mostra 3, Médio 5 e
 * Grande 10; "Ver todas (N)" abre a lista inteira (até as 50 da API) numa `Folha`. Tocar busca o treino concluído daquele dia
 * (`GET /alunos/{id}/sessoes-concluidas`) e abre o "Ver treino" (`FolhaTreinoConcluido`), que marca o "Visto"; ao fechar, o
 * bloco recarrega e a nota sai. Treino ainda não salvo: aviso na tela, a nota fica. A resposta de um toque antigo é descartada.
 */
export function CartaoNotasNoTreino({ fonte, tamanho, hoje, aoAtualizar }: {
  fonte: Fonte<AvisosDeNotaNoTreino>;
  tamanho: TamanhoDoBloco;
  /** Dia de Brasília (`hojeEmBrasilia`). */
  hoje: string;
  /** Recarrega os avisos (depois do "Ver treino" e no "Tentar de novo"). */
  aoAtualizar: () => void;
}) {
  const { avisar } = useAviso();
  const [listaAberta, setListaAberta] = useState(false);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [aberto, setAberto] = useState<{ alunoId: string; sessao: SessaoConcluidaDoServidor } | null>(null);
  // Só o último toque vale: a resposta que chega depois de outro toque é descartada.
  const ultimoToque = useRef(0);

  const avisos = fonte.situacao === 'pronta' && Array.isArray(fonte.dados?.avisos) ? fonte.dados.avisos : null;
  if (!avisos) return <MensagemErro texto={NOTAS_NAO_CARREGARAM} tentarDeNovo={aoAtualizar} />;

  const abrir = async (nota: AvisoDeNotaNoTreino) => {
    const toque = ++ultimoToque.current;
    setListaAberta(false);
    setAbrindo(nota.id);
    try {
      const { sessoes } = await sessoesConcluidasDoAlunoParaTreinador(nota.alunoId, nota.data, nota.data);
      if (toque !== ultimoToque.current) return;
      const sessao = sessaoDaNota(sessoes, nota);
      if (sessao) setAberto({ alunoId: nota.alunoId, sessao });
      else avisar(TREINO_NAO_ENCONTRADO, 'atencao');
    } catch (e) {
      if (toque === ultimoToque.current) avisar(textoDoErro(e), 'perigo');
    } finally {
      if (toque === ultimoToque.current) setAbrindo(null);
    }
  };

  const paraVer = notasParaVer(avisos);
  const limite = limiteDeNotasNoBloco(tamanho);
  const contagem = contagemDasNotas(avisos);
  return (
    <View style={estilos.corpo}>
      {paraVer.length ? (
        <ListaDeNotas notas={paraVer.slice(0, limite)} hoje={hoje} abrindo={abrindo} aoAbrir={(n) => void abrir(n)} />
      ) : <Texto variante="suave">{VAZIO_DAS_NOTAS}</Texto>}
      {temMaisNotas(paraVer.length, limite, contagem) ? (
        <Botao tipo="fantasma" rotulo={`Ver todas (${contagem})`} rotuloAcessivel={`Ver todas as ${textoDaContagem(contagem)}`}
          aoTocar={() => setListaAberta(true)} style={estilos.verTodas} />
      ) : null}
      <Folha visivel={listaAberta} titulo={TITULO_DAS_NOTAS} aoFechar={() => setListaAberta(false)}>
        <View style={estilos.corpo}>
          <Texto variante="suave" numerico>{`${textoDaContagem(contagem)} · ${PERIODO_DAS_NOTAS}`}</Texto>
          <ListaDeNotas notas={paraVer} hoje={hoje} abrindo={abrindo} aoAbrir={(n) => void abrir(n)} />
        </View>
      </Folha>
      <FolhaTreinoConcluido alunoId={aberto?.alunoId ?? ''} sessao={aberto?.sessao ?? null}
        aoFechar={() => {
          setAberto(null);
          aoAtualizar();
        }} />
    </View>
  );
}

function ListaDeNotas({ notas, hoje, abrindo, aoAbrir }: {
  notas: readonly AvisoDeNotaNoTreino[];
  hoje: string;
  abrindo: string | null;
  aoAbrir: (nota: AvisoDeNotaNoTreino) => void;
}) {
  const { cores } = useTema();
  return (
    <View role="list">
      {notas.map((n, i) => {
        const l = linhaDaNota(n, hoje);
        const carregando = abrindo === n.id;
        return (
          <View key={l.chave} role="listitem" style={i ? [estilos.divisoria, { borderColor: cores.divisor }] : null}>
            {/* Botão, não link: abre o treino numa folha, sem trocar de tela. */}
            <Pressable accessibilityRole="button" accessibilityLabel={l.falado} accessibilityHint="Abre o treino com a nota"
              accessibilityState={{ busy: carregando }} onPress={() => aoAbrir(n)}
              style={(e) => [estilos.linha, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <IniciaisDePerfil nome={l.alunoNome} tamanho={36} />
              <View style={estilos.textos}>
                <View style={estilos.topo}>
                  <Texto variante="bloco" numberOfLines={1} style={estilos.nome}>{l.alunoNome}</Texto>
                  <Texto variante="pequeno" numerico>{l.quando}</Texto>
                </View>
                <Texto variante="suave" numberOfLines={1}>{l.exercicio}</Texto>
                {l.trecho ? <Texto numberOfLines={2}>{`“${l.trecho}”`}</Texto> : null}
              </View>
              {carregando
                ? <ActivityIndicator size="small" color={cores.textoSuave} accessibilityLabel="Abrindo o treino" />
                : <ChevronRight size={16} color={cores.textoSuave} aria-hidden />}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  divisoria: { borderTopWidth: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  topo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  nome: { flex: 1, minWidth: 0 },
  // O texto do botão fantasma (recuo de 16) alinhado às iniciais (recuo de 4 da linha), como o "Ver todos" dos Aniversários.
  verTodas: { alignSelf: 'flex-start', marginLeft: espaco(0.5) - espaco(2) },
});
