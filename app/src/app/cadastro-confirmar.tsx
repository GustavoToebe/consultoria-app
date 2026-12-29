import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { consultarCadastroTreinador, termosPublicos } from '../api/rotas';
import {
  FALTA_O_ACEITE, falhaDaConfirmacao, saudacaoDoCadastro, TERMOS_NAO_CARREGADOS, TEXTO_DO_ACEITE, textoDoLinkInvalido,
} from '../dominio/cadastroDeTreinador';
import { codigoDoFragmento } from '../dominio/linkDeConvite';
import { problemaDaNovaSenha } from '../dominio/redefinirSenha';
import { LinkDeLeitura } from '../publico/cadastro/PartesDoCadastro';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { CampoSenha } from '../ui/CampoSenha';
import { Cartao } from '../ui/Cartao';
import { MensagemErro } from '../ui/Estados';
import { erroDeSenhaNoCampo, focarPrimeiroComErro, separarErros, textoDoErro } from '../ui/erros';
import { LinkTexto } from '../ui/LinkTexto';
import { OpcoesDoFormulario } from '../ui/OpcoesDoFormulario';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';
import { useSemFragmentoNoEndereco } from '../ui/useSemFragmentoNoEndereco';
import { useVerificacaoHumana } from '../ui/useVerificacaoHumana';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

const WEB = Platform.OS === 'web' && typeof window !== 'undefined';

/** Para onde a tela vai: o formulário da senha ou um dos dois fins sem formulário. */
type Situacao = { tipo: 'formulario' } | { tipo: 'link-invalido' } | { tipo: 'convite-da-contratacao'; texto: string };

/**
 * Destino do link do e-mail do cadastro de treinador (`/cadastro-confirmar#codigo=...`). O código está no fragmento, que não
 * vai ao servidor nem ao Referer, e sai do endereço logo após a leitura; vai à API só no corpo. A tela mostra o nome de quem fez
 * o pedido; a pessoa cria a senha, marca o aceite dos termos e da privacidade (nasce desmarcado; vai com a versão lida) e, no
 * sucesso, a conta nasce e a sessão abre, como o cadastro fazia antes da confirmação de e-mail.
 */
export default function CadastroConfirmar() {
  const sessao = useSessao();
  // Lido antes do `useSemFragmentoNoEndereco`, que limpa o endereço.
  const [codigo] = useState(() => (WEB ? codigoDoFragmento(window.location.hash) : ''));
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [aceito, setAceito] = useState(false);
  const [nome, setNome] = useState<string | null>(null);
  const { cadastroValidadeHoras } = useVerificacaoHumana();
  const [erro, setErro] = useState<string | null>(null);
  // Erro de cada campo (C6), pelos nomes da API (`senha`); a diferença entre as duas fica na confirmação.
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [situacao, setSituacao] = useState<Situacao>(() => ({ tipo: codigo ? 'formulario' : 'link-invalido' }));
  const [enviando, setEnviando] = useState(false);
  const refSenha = useRef<TextInput>(null);
  const refConfirmacao = useRef<TextInput>(null);
  const refAceite = useRef<{ focus: () => void }>(null);

  useSemFragmentoNoEndereco();

  const termos = useCarregar(codigo ? 'termos-publicos' : null, () => termosPublicos());
  // Durante a releitura a versão anterior não vale.
  const versaoTermos = termos.carregando ? undefined : termos.dados?.versao;

  useEffect(() => {
    if (!codigo) return;
    let vivo = true;
    consultarCadastroTreinador(codigo).then(
      (pedido) => { if (vivo) setNome(pedido.nome); },
      // Rede ou limite: sem o nome, a pessoa ainda cria a conta; o link que não vale mais já avisa aqui.
      (e: unknown) => { if (vivo && falhaDaConfirmacao(e) === 'link-invalido') setSituacao({ tipo: 'link-invalido' }); },
    );
    return () => { vivo = false; };
  }, [codigo]);

  const refs = [['senha', refSenha], ['confirmacao', refConfirmacao], ['aceitouTermos', refAceite]] as const;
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
    if (!aceito) locais.aceitouTermos = FALTA_O_ACEITE;
    if (Object.keys(locais).length) {
      mostrar(locais, null);
      return;
    }
    if (!versaoTermos) {
      if (!termos.carregando) termos.recarregar();
      mostrar({}, TERMOS_NAO_CARREGADOS);
      return;
    }
    setEnviando(true);
    setErro(null);
    setCampos({});
    try {
      await sessao.confirmarCadastroTreinador(codigo, senha, aceito, versaoTermos);
      router.replace('/');
    } catch (e) {
      const falha = falhaDaConfirmacao(e);
      if (falha === 'termos-desatualizados') {
        setAceito(false);
        termos.recarregar();
        mostrar({ aceitouTermos: textoDoErro(e) }, null);
      } else if (falha === 'formulario') {
        const senhaRecusada = erroDeSenhaNoCampo(e);
        if (senhaRecusada) {
          mostrar({ senha: senhaRecusada }, null);
        } else {
          const separados = separarErros(e, refs.map(([c]) => c));
          mostrar(separados.campos, separados.geral);
        }
      } else {
        // O link inválido tem texto próprio: um 404 sem código não vira "Não encontrado.".
        setSituacao(falha === 'link-invalido' ? { tipo: falha } : { tipo: falha, texto: textoDoErro(e) });
      }
    } finally {
      setEnviando(false);
    }
  };

  if (situacao.tipo === 'link-invalido') {
    return (
      <TelaPublica titulo="Link inválido ou vencido">
        <Cartao>
          <Texto>{textoDoLinkInvalido(cadastroValidadeHoras)}</Texto>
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
        {nome ? <Texto variante="subtitulo">{saudacaoDoCadastro(nome)}</Texto> : null}
        <CampoSenha ref={refSenha} rotulo="Crie uma senha" valor={senha} aoMudar={setSenha} erro={campos.senha} autoComplete="new-password"
          textContentType="newPassword" ajuda="Mínimo de 8 caracteres." />
        <CampoSenha ref={refConfirmacao} rotulo="Confirmar senha" valor={confirmacao} aoMudar={setConfirmacao} erro={campos.confirmacao}
          autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void enviar()} returnKeyType="go" />
        <Texto variante="pequeno">
          Antes de criar a conta, leia os <LinkDeLeitura caminho="/termos-de-uso" texto="Termos de uso" /> e a{' '}
          <LinkDeLeitura caminho="/privacidade" texto="Política de privacidade" />.
        </Texto>
        <OpcoesDoFormulario ref={refAceite} multipla descricao="Aceite dos termos e da privacidade" opcoes={[{ valor: 'aceito', rotulo: TEXTO_DO_ACEITE }]}
          marcadas={aceito ? ['aceito'] : []} erro={campos.aceitouTermos}
          aoTocar={() => { setAceito(!aceito); setCampos(({ aceitouTermos: _, ...resto }) => resto); }} />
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
