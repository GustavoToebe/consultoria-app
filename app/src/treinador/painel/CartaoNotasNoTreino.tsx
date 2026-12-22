import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import { sessoesConcluidasDoAlunoParaTreinador } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import {
  contagemDasNotas, gruposParaVer, limiteDeNotasNoBloco, NOTAS_NAO_CARREGARAM, sessaoDaNota, temMaisNotas, textoDaContagem,
  TITULO_DAS_NOTAS, TREINO_NAO_ENCONTRADO, VAZIO_DAS_NOTAS,
} from '../../dominio/avisosDeNota';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import type { Fonte } from '../../dominio/painelDoInicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { Texto } from '../../ui/Texto';
import { FolhaTreinoConcluido } from '../treinoConcluido/FolhaTreinoConcluido';
import { GrupoDaNota } from './GrupoDaNota';
import { ListaDasNotas } from './ListaDasNotas';
import { useVistoDasNotas } from './useVistoDasNotas';

/**
 * Corpo do bloco "Notas para ver" do Início (D7 e D15, regra `NOTA_NO_TREINO`; o título, os 14 dias e o Todos/Meus ficam na
 * faixa do `BlocoDoPainel`): as notas que a equipe ainda não viu, o aluno e o dia agrupados num cartão compacto (`GrupoDaNota`),
 * em grade (1 coluna no celular, 2 em telas médias, 3 nas largas), com as que falam de dor na frente. Pequeno mostra 3, Médio 5
 * e Grande 10; "Ver todas (N)" abre a lista inteira (até as 50 da API) numa `Folha` (`ListaDasNotas`: o trecho e "Ver nota inteira", os grupos
 * "Precisa de atenção" e "Outras notas", os filtros e o "Marcar todas como vistas"). "Marcar como vista" vale para a equipe toda
 * (`useVistoDasNotas`). Tocar numa nota busca o treino concluído daquele dia (`GET /alunos/{id}/sessoes-concluidas`) e abre o
 * "Ver treino" (`FolhaTreinoConcluido`), que marca o "Visto"; ao fechar, o bloco recarrega e a nota sai. Treino ainda não
 * salvo: aviso na tela, a nota fica. A resposta de um toque antigo é descartada.
 */
export function CartaoNotasNoTreino({ fonte, tamanho, hoje, aoAtualizar }: {
  fonte: Fonte<AvisosDeNotaNoTreino>;
  tamanho: TamanhoDoBloco;
  /** Dia de Brasília (`hojeEmBrasilia`). */
  hoje: string;
  /** Recarrega os avisos (depois do "Ver treino", do "visto" e no "Tentar de novo"). */
  aoAtualizar: () => void;
}) {
  const { avisar } = useAviso();
  const podeMarcar = useSessao().pode('REGISTRO_REAGIR');
  const [listaAberta, setListaAberta] = useState(false);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [aberto, setAberto] = useState<{ alunoId: string; sessao: SessaoConcluidaDoServidor } | null>(null);
  const { ocultas, marcar, marcarTodas } = useVistoDasNotas(aoAtualizar);
  // Só o último toque vale: a resposta que chega depois de outro toque é descartada.
  const ultimoToque = useRef(0);

  const recebidos = fonte.situacao === 'pronta' && Array.isArray(fonte.dados?.avisos) ? fonte.dados.avisos : null;
  // Vista agora (por quem toca ou por colega): sai da lista sem esperar o recarregamento.
  const avisos = useMemo(
    () => recebidos?.map((a) => (ocultas.has(a.id) && !a.vistoEm ? { ...a, vistoEm: new Date().toISOString() } : a)) ?? null,
    [recebidos, ocultas],
  );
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
  const abrirPorChave = (chave: string) => {
    const nota = avisos.find((a) => a.id === chave);
    if (nota) void abrir(nota);
  };

  const grupos = gruposParaVer(avisos, hoje);
  const limite = limiteDeNotasNoBloco(tamanho);
  const contagem = contagemDasNotas(avisos);
  return (
    <View style={estilos.corpo}>
      {grupos.length ? (
        // Cartões compactos lado a lado, cada um com a própria altura: sem área vazia dentro deles nem vão entre nome e data.
        <View role="list">
          <Grade gap={espaco(1)} alinhar="inicio">
            {grupos.slice(0, limite).map((g) => (
              <GrupoDaNota key={g.chave} grupo={g} modo="cartao" abrindo={abrindo} aoAbrir={abrirPorChave} aoMarcar={(ids) => void marcar(ids)} podeMarcar={podeMarcar} />
            ))}
          </Grade>
        </View>
      ) : <Texto variante="suave">{VAZIO_DAS_NOTAS}</Texto>}
      {temMaisNotas(grupos.length, limite, contagem) ? (
        <Botao tipo="fantasma" rotulo={`Ver todas (${contagem})`} rotuloAcessivel={`Ver todas as ${textoDaContagem(contagem)}`}
          aoTocar={() => setListaAberta(true)} style={estilos.verTodas} />
      ) : null}
      <Folha visivel={listaAberta} titulo={TITULO_DAS_NOTAS} aoFechar={() => setListaAberta(false)}>
        <ListaDasNotas avisos={avisos} hoje={hoje} contagem={contagem} abrindo={abrindo} aoAbrir={abrirPorChave}
          aoMarcar={(ids) => void marcar(ids)} aoMarcarTodas={(ids) => void marcarTodas(ids)} podeMarcar={podeMarcar} />
      </Folha>
      <FolhaTreinoConcluido alunoId={aberto?.alunoId ?? ''} sessao={aberto?.sessao ?? null}
        aoFechar={() => {
          setAberto(null);
          aoAtualizar();
        }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  // O texto do botão fantasma (recuo de 16) alinhado ao cartão (recuo de 0): como o "Ver todos" dos Aniversários.
  verTodas: { alignSelf: 'flex-start', marginLeft: -espaco(2) + espaco(0.5) },
});
