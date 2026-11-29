import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { falhaDaConfirmacao, TEXTO_LINK_INVALIDO } from '../dominio/cadastroDeTreinador';
import { codigoDoFragmento } from '../dominio/linkDeConvite';
import { problemaDaNovaSenha } from '../dominio/redefinirSenha';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { CampoSenha } from '../ui/CampoSenha';
import { Cartao } from '../ui/Cartao';
import { MensagemErro } from '../ui/Estados';
import { erroDeSenhaNoCampo, focarPrimeiroComErro, separarErros, textoDoErro } from '../ui/erros';
import { LinkTexto } from '../ui/LinkTexto';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';
import { useSemFragmentoNoEndereco } from '../ui/useSemFragmentoNoEndereco';
import { Texto } from '../ui/Texto';

const WEB = Platform.OS === 'web' && typeof window !== 'undefined';

/** Para onde a tela vai: o formulário da senha ou um dos dois fins sem formulário (com o texto a mostrar). */
type Situacao = { tipo: 'formulario' } | { tipo: 'link-invalido'; texto: string } | { tipo: 'convite-da-contratacao'; texto: string };

/**
 * Destino do link do e-mail do cadastro de treinador (`/cadastro-confirmar#codigo=...`). O código está no fragmento, que não
 * vai ao servidor nem ao Referer, e sai do endereço logo após a leitura; vai à API só no corpo. A pessoa cria a senha e, no
 * sucesso, a conta nasce e a sessão abre, como o cadastro fazia antes da confirmação de e-mail.
 */
export default function CadastroConfirmar() {
  const sessao = useSessao();
  // Lido antes do `useSemFragmentoNoEndereco`, que limpa o endereço.
  const [codigo] = useState(() => (WEB ? codigoDoFragmento(window.location.hash) : ''));
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // Erro de cada campo (C6), pelos nomes da API (`senha`); a diferença entre as duas fica na confirmação.
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [situacao, setSituacao] = useState<Situacao>(() => (codigo ? { tipo: 'formulario' } : { tipo: 'link-invalido', texto: TEXTO_LINK_INVALIDO }));
  const [enviando, setEnviando] = useState(false);
  const refSenha = useRef<TextInput>(null);
  const refConfirmacao = useRef<TextInput>(null);

  useSemFragmentoNoEndereco();

  const refs = [['senha', refSenha], ['confirmacao', refConfirmacao]] as const;
  const mostrar = (locais: Record<string, string>, geral: string | null) => {
    setCampos(locais);
    setErro(geral);
    focarPrimeiroComErro(locais, refs);
  };

  const enviar = async () => {
    if (enviando) return;
    const daSenha = problemaDaNovaSenha(senha, senha);
    const daConfirmacao = daSenha ? null : problemaDaNovaSenha(senha, confirmacao);
    const locais: Record<string, string> = {};
    if (daSenha) locais.senha = daSenha;
    if (daConfirmacao) locais.confirmacao = daConfirmacao;
    if (Object.keys(locais).length) {
      mostrar(locais, null);
      return;
    }
    setEnviando(true);
    setErro(null);
    setCampos({});
    try {
      await sessao.confirmarCadastroTreinador(codigo, senha);
      router.replace('/');
    } catch (e) {
      const falha = falhaDaConfirmacao(e);
      if (falha === 'formulario') {
        const senhaRecusada = erroDeSenhaNoCampo(e);
        if (senhaRecusada) {
          mostrar({ senha: senhaRecusada }, null);
        } else {
          const separados = separarErros(e, refs.map(([c]) => c));
          mostrar(separados.campos, separados.geral);
        }
      } else {
        // O link inválido tem texto fixo (igual ao da API): um 404 sem código não vira "Não encontrado.".
        setSituacao({ tipo: falha, texto: falha === 'link-invalido' ? TEXTO_LINK_INVALIDO : textoDoErro(e) });
      }
    } finally {
      setEnviando(false);
    }
  };

  if (situacao.tipo === 'link-invalido') {
    return (
      <TelaPublica titulo="Link inválido ou vencido">
        <Cartao>
          <Texto>{situacao.texto}</Texto>
          <BotaoPublico rotulo="Fazer o cadastro de novo" aoTocar={() => router.replace('/cadastro')} />
        </Cartao>
        <View style={estilos.links}>
          <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
        </View>
      </TelaPublica>
    );
  }

  if (situacao.tipo === 'convite-da-contratacao') {
    return (
      <TelaPublica titulo="Use o convite da contratação">
        <Cartao>
          <Texto>{situacao.texto}</Texto>
        </Cartao>
        <View style={estilos.links}>
          <LinkTexto href="/treinador/entrar" texto="Voltar para entrar" />
        </View>
      </TelaPublica>
    );
  }

  return (
    <TelaPublica titulo="Criar sua senha" subtitulo="Último passo: com a senha, sua consultoria é criada e você já entra no painel.">
      <Cartao>
        <CampoSenha ref={refSenha} rotulo="Crie uma senha" valor={senha} aoMudar={setSenha} erro={campos.senha} autoComplete="new-password"
          textContentType="newPassword" ajuda="Mínimo de 8 caracteres." />
        <CampoSenha ref={refConfirmacao} rotulo="Confirmar senha" valor={confirmacao} aoMudar={setConfirmacao} erro={campos.confirmacao}
          autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void enviar()} returnKeyType="go" />
        {erro ? <MensagemErro texto={erro} /> : null}
        <BotaoPublico rotulo="Criar minha conta" aoTocar={() => void enviar()} carregando={enviando} />
      </Cartao>
      <View style={estilos.links}>
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  links: { alignItems: 'center', marginTop: espaco(1) },
});
