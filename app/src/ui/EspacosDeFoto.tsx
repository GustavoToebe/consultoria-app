import { Image } from 'expo-image';
import { Camera, ImagePlus, User, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { escolherFoto, FotoRecusada, type FotoPronta } from '../aluno/atualizacao/fotos/prepararFoto';
import type { FotoDeAvaliacao, VistaDaFoto } from '../api/avaliacaoFisicaTipos';
import { rotuloDaVista } from '../dominio/avaliacaoFisica';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Botao } from './Botao';
import { MensagemErro } from './Estados';
import { textoDoErro } from './erros';
import { IconeBotao } from './IconeBotao';
import { ImagemProtegida } from './ImagemProtegida';
import { PainelConfirmacao } from './PainelConfirmacao';
import { Texto } from './Texto';

const LARGURA = 140;
/** 3 por 4, a proporção da foto de corpo inteiro em pé. */
const ALTURA = 186;

interface Props {
  vistas: readonly VistaDaFoto[];
  /** As já gravadas no servidor. */
  fotos?: readonly FotoDeAvaliacao[];
  carregar?: (fotoId: string) => Promise<Blob>;
  /** Escolhidas neste formulário: a prévia sai do arquivo do aparelho. */
  locais?: Partial<Record<VistaDaFoto, FotoPronta>>;
  aoEscolher?: (vista: VistaDaFoto, foto: FotoPronta) => Promise<void> | void;
  /** `foto` nula = tirar a escolhida que ainda não subiu. Sem isto não há como tirar. */
  aoRemover?: (vista: VistaDaFoto, foto: FotoDeAvaliacao | null) => Promise<void> | void;
}

/**
 * Um espaço por vista pedida, com o nome, na ordem do catálogo. A foto nova substitui a da mesma vista. As do servidor só
 * existem atrás da API (`ImagemProtegida`); a cópia reduzida do aparelho é apagada quando a tela sai. Sem vistas, nada.
 */
export function EspacosDeFoto({ vistas, fotos = [], carregar, locais = {}, aoEscolher, aoRemover }: Props) {
  const { cores } = useTema();
  const [ocupada, setOcupada] = useState<VistaDaFoto | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [removendo, setRemovendo] = useState<{ vista: VistaDaFoto; foto: FotoDeAvaliacao } | null>(null);
  const temporarias = useRef<string[]>([]);
  useEffect(() => {
    const uris = temporarias.current;
    return () => uris.forEach((uri) => void apagarTemporaria(uri));
  }, []);

  if (!vistas.length) return null;

  const fazer = async (vista: VistaDaFoto, acao: () => Promise<void> | void) => {
    setOcupada(vista);
    setErro(null);
    try {
      await acao();
    } catch (e) {
      setErro(e);
    } finally {
      setOcupada(null);
    }
  };
  const escolher = (vista: VistaDaFoto, origem: 'galeria' | 'camera') =>
    void fazer(vista, async () => {
      const foto = await escolherFoto(origem);
      if (!foto) return;
      temporarias.current.push(foto.uri);
      await aoEscolher?.(vista, foto);
    });

  return (
    <View style={estilos.bloco}>
      <View style={estilos.grade}>
        {vistas.map((vista) => {
          const nome = rotuloDaVista(vista);
          const local = locais[vista];
          const gravada = fotos.find((f) => f.vista === vista);
          const tem = !!local || !!gravada;
          return (
            <View key={vista} style={estilos.espaco}>
              <View style={estilos.cabeca}>
                <Texto variante="rotulo" cor={cores.texto} style={estilos.nome}>{nome}</Texto>
                {tem && aoRemover ? (
                  <IconeBotao compacto Icone={X} rotulo={`Tirar a foto: ${nome}`}
                    aoTocar={() => (local ? void fazer(vista, () => aoRemover(vista, null)) : setRemovendo({ vista, foto: gravada! }))} />
                ) : null}
              </View>
              {local ? (
                <View style={[estilos.caixa, { borderColor: cores.divisor }]}>
                  <Image source={{ uri: local.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel={`Foto escolhida: ${nome}`} style={estilos.imagem} />
                </View>
              ) : gravada && carregar ? (
                <ImagemProtegida chave={gravada.id} carregar={() => carregar(gravada.id)} descricao={`Foto: ${nome}`} tamanho={LARGURA} altura={ALTURA} />
              ) : (
                <View style={[estilos.caixa, estilos.vazia, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
                  <User size={40} color={cores.textoSuave} strokeWidth={1.5} aria-hidden />
                  <Texto variante="pequeno">Sem foto</Texto>
                </View>
              )}
              {aoEscolher ? (
                <View style={estilos.acoes}>
                  <Botao rotulo={tem ? 'Trocar' : 'Adicionar'} rotuloAcessivel={`${tem ? 'Trocar' : 'Adicionar'} foto: ${nome}`} tipo="secundario"
                    tamanho="pequeno" Icone={ImagePlus} carregando={ocupada === vista} desabilitado={ocupada !== null} aoTocar={() => escolher(vista, 'galeria')} />
                  {Platform.OS !== 'web' ? (
                    <IconeBotao moldura Icone={Camera} rotulo={`Tirar foto agora: ${nome}`} aoTocar={() => escolher(vista, 'camera')} />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {erro ? <MensagemErro texto={erro instanceof FotoRecusada ? erro.message : textoDoErro(erro)} /> : null}
      <PainelConfirmacao
        visivel={removendo !== null}
        titulo="Tirar esta foto?"
        mensagem={removendo ? `A foto ${rotuloDaVista(removendo.vista).toLowerCase()} é apagada.` : undefined}
        rotuloConfirmar="Tirar"
        perigo
        aoCancelar={() => setRemovendo(null)}
        aoConfirmar={() => {
          const alvo = removendo!;
          setRemovendo(null);
          void fazer(alvo.vista, () => aoRemover?.(alvo.vista, alvo.foto));
        }}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  espaco: { width: LARGURA, gap: espaco(0.75) },
  cabeca: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  nome: { flex: 1, minWidth: 0 },
  caixa: { width: LARGURA, height: ALTURA, borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  vazia: { borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  imagem: { width: '100%', height: '100%' },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
