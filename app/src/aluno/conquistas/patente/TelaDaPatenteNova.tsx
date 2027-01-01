import { useRef, useState, type Ref, type RefObject } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';

import type { EstiloDoElo, PatenteNova } from '../../../api/gamificacaoTipos';
import { dimensoesDoCartao } from '../../../dominio/cartaoDoTreino';
import { fracaoDaBarra, textosDaPatente, type FaceDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { nomeDaPatente, textoDoXp } from '../../../dominio/gamificacao';
import { primeiroNome } from '../../../dominio/inscricoes';
import { mostrarViaOvertraining } from '../../../dominio/viaOvertraining';
import { useAluno } from '../../../offline/AlunoProvider';
import { logoComoDataUri } from '../../../pdf/logo';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco } from '../../../tema/tokens';
import { arteDoElo } from '../../../ui/artesDoElo';
import { Botao } from '../../../ui/Botao';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { carregarArteDoElo } from '../../cartao/estilos/carregarEstilo';
import type { Imagem } from '../../cartao/estilos/artes';
import { textoDoErroDoCartao } from '../../cartao/erroDoCartao';
import { exportarCartao, modosDeSaida, SEM_PERMISSAO_DA_GALERIA } from '../../cartao/exportarCartao';
import { CartaoDaPatenteNova, ID_DO_CARTAO_DA_PATENTE } from './CartaoDaPatenteNova';
import { CenaDaPatente, TelaCheia } from './CenaDaPatente';

export interface Subida extends Pick<PatenteNova, 'para' | 'seguinte' | 'xp'> { de: FaceDaPatente & { nome: string }; estilo?: EstiloDoElo; xpDeHoje?: number }
interface Props { subida: Subida; aoMostrar?: () => void; aoFechar: () => void }

/** A comemoração da patente nova em tela cheia: a cena, a barra que recomeça, "Compartilhar" e "Continuar". */
export default function TelaDaPatenteNova({ subida, aoMostrar, aoFechar }: Props) {
  const { de, para, seguinte, xp, estilo, xpDeHoje } = subida;
  const textos = textosDaPatente(para, xp, seguinte);
  const svg = useRef<Svg>(null);
  const arte = arteDoElo(estilo, para);
  // Se a arte não abrir, a imagem sai no Lapidado, com o aviso: o botão nunca fica preso.
  const lida = useCarregar(arte?.nome ?? null, () => carregarArteDoElo(arte!));
  return (
    <TelaCheia testID="patente-nova" falado={textos.falado} aoFechar={aoFechar}>
      <CenaDaPatente de={de} para={para} estilo={estilo} textos={textos} fracao={fracaoDaBarra(xp, para)} ganho={xpDeHoje ? `+${textoDoXp(xpDeHoje)} no treino de hoje` : undefined}
        aoMostrar={aoMostrar} atras={<CartaoAtras ref={svg} subida={subida} imagem={lida.dados} />} acoes={<Acoes svg={svg} nome={nomeDaPatente(para)} preparando={lida.carregando} semArte={!!arte && !!lida.erro} aoFechar={aoFechar} />} />
    </TelaCheia>
  );
}

/** O cartão dos Stories, montado atrás do fundo: a imagem sai dele, e ninguém o vê aqui. */
function CartaoAtras({ subida: { para }, imagem, ref }: { subida: Subida; imagem?: Imagem; ref: Ref<Svg> }) {
  const { usuario } = useSessao();
  const { pacote } = useAluno();
  const marca = pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  return (
    <View style={estilos.atras}>
      <CartaoDaPatenteNova ref={ref} largura={90} dados={{
        patente: para, imagem, primeiroNome: primeiroNome(pacote?.pacote.aluno.nome ?? usuario?.nome), nomeDaConsultoria: marca?.nome ?? '',
        corPrimaria: marca?.corPrimaria ?? null, logo: logo.dados ?? null, via: mostrarViaOvertraining(marca),
      }} />
    </View>
  );
}

/** "Compartilhar" (ou "Baixar imagem", onde o navegador não compartilha arquivo) e "Continuar". */
function Acoes({ svg, nome, preparando, semArte, aoFechar }: { svg: RefObject<Svg | null>; nome: string; preparando: boolean; semArte: boolean; aoFechar: () => void }) {
  const [saindo, setSaindo] = useState(false);
  const [doEnvio, setAviso] = useState<string | null>(null);
  const aviso = doEnvio ?? (semArte ? 'O desenho do seu elo não abriu: a imagem sai no Lapidado.' : null);
  const compartilha = modosDeSaida().includes('stories');
  const sair = async () => {
    setSaindo(true);
    setAviso(null);
    try {
      setAviso(await exportarCartao(svg.current, 'elo-stories.png', compartilha ? 'stories' : 'baixar', dimensoesDoCartao('9:16'),
        { id: ID_DO_CARTAO_DA_PATENTE, titulo: `Elo ${nome}` }));
    } catch (erro) {
      setAviso(textoDoErroDoCartao(erro));
    } finally {
      setSaindo(false);
    }
  };
  return (
    <View style={estilos.botoes}>
      <Botao rotulo={compartilha ? 'Compartilhar' : 'Baixar imagem'} cheio carregando={saindo || preparando} aoTocar={() => void sair()} style={estilos.pilula} />
      <Botao rotulo="Continuar" tipo="fantasma" cheio aoTocar={aoFechar} style={estilos.pilula} />
      <View role="status" accessibilityLiveRegion="polite">{aviso ? <Texto variante="pequeno" style={estilos.aviso}>{aviso}</Texto> : null}</View>
      {aviso === SEM_PERMISSAO_DA_GALERIA ? <Botao rotulo="Abrir ajustes" tipo="fantasma" cheio aoTocar={() => void Linking.openSettings()} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  atras: { position: 'absolute', left: 0, top: 0 },
  botoes: { gap: espaco(1) },
  pilula: { borderRadius: 24, minHeight: 48 },
  aviso: { textAlign: 'center' },
});
