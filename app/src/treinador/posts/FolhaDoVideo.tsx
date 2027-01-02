import { CircleCheck, Download, Film, Palette, Share2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { arquivoDoVideo, type ModeloDeLogo, type VideoDaMarca } from '../../api/posts';
import { dataParaTela } from '../../dominio/formatos';
import { acaoDoVideo, nomeDoArquivoDoVideo, situacaoDaVersao } from '../../dominio/videosDaMarca';
import { baixarComparacao } from '../../fotos/baixarComparacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { NOMES_DO_MODELO } from './FolhaDaLogo';
import { BotaoCopiarLegenda, CorpoDoMaterial } from './FolhaDoMaterial';

const WEB = Platform.OS === 'web';
const DO_VIDEO = [
  { icone: Palette, nome: 'Sai com a sua marca', texto: 'Nome e cor da consultoria. A logo e o @ entram quando cadastrados.' },
  { icone: Film, nome: 'Vem em MP4, sem som', texto: 'Em pé, para Reels e Stories.' },
];
const DO_PAPEL = [
  { icone: Palette, nome: 'Sai na sua cor', texto: 'Sem nome e sem logo.' },
  { icone: Film, nome: 'Vem em MP4, sem som', texto: 'O aparelho precisa aceitar vídeo como papel de parede.' },
];

/** Pede o vídeo no estilo escolhido (o papel animado não tem estilo), acompanha o preparo e baixa ou compartilha. Fechar não cancela nada. */
export function FolhaDoVideo({ video, noAr, estiloInicial, semContato, capa, pedir, recarregar, aoFechar }: {
  video: VideoDaMarca;
  /** Falso quando a equipe tirou o material: `video` é o último visto. */
  noAr: boolean;
  estiloInicial: ModeloDeLogo | null;
  semContato: boolean;
  capa: ReactNode;
  pedir: (id: string, modelo: ModeloDeLogo | null) => Promise<void>;
  recarregar: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [modelo, setModelo] = useState(estiloInicial);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const nome = video.tipo === 'VIDEO' ? 'vídeo' : 'papel de parede';
  const situacao = situacaoDaVersao(video, modelo);
  const acao = noAr && situacao ? acaoDoVideo(situacao, video.tipo) : null;

  const agir = async () => {
    setOcupado(true);
    setErro(null);
    try {
      if (acao?.faz === 'pedir') await pedir(video.id, modelo);
      else {
        await baixarComparacao(await arquivoDoVideo(video.id, modelo), nomeDoArquivoDoVideo(modelo));
        if (WEB) avisar('Download concluído.', 'sucesso');
      }
    } catch (e) {
      if (acao?.faz === 'baixar' && e instanceof ErroApi && e.status === 404) {
        // A marca mudou ou o prazo do arquivo passou: a lista nova traz o botão de preparar.
        setErro(`Este ${nome} não está mais pronto. Prepare de novo.`);
        recarregar();
      } else setErro(codigoApi(e) === 'LOGIN_LIMITADO' ? 'Você chegou ao limite de pedidos desta hora. Tente de novo mais tarde.' : textoDoErro(e));
    } finally {
      setOcupado(false);
    }
  };

  const alerta = !noAr ? `Este ${nome} saiu do ar. Feche e escolha outro.` : erro ?? (situacao === 'FALHOU' ? acao?.aviso : null);
  const baixa = acao?.faz === 'baixar';

  return (
    <Folha visivel titulo={video.titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar}
      statusDoRodape={alerta ? <Alerta tom="perigo" texto={alerta} /> : (
        <View accessibilityLiveRegion="polite">
          {situacao === 'PREPARANDO' ? (
            <Andamento>{semContato ? 'Sem contato agora. O preparo continua, e a tela tenta de novo sozinha.' : `${acao?.aviso}. Você pode sair e voltar depois.`}</Andamento>
          ) : baixa ? <Andamento pronto>{`O seu ${nome} está pronto.`}</Andamento>
            : <Texto variante="suave">Leva alguns minutos. Não gasta créditos.</Texto>}
        </View>
      )}
      rodape={video.legenda || acao?.faz ? (
        <>
          {video.legenda ? <BotaoCopiarLegenda legenda={video.legenda} /> : null}
          {acao?.botao ? (
            <Botao rotulo={baixa ? `${WEB ? 'Baixar' : 'Compartilhar'} ${nome}` : acao.botao} Icone={baixa ? (WEB ? Download : Share2) : undefined}
              carregando={ocupado} aoTocar={() => void agir()} />
          ) : null}
        </>
      ) : undefined}>
      <CorpoDoMaterial capa={capa} legenda={video.legenda}>
        {video.tipo === 'VIDEO' ? (
          <Escolha<ModeloDeLogo | null> chips rotulo="Estilo" valor={modelo} aoMudar={(m) => { setModelo(m); setErro(null); }}
            opcoes={video.versoes.flatMap((v) => (v.modelo ? [{ valor: v.modelo, rotulo: NOMES_DO_MODELO[v.modelo], desabilitada: ocupado }] : []))} />
        ) : <Texto variante="bloco">Papel de parede animado</Texto>}
        {video.ate ? <Texto variante="suave">{`Disponível até ${dataParaTela(video.ate)}.`}</Texto> : null}
        <View style={estilos.sobre}><ListaComIcones itens={video.tipo === 'VIDEO' ? DO_VIDEO : DO_PAPEL} /></View>
      </CorpoDoMaterial>
    </Folha>
  );
}

function Andamento({ pronto = false, children }: { pronto?: boolean; children: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.andamento}>
      {pronto ? <CircleCheck size={20} color={cores.sucesso} aria-hidden /> : <ActivityIndicator size="small" color={cores.textoSuave} aria-hidden />}
      <Texto style={estilos.texto}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  sobre: { paddingTop: espaco(1) },
  andamento: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flexShrink: 1 },
});
