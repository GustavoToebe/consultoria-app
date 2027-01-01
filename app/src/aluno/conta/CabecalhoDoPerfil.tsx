import { Camera, CloudOff, Eye, ImagePlus, Trash2 } from 'lucide-react-native';
import { Children, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { doMesmoDono } from '../../api/dono';
import { baixarFotoDePerfil, removerFotoDePerfil, trocarFotoDePerfil } from '../../api/rotas';
import { seloDoPlano } from '../../dominio/contaDoAluno';
import { LIMITES_FOTO_PERFIL } from '../../dominio/fotoDePerfil';
import { useTema } from '../../tema/TemaProvider';
import { CAMADA_DA_FOTO, espaco } from '../../tema/tokens';
import { FolhaDeAcoes } from '../../treinador/FolhaDeAcoes';
import { ICONE_DO_SELO } from '../../treinador/iconesDosSelos';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { textoDoErro } from '../../ui/erros';
import { FotoDePerfil } from '../../ui/FotoDePerfil';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { apagarTemporaria } from '../atualizacao/fotos/fotosLocais';
import { anexarFoto } from '../atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';
import { avisarQueAFotoMudou, useVersaoDaFotoDePerfil } from '../versaoDaFotoDePerfil';
import { useRecuoDaConta } from './SecaoDaConta';

const FOTO = 72;
/** Selo da câmera no canto da foto: só indica que ela é tocável (o alvo é o círculo inteiro). */
const SELO_DA_CAMERA = 24;
const SEM_CONEXAO = 'Sem conexão. A foto precisa de internet.';
const ENVIANDO = 'Enviando a foto';

/**
 * Cartão do Perfil, no topo da Conta (23/11; cartão único em 28/11; 04/12 sem o botão "Trocar foto"): a foto, que é o botão
 * "Trocar foto" (selo da câmera sempre visível no canto, porque no toque não há hover), o nome como os colegas veem, o e-mail
 * de acesso e o selo da situação do plano ("Ativo"; o nome do plano fica no "Meu plano"; sem plano, nada). Embaixo do fio, as
 * linhas que a tela passa em `children` ("Meus dados", "Perfil na comunidade"), rentes às bordas como as dos outros cartões e
 * separadas pelo mesmo fio. A foto abre a folha "Foto de perfil" (galeria; câmera só no celular; remover com confirmação),
 * como na ficha do treinador. A foto é reduzida a 512 px e sem EXIF no aparelho, o servidor confere de novo e nada fica
 * guardado: sem internet a foto fica desabilitada e o motivo aparece embaixo do e-mail.
 */
export function CabecalhoDoPerfil({ nome, email, plano, online, children }: {
  nome: string;
  email: string | null | undefined;
  plano: Parameters<typeof seloDoPlano>[0];
  online: boolean;
  children?: ReactNode;
}) {
  const { cores, bordas } = useTema();
  const recuo = useRecuoDaConta();
  const { avisar } = useAviso();
  const versao = useVersaoDaFotoDePerfil();
  const [temFoto, setTemFoto] = useState(false);
  const [folha, setFolha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const selo = seloDoPlano(plano);

  const trocar = async (origem: OrigemDaFoto) => {
    let uri: string | null = null;
    const meu = doMesmoDono();
    setEnviando(true);
    try {
      const pronta = await escolherFoto(origem, LIMITES_FOTO_PERFIL);
      if (!pronta) return;
      uri = pronta.uri;
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      await meu(() => trocarFotoDePerfil(dados));
      avisarQueAFotoMudou();
      avisar('Foto de perfil salva.', 'sucesso');
    } catch (erro) {
      avisar(erro instanceof FotoRecusada ? erro.message : textoDoErro(erro), 'perigo');
    } finally {
      if (uri && Platform.OS !== 'web') await apagarTemporaria(uri);
      setEnviando(false);
    }
  };

  const remover = () => {
    setRemovendo(true);
    removerFotoDePerfil().then(
      () => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        avisarQueAFotoMudou();
        avisar('Foto de perfil removida.', 'sucesso');
      },
      (erro: unknown) => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        avisar(textoDoErro(erro), 'perigo');
      },
    );
  };

  // No celular o seletor da galeria e a câmera não abrem enquanto o Modal da folha ainda está saindo (iOS).
  const depoisDaFolha = (agir: () => void) => (Platform.OS === 'web' ? agir() : setTimeout(agir, 350));

  const desabilitada = !online || enviando;
  return (
    <Cartao style={estilos.cartao}>
      <View style={[estilos.linha, { padding: recuo }]} testID="cabecalho-do-perfil">
        <Pressable accessibilityRole="button" accessibilityLabel="Trocar foto" accessibilityHint={!online ? SEM_CONEXAO : enviando ? ENVIANDO : undefined}
          accessibilityState={{ disabled: desabilitada, busy: enviando }} disabled={desabilitada} onPress={() => setFolha(true)}
          style={estilos.circulo}>
          <FotoDePerfil chave={`perfil:${versao}`} carregar={baixarFotoDePerfil} nome={nome} tamanho={FOTO} aoSaber={setTemFoto} />
          {enviando ? (
            <View style={[StyleSheet.absoluteFill, estilos.circulo, estilos.camada, { backgroundColor: CAMADA_DA_FOTO.fundo }]}>
              <ActivityIndicator color={CAMADA_DA_FOTO.icone} accessibilityLabel={ENVIANDO} />
            </View>
          ) : (
            <View accessible={false} testID="selo-da-camera" style={[estilos.selo, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]}>
              <Camera size={13} strokeWidth={2.25} color={cores.texto} aria-hidden />
            </View>
          )}
        </Pressable>
        <View style={estilos.textos}>
          <Texto variante="subtitulo" numberOfLines={2} accessibilityLabel={`Nome para os colegas: ${nome}`}>{nome}</Texto>
          {email ? <Texto variante="suave" numberOfLines={1}>{email}</Texto> : null}
          {selo ? <Selo texto={selo.texto} tipo={selo.tom} Icone={ICONE_DO_SELO[selo.tom]} /> : null}
          {online ? null : <Texto variante="pequeno">{SEM_CONEXAO}</Texto>}
        </View>
      </View>
      {Children.toArray(children).map((filho, i) => (
        <View key={i} style={{ borderTopWidth: bordas.item, borderTopColor: cores.divisor }}>{filho}</View>
      ))}
      {folha ? (
        <FolhaDeAcoes titulo="Foto de perfil" aoFechar={() => setFolha(false)} acoes={[
          { rotulo: 'Escolher da galeria', Icone: ImagePlus, aoTocar: () => depoisDaFolha(() => void trocar('galeria')) },
          Platform.OS === 'web' ? null : { rotulo: 'Tirar foto', Icone: Camera, aoTocar: () => depoisDaFolha(() => void trocar('camera')) },
          temFoto ? { rotulo: 'Remover foto', Icone: Trash2, perigo: true, aoTocar: () => setConfirmarRemocao(true) } : null,
        ]}>
          <ListaComIcones itens={[
            { icone: Eye, texto: 'Opcional: aparece no seu início e para a equipe do seu treinador.' },
            { icone: CloudOff, texto: 'A foto não fica salva no aparelho.' },
          ]} />
        </FolhaDeAcoes>
      ) : null}
      <PainelConfirmacao visivel={confirmarRemocao} titulo="Remover a foto de perfil?" mensagem="Você pode escolher outra quando quiser."
        rotuloConfirmar="Remover" perigo carregando={removendo} aoConfirmar={remover} aoCancelar={() => setConfirmarRemocao(false)} />
    </Cartao>
  );
}

// O selo fica no ponto de 45° da borda do círculo.
const PONTO_DO_SELO = (FOTO / 2) * (1 + Math.SQRT1_2) - SELO_DA_CAMERA / 2;

const estilos = StyleSheet.create({
  // Sem o recuo do `Cartao`: o topo leva o dele e as linhas de baixo vão rentes às bordas.
  cartao: { padding: 0, gap: 0, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  circulo: { width: FOTO, height: FOTO, borderRadius: FOTO / 2 },
  camada: { alignItems: 'center', justifyContent: 'center' },
  selo: {
    position: 'absolute', left: PONTO_DO_SELO, top: PONTO_DO_SELO, width: SELO_DA_CAMERA, height: SELO_DA_CAMERA,
    borderRadius: SELO_DA_CAMERA / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start' },
});
