import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Settings } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { AlvoDosComentarios } from '../../api/comunidadeTipos';
import { FolhaComentarios } from '../../comunidade/FolhaComentarios';
import { type AlvoDosVotos, FolhaDosVotos } from '../../comunidade/FolhaDosVotos';
import { AbaDesafios } from '../../treinador/comunidade/AbaDesafios';
import { FolhasDoMural } from '../../treinador/comunidade/FolhasDoMural';
import { BarraDaSelecao, FolhasDosVideos, ListaDosVideos } from '../../treinador/comunidade/ListaDosVideos';
import { MuralDaEquipe } from '../../treinador/comunidade/MuralDaEquipe';
import { useMuralDaEquipe } from '../../treinador/comunidade/useMuralDaEquipe';
import { useVideosDaEquipe } from '../../treinador/comunidade/useVideosDaEquipe';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Tela } from '../../ui/Tela';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

type AbaComunidade = 'auloes' | 'mural' | 'desafios';

/** Respiro das laterais no PC (24 a 32 px, plano larguras-das-telas); o celular fica com os 16 da `Tela`. */
const FOLGA_NO_PC = espaco(3.5);

export default function ComunidadeTreinador() {
  const janela = useWindowDimensions();
  const largo = janela.width >= LARGURA_MENU_LATERAL;
  const { pode } = useSessao();
  const { avisar } = useAviso();
  // A tela abre com TREINO_LER; publicar, reagir e moderar (aulões, mural, apelidos) pedem COMUNIDADE_MODERAR; votar, só
  // TREINO_LER. A API confere de novo.
  const podePublicar = pode('COMUNIDADE_MODERAR');
  // A aba mora no endereço (`?aba=`). `setParams` e não `push`: o push remonta a tela e perderia a busca e os filtros.
  const { aba: abaPedida, validar } = useLocalSearchParams<{ aba?: string; validar?: string }>();
  const aba: AbaComunidade = abaPedida === 'mural' || abaPedida === 'desafios' ? abaPedida : 'auloes';
  const setAba = (valor: AbaComunidade) => { if (valor !== aba) router.setParams({ aba: valor }); };

  const videos = useVideosDaEquipe({ ativa: aba === 'auloes' });
  // Colunas dos vídeos (D2) pela área ao lado do menu, a mesma largura que a `Tela` mede para a faixa (não a janela).
  const areaDosVideos = useFaixaDeLargura();
  const mural = useMuralDaEquipe({ ativa: aba === 'mural', comGrupos: aba !== 'auloes', podePublicar, podeVotar: pode('TREINO_LER') });

  const [criandoDesafio, setCriandoDesafio] = useState(false);
  const [votosDe, setVotosDe] = useState<AlvoDosVotos>(null);
  // Post ou aula cujos comentários estão abertos (a equipe lê e, com COMUNIDADE_MODERAR, remove e responde nos posts).
  const [comentariosDe, setComentariosDe] = useState<AlvoDosComentarios | null>(null);

  const abrir = async (url: string | null | undefined) => {
    if (!(await abrirLinkExterno(url))) avisar('Não foi possível abrir o link.', 'perigo');
  };

  // Uma ação principal por vez, a da aba ativa, no cabeçalho (guia pág. 35); as configurações do mural ficam em segundo plano.
  // Nos campeonatos a principal é "Validar vídeos" (na aba, quando há fila): criar vai na cor de ação.
  // Nos vídeos o "Coleções" saiu (D3, 19/11): criar, renomear, ordenar e excluir coleção é na própria aba.
  const acoes = !podePublicar ? undefined : aba === 'auloes' ? (
    <Botao rotulo="Novo vídeo" tipo="primario" Icone={Plus} aoTocar={() => videos.abrirNovoVideo()} />
  ) : aba === 'desafios' ? (
    <Botao rotulo="Novo campeonato" tipo="acao" Icone={Plus} aoTocar={() => setCriandoDesafio(true)} />
  ) : (
    <>
      <Botao rotulo="Configurações do mural" tipo="secundario" Icone={Settings} aoTocar={() => mural.setConfigurando(true)} />
      <Botao rotulo="Nova publicação" tipo="primario" Icone={Plus} aoTocar={() => mural.compor('CONVERSA')} />
    </>
  );

  return (
    <View style={estilos.raiz} onLayout={areaDosVideos.aoMedir}>
    <Tela bordas={['top']} folga={largo ? FOLGA_NO_PC : undefined}>
      <Cabecalho titulo="Comunidade" descricao="Vídeos, mural e campeonatos do time." acoes={acoes} />

      <Abas<AbaComunidade>
        abas={[
          { valor: 'auloes', rotulo: 'Vídeos' },
          { valor: 'mural', rotulo: 'Mural' },
          { valor: 'desafios', rotulo: 'Campeonatos' },
        ]}
        ativa={aba}
        aoMudar={setAba}
      />

      {aba === 'auloes' ? (
        <ListaDosVideos v={videos} podePublicar={podePublicar} area={areaDosVideos.largura} aoAbrirFora={(url) => void abrir(url)}
          aoComentarios={(aula) => setComentariosDe({ tipo: 'aula', id: aula.id })} />
      ) : null}

      {aba === 'mural' ? (
        <MuralDaEquipe v={mural} podePublicar={podePublicar} aoAbrirFora={(url) => void abrir(url)}
          aoComentarios={(post) => setComentariosDe({ tipo: 'post', id: post.id })} aoVotos={(post) => setVotosDe({ postId: post.id })} />
      ) : null}

      {aba === 'desafios' ? (
        <AbaDesafios podeGerir={podePublicar} grupos={mural.grupos.dados ?? []} criando={criandoDesafio} validarAoAbrir={validar === '1'}
          aoFecharCriacao={() => setCriandoDesafio(false)} aoCriar={() => setCriandoDesafio(true)} />
      ) : null}

      <FolhasDoMural v={mural} podePublicar={podePublicar} />
      <FolhaComentarios alvo={comentariosDe} modo={{ tipo: 'equipe', podeModerar: podePublicar }}
        aoFechar={() => setComentariosDe(null)} aoAlterar={comentariosDe?.tipo === 'aula' ? videos.auloes.recarregar : mural.recarregar} />
      <FolhaDosVotos alvo={votosDe} papel="equipe" aoFechar={() => setVotosDe(null)} />

      <FolhasDosVideos v={videos} podePublicar={podePublicar} aoAbrirFora={(url) => void abrir(url)} />
    </Tela>
    {aba === 'auloes' && videos.selecionando ? <BarraDaSelecao v={videos} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
});
