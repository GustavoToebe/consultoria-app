import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableStateCallbackType } from 'react-native';

import { ErroApi } from '../api/cliente';
import { baixarFotoDePerfilDoAluno, removerFotoDePerfilDoAluno, trocarFotoDePerfilDoAluno } from '../api/rotas';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, type FotoPronta, type OrigemDaFoto } from '../aluno/atualizacao/fotos/prepararFoto';
import { avisarQueAFotoMudou, useVersaoDaFotoDePerfil } from '../aluno/versaoDaFotoDePerfil';
import type { Enquadramento, Tamanho } from '../dominio/enquadramento';
import { fotoNaFicha, LIMITES_FOTO_PERFIL } from '../dominio/fotoDePerfil';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, CAMADA_DA_FOTO } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { textoDoErro } from '../ui/erros';
import { FotoDePerfil } from '../ui/FotoDePerfil';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { FolhaAjustarFotoDePerfil } from './FolhaAjustarFotoDePerfil';
import { ModalFotoDePerfil } from './ModalFotoDePerfil';
import { recortarFotoDePerfil } from './recortarFotoDePerfil';

const MOTIVO_ENVIANDO = 'Enviando a foto';
/** Desenho da câmera no canto do círculo: só indica que o círculo é tocável (o alvo é o círculo). */
const SELO_DA_CAMERA = 20;

/** Mouse em cima ou foco (web): o `Pressable` do react-native-web passa os dois no estado. */
const realcado = (estado: PressableStateCallbackType) => {
  const e = estado as PressableStateCallbackType & { hovered?: boolean; focused?: boolean };
  return !!e.hovered || !!e.focused;
};

/** A foto escolhida, já reduzida e sem EXIF, esperando o "Usar foto" do ajuste. */
interface EmAjuste {
  chave: string;
  uri: string;
  pronta: FotoPronta;
}

interface Props {
  alunoId: string;
  alunoNome: string;
  anonimizado: boolean;
  /** A API disse que o aluno foi anonimizado (409): a ficha busca de novo e a edição some. */
  aoAnonimizado: () => void;
  /** O modal "Foto de perfil" é da ficha: o círculo e o "Trocar foto" do ⋯ abrem o mesmo. */
  folhaAberta: boolean;
  aoMudarFolha: (aberta: boolean) => void;
}

/**
 * Foto de perfil ao lado do nome, no cabeçalho da ficha (18/11). O círculo é o botão "Ver foto de perfil" (pedido de
 * 11/12): abre o modal com a foto grande e, para quem pode editar (`fotoNaFicha`), as ações de sempre (trocar e remover,
 * com a confirmação de antes). O selo da câmera continua como dica de quem edita, com o mouse em cima ou o foco. A foto
 * nova abre no ajuste no formato do avatar (zoom, posição, girar) e é recortada no aparelho, reduzida a 512 px e sem EXIF;
 * o servidor confere e limpa de novo. Enviando, o indicador fica por cima do círculo e da foto do modal. Depois do sucesso
 * a versão da foto muda e os dois baixam de novo. A foto não fica guardada no aparelho.
 */
export function FotoDePerfilEditavel({ alunoId, alunoNome, anonimizado, aoAnonimizado, folhaAberta, aoMudarFolha }: Props) {
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const versaoDaFoto = useVersaoDaFotoDePerfil();
  const [temFoto, setTemFoto] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [emAjuste, setEmAjuste] = useState<EmAjuste | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const { tamanho, edicao, lixeira, abre } = fotoNaFicha({ podeAlterar: pode('ALUNO_ALTERAR'), anonimizado, temFoto });
  const carregar = () => baixarFotoDePerfilDoAluno(alunoId);

  const avisarErro = (erro: unknown) => {
    avisar(erro instanceof FotoRecusada ? erro.message : textoDoErro(erro), 'perigo');
    if (erro instanceof ErroApi && erro.codigo === 'ALUNO_ANONIMIZADO') aoAnonimizado();
  };
  // A foto fica só na memória (web) ou num temporário apagado logo depois (celular).
  const apagar = (uri: string | undefined) => (uri && Platform.OS !== 'web' ? apagarTemporaria(uri) : Promise.resolve());

  const escolher = async (origem: OrigemDaFoto) => {
    setEnviando(true);
    try {
      const pronta = await escolherFoto(origem, LIMITES_FOTO_PERFIL);
      if (pronta) setEmAjuste({ chave: `${Date.now()}`, uri: pronta.uri, pronta });
    } catch (erro) {
      avisarErro(erro);
    } finally {
      setEnviando(false);
    }
  };

  /** "Usar foto": recorta no formato do avatar e envia (a mesma chamada de antes). Sem tamanho (a prévia não leu), vai como está. */
  const usar = async (tamanhoDaFoto: Tamanho | null, ajuste: Enquadramento) => {
    const atual = emAjuste;
    if (!atual) return;
    setEmAjuste(null);
    setEnviando(true);
    let recortada: FotoPronta | null = null;
    try {
      recortada = tamanhoDaFoto ? await recortarFotoDePerfil(atual.uri, tamanhoDaFoto, ajuste) : null;
      const dados = new FormData();
      await anexarFoto(dados, recortada ?? atual.pronta);
      await trocarFotoDePerfilDoAluno(alunoId, dados);
      avisarQueAFotoMudou();
      avisar('Foto de perfil salva.', 'sucesso');
    } catch (erro) {
      avisarErro(erro);
    } finally {
      await apagar(atual.uri);
      await apagar(recortada?.uri);
      setEnviando(false);
    }
  };

  const fecharAjuste = () => {
    void apagar(emAjuste?.uri);
    setEmAjuste(null);
  };

  const remover = () => {
    setRemovendo(true);
    removerFotoDePerfilDoAluno(alunoId).then(
      () => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        avisarQueAFotoMudou();
        avisar('Foto de perfil removida.', 'sucesso');
      },
      (erro: unknown) => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        avisarErro(erro);
      },
    );
  };

  // No celular o seletor da galeria e a câmera não abrem com um Modal na tela (iOS): o modal fecha antes e o indicador
  // fica no círculo. Na web o modal continua aberto e mostra o envio na própria foto.
  const aoEscolher = (origem: OrigemDaFoto) => {
    if (Platform.OS === 'web') return void escolher(origem);
    aoMudarFolha(false);
    setTimeout(() => void escolher(origem), 350);
  };

  const circulo = { width: tamanho, height: tamanho, borderRadius: tamanho / 2 };
  // O selo da câmera é decorativo e fica no ponto de 45° da borda: o alvo é o círculo inteiro (nunca menor que 44 px).
  const pontoDoSelo = (tamanho / 2) * (1 + Math.SQRT1_2) - SELO_DA_CAMERA / 2;
  const foto = (
    <FotoDePerfil chave={`perfil:${alunoId}:${versaoDaFoto}`} carregar={carregar} nome={alunoNome} tamanho={tamanho} aoSaber={setTemFoto} />
  );
  const camadaDeEnvio = enviando ? (
    <View style={[StyleSheet.absoluteFill, circulo, estilos.camada, { backgroundColor: CAMADA_DA_FOTO.fundo }]}>
      <ActivityIndicator color={CAMADA_DA_FOTO.icone} accessibilityLabel={MOTIVO_ENVIANDO} />
    </View>
  ) : null;

  return (
    <View>
      {/* A foto fica sempre no mesmo lugar; o botão é uma camada por cima (como na `FotoDoColega`). Na web o papel de botão
          troca o elemento (`div` → `button`): com a foto dentro, ela seria montada e baixada de novo quando o botão aparece
          (quem só vê, depois de saber que há foto). */}
      <View style={[circulo, estilos.alvo]}>
        {foto}
        {camadaDeEnvio}
        {abre ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Ver foto de perfil"
            accessibilityHint={enviando ? MOTIVO_ENVIANDO : undefined} accessibilityState={{ busy: enviando }}
            onPress={() => aoMudarFolha(true)} style={estilos.botao}>
            {(estado) => (!enviando && edicao === 'canto' && realcado(estado) ? (
              <View accessible={false} testID="selo-da-camera" style={[estilos.selo, { left: pontoDoSelo, top: pontoDoSelo, borderColor: cores.bordaCampo,
                backgroundColor: cores.superficie }]}>
                <Camera size={12} strokeWidth={2.25} color={cores.texto} aria-hidden />
              </View>
            ) : null)}
          </Pressable>
        ) : null}
      </View>
      {folhaAberta && abre ? (
        <ModalFotoDePerfil chave={`perfil-grande:${alunoId}:${versaoDaFoto}`} carregar={carregar} nome={alunoNome} aoFechar={() => aoMudarFolha(false)}
          acoes={edicao === 'canto' ? { temFoto: lixeira, enviando, aoEscolher, aoRemover: () => setConfirmarRemocao(true) } : null}>
          <PainelConfirmacao visivel={confirmarRemocao} titulo="Remover a foto de perfil?"
            mensagem={`A foto sai da ficha e do app de ${alunoNome}. Dá para escolher outra depois.`}
            rotuloConfirmar="Remover" perigo carregando={removendo} aoConfirmar={remover} aoCancelar={() => setConfirmarRemocao(false)} />
        </ModalFotoDePerfil>
      ) : null}
      <FolhaAjustarFotoDePerfil emAjuste={emAjuste} aoUsar={(t, a) => void usar(t, a)} aoFechar={fecharAjuste} />
    </View>
  );
}

const estilos = StyleSheet.create({
  alvo: { minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE },
  // Do tamanho do círculo: o anel de foco segue a forma da foto.
  botao: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 999 },
  camada: { alignItems: 'center', justifyContent: 'center' },
  selo: {
    position: 'absolute', width: SELO_DA_CAMERA, height: SELO_DA_CAMERA, borderRadius: SELO_DA_CAMERA / 2, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
});
