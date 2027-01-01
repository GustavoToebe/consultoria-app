import { router } from 'expo-router';
import { Lock, Pencil, UserX, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { obterPerfilDaComunidade } from '../api/comunidade';
import type { PerfilDaComunidade } from '../api/comunidadeTipos';
import { CHAVE_DO_MEU_PERFIL } from '../aluno/AvisoDoPerfil';
import { MapaDeTreinos } from '../aluno/MapaDeTreinos';
import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { nomeDaPatente } from '../dominio/gamificacao';
import { corDoPerfil, molduraDoPerfil } from '../dominio/perfilDaComunidade';
import { redesDoAluno } from '../dominio/redesSociais';
import { VisualizadorDeImagens } from '../fotos/VisualizadorDeImagens';
import {
  buscarFotoDoColega, erroDaLeitura, soONome, TEXTO_LIMITE_DE_LEITURA, TEXTO_PERFIL_NAO_ENCONTRADO, TEXTO_PERFIL_RESERVADO,
  TEXTO_PERFIL_SEM_CONEXAO, textoDaPosicao,
} from '../dominio/perfilDoColega';
import { useTema } from '../tema/TemaProvider';
import { corDoTomDoPerfil, espaco, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Esqueleto } from '../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { IniciaisDePerfil } from '../ui/FotoDePerfil';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { RedesSociais } from '../ui/RedesSociais';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { useCarregar } from '../ui/useCarregar';
import { EloComBrilho } from './EloComBrilho';
import { FotoDoColega, fotoDoColega } from './FotoDoColega';
import { AtividadeRecente, Destaques, Insignias, MaisFortes, Medalhas, NumerosDoPerfil, RanksDasTemporadas } from './SecoesDoPerfilDoColega';

const FOTO = 56;
const ELO = 144;

/**
 * Perfil de um colega na Comunidade (planos `perfil-estilo-steam` e `ranking-perfil-elos`): capa com a foto na moldura e na cor
 * que ele escolheu, nome (já montado pelo servidor pela escolha do colega), o elo grande com a posição e os três números;
 * depois os recordes mais fortes, os elos das temporadas, destaques, medalhas de campeonato, atividade dos últimos 30 dias e
 * insígnias. XP e posição só quando a API manda. Aberto pelo autor de um post ou comentário, pela lista de colegas e pelo ranking. Só com internet e nada fica no aparelho: sem
 * conexão a folha diz isso e não mostra o que tinha lido. Reservado e visto por outro aluno: só nome e iniciais. O
 * próprio aluno vê tudo e ganha o atalho "Editar meu perfil". Nunca peso corporal, medidas, dieta, saúde nem horário.
 * Tocar na foto (depois de carregada) abre o visualizador em tela cheia; Esc o fecha e a folha continua. As redes (V129) só
 * aparecem quando a API as manda (o colega ligou a opção em Meus dados e o perfil não está reservado), abrem fora do app
 * pelo `abrirLinkExterno`, sem token; no próprio perfil não aparecem (a API sempre manda as do dono, e a fileira diria que
 * os colegas as veem).
 */
export function FolhaPerfilDoColega({ autorId, online, aoFechar }: { autorId: string | null; online: boolean; aoFechar: () => void }) {
  // Cada abertura (e cada volta da internet) é uma leitura nova: o colega pode ter reservado o perfil ou saído no meio-tempo,
  // e a chave nova garante que o lido antes não aparece enquanto a resposta não chega.
  const [abertura, setAbertura] = useState({ autorId, online, n: 0 });
  if (abertura.autorId !== autorId || abertura.online !== online) setAbertura({ autorId, online, n: abertura.n + 1 });
  const chave = autorId && online ? `perfil-comunidade:${abertura.n}:${autorId}` : null;
  const perfil = useCarregar(chave, (k) => obterPerfilDaComunidade(k.split(':').slice(2).join(':')));
  const dados = perfil.dadosDeOutraChave || perfil.carregando ? undefined : perfil.dados;
  const erro = perfil.carregando ? undefined : perfil.erro;
  const tipoDoErro = erro ? erroDaLeitura(erro) : null;

  const editar = () => {
    aoFechar();
    router.push({ pathname: '/aluno/conta', params: { secao: CHAVE_DO_MEU_PERFIL } });
  };

  return (
    <Folha visivel={!!autorId} titulo="Perfil na Comunidade" aoFechar={aoFechar}>
      {!online ? (
        <Vazio Icone={WifiOff} texto={TEXTO_PERFIL_SEM_CONEXAO} />
      ) : tipoDoErro === 'nao-encontrado' ? (
        <Vazio Icone={UserX} texto={TEXTO_PERFIL_NAO_ENCONTRADO} />
      ) : tipoDoErro === 'limite' ? (
        <Alerta tom="atencao" texto={TEXTO_LIMITE_DE_LEITURA}>
          <LinhaDeAcoes><Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={perfil.recarregar} /></LinhaDeAcoes>
        </Alerta>
      ) : erro ? (
        <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={perfil.recarregar} />
      ) : !dados ? (
        <Esqueleto cartoes={2} texto="Carregando o perfil" />
      ) : (
        <PerfilAberto perfil={dados} aoEditar={editar} />
      )}
    </Folha>
  );
}

function PerfilAberto({ perfil, aoEditar }: { perfil: PerfilDaComunidade; aoEditar: () => void }) {
  const hojeDeAgora = useHojeEmBrasilia();
  const { cores, variante } = useTema();
  const reservadoParaMim = soONome(perfil);
  // Reservado para quem vê: nada da cor nem da moldura (a API nem manda); a faixa da capa fica neutra.
  const tom = reservadoParaMim ? cores.borda : corDoTomDoPerfil(corDoPerfil(perfil.cor).tom, variante);
  const atividade = perfil.atividade;
  const posicao = textoDaPosicao(perfil.ranking);
  const [fotoAberta, setFotoAberta] = useState(false);
  const redes = !reservadoParaMim && !perfil.ehVoce && perfil.redes ? redesDoAluno(perfil.redes).links : [];

  return (
    <View style={estilos.blocos}>
      <View style={[estilos.capa, { backgroundColor: cores.superficie2, borderColor: cores.borda, borderTopColor: tom }]}>
        <View style={estilos.pessoa}>
          {reservadoParaMim
            ? <IniciaisDePerfil nome={perfil.nome} tamanho={FOTO} />
            : <FotoDoColega autorId={perfil.autorId} nome={perfil.nome} temFoto={buscarFotoDoColega(perfil)} tamanho={FOTO}
                cor={tom} moldura={molduraDoPerfil(perfil.moldura).valor} rank={perfil.molduraDaTemporada?.rank} estiloDoElo={perfil.estiloDoElo} aoAbrir={() => setFotoAberta(true)} />}
          <View style={estilos.identidade}>
            <View style={estilos.linha}>
              <Texto variante="bloco" nivel={3} style={estilos.nome}>{perfil.nome}</Texto>
              {perfil.ehVoce ? <Selo texto="Você" tipo="neutro" /> : null}
            </View>
            {reservadoParaMim ? (
              <View style={[estilos.linha, estilos.reservado]}>
                <Lock size={16} color={cores.textoSuave} aria-hidden />
                <Texto variante="suave">{TEXTO_PERFIL_RESERVADO}</Texto>
              </View>
            ) : null}
            {perfil.molduraDaTemporada ? (
              <Texto variante="pequeno">{`Moldura de ${nomeDaPatente(perfil.molduraDaTemporada.rank)}, ${perfil.molduraDaTemporada.temporada}`}</Texto>
            ) : null}
            {redes.length ? <View style={estilos.redes}><RedesSociais modo="leitura" redes={redes} de={perfil.nome} /></View> : null}
          </View>
        </View>
        {perfil.patente ? (
          <View style={estilos.elo}>
            <EloComBrilho elo={perfil.patente} estilo={perfil.estiloDoElo} tamanho={ELO} />
            <View style={estilos.textosDoElo}>
              <Texto variante="titulo">{nomeDaPatente(perfil.patente)}</Texto>
              {posicao ? <Texto variante="bloco" numerico>{posicao}</Texto> : null}
            </View>
          </View>
        ) : null}
        <NumerosDoPerfil perfil={perfil} />
      </View>
      {fotoAberta ? (
        <VisualizadorDeImagens titulo={`Foto de ${perfil.nome}`} inicial={0} aoFechar={() => setFotoAberta(false)}
          imagens={[{ chave: `colega:${perfil.autorId}`, descricao: `Foto de perfil de ${perfil.nome}`, carregar: () => fotoDoColega(perfil.autorId) }]} />
      ) : null}

      {perfil.ehVoce ? (
        <View style={estilos.meu}>
          {perfil.reservado ? <Texto variante="suave">Seu perfil está reservado: os colegas veem só o seu nome.</Texto> : null}
          <LinhaDeAcoes><Botao rotulo="Editar meu perfil" tipo="secundario" Icone={Pencil} aoTocar={aoEditar} /></LinhaDeAcoes>
          {/* M1: só o próprio aluno vê o mapa dos treinos (some com o retorno desligado). */}
          <MapaDeTreinos />
        </View>
      ) : null}

      {reservadoParaMim ? null : (
        <>
          <MaisFortes maisFortes={perfil.maisFortes ?? []} recordes={perfil.recordes ?? []} />
          <RanksDasTemporadas temporadas={perfil.temporadas ?? []} estilo={perfil.estiloDoElo} />
          <Destaques destaques={perfil.destaques ?? []} tom={tom} />
          <Medalhas medalhas={perfil.medalhas ?? []} />
          {atividade ? (
            <AtividadeRecente dias={atividade.diasTreinadosUltimos30} conquistas={atividade.ultimasConquistas} hoje={hojeDeAgora} tom={tom} />
          ) : null}
          <Insignias conquistas={perfil.conquistas ?? []} />
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
  // A faixa de cima, na cor do colega, é o "fundo do perfil" do Steam em versão contida: identifica sem pintar texto.
  capa: { gap: espaco(2), borderWidth: 1, borderTopWidth: 6, borderRadius: RAIO, padding: espaco(2) },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  identidade: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  nome: { flexShrink: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap' },
  reservado: { marginTop: espaco(0.5), flexWrap: 'nowrap' },
  elo: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  textosDoElo: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  meu: { gap: espaco(2) },
  redes: { marginTop: espaco(0.5) },
});
