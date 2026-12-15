import { ErroApi, somenteDigitos } from '@plataforma/web';
import { useEffect, useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { BackHandler, Linking, Platform, StyleSheet, View, type TextInput } from 'react-native';

import { buscarCepDoCadastro, cadastrarTreinador } from '../api/rotas';
import {
  avisoDoCep, CADASTRO_VAZIO, cadastroComCep, CAMPOS_DO_CADASTRO, CONTATOS_DO_CADASTRO, corpoDoPedido, errosDoPasso, errosDoPedido, LINK_TESTE_JA_USADO,
  LIMITES_DO_CADASTRO, mascaraDoDocumentoDoTipo, passoComErro, rotuloDoDocumento, rotuloDoNomeCobranca, TEXTO_CADASTRO_AOS_POUCOS, TEXTO_JA_USOU_O_TESTE,
  TEXTO_NAO_CHEGOU, TEXTO_REENVIADO, textoDoEnvio, textoFixoDoPedido, TITULO_CADASTRO_AOS_POUCOS, type CampoDoCadastro, type PassoDoCadastro,
  type PedidoDeCadastro, type TipoPessoa,
} from '../dominio/cadastroDeTreinador';
import { mascaraCep } from '../dominio/cadastroDoAluno';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../dominio/verificacaoHumana';
import { CabecalhoDoPasso, CamposDoPasso, EnderecoDoCadastro, QuemRecebeNoCadastro } from '../publico/cadastro/PartesDoCadastro';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { CampoDeTelefone } from '../ui/CampoDeTelefone';
import { Cartao } from '../ui/Cartao';
import { useAviso } from '../ui/Aviso';
import { Escolha } from '../ui/Escolha';
import { Alerta, Carregando, MensagemErro } from '../ui/Estados';
import { focarPrimeiroComErro, separarErros, textoDoErro } from '../ui/erros';
import { IconeWhatsApp } from '../ui/IconeWhatsApp';
import { LinkTexto } from '../ui/LinkTexto';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';
import { Texto } from '../ui/Texto';
import { useVerificacaoHumana } from '../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../ui/VerificacaoHumana';

const OPCOES_DO_TIPO: { valor: TipoPessoa; rotulo: string }[] = [
  { valor: 'PF', rotulo: 'Pessoa física' },
  { valor: 'PJ', rotulo: 'Pessoa jurídica' },
];

/**
 * Cadastro de treinador em 3 passos (`docs/planos/cadastro-em-teste.md`, A2): Conta (consultoria, seu nome, e-mail), Dados
 * (tipo, CPF ou CNPJ, nome ou razão social da cobrança, WhatsApp) e Endereço (CEP com busca, rua, número, complemento, bairro,
 * cidade, UF), sem senha. "Continuar" confere só o passo atual; "Voltar" (e o voltar do navegador ou do aparelho) não perde
 * nada: o que foi digitado mora só no estado desta tela, nunca no aparelho. Os termos e a verificação humana ficam no último
 * passo, com o "Criar conta". A API responde igual exista o e-mail ou não e manda o link `/cadastro-confirmar#codigo=...`;
 * a conta nasce só na confirmação. Depois do envio, "Confira seu e-mail" com reenviar, corrigir e a linha fixa para quem já
 * usou o teste. Com o cadastro fechado (ou a configuração que não chegou), um convite pelo WhatsApp no lugar do formulário.
 */
export default function Cadastro() {
  const sessao = useSessao();
  const verificacao = useVerificacaoHumana();
  const { avisar } = useAviso();
  const [dados, setDados] = useState<PedidoDeCadastro>(CADASTRO_VAZIO);
  const [passo, setPasso] = useState<PassoDoCadastro>(1);
  // Conta as trocas de passo feitas pela pessoa: o topo do passo rola e recebe o foco a cada uma.
  const [trocas, setTrocas] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Partial<Record<CampoDoCadastro, string>>>({});
  // Erros a focar depois de o passo deles aparecer (o campo de outro passo não está montado na hora do erro).
  const [paraFocar, setParaFocar] = useState<Partial<Record<CampoDoCadastro, string>> | null>(null);
  const [enviando, setEnviando] = useState(false);
  // E-mail para o qual o último pedido foi aceito: com ele a tela passa ao estado "Confira seu e-mail".
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [reenviado, setReenviado] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  // CEP (só dígitos) já buscado: apagar um dígito e digitar o mesmo não busca de novo; `buscaDoCep` descarta resposta velha.
  const cepTratado = useRef('');
  const buscaDoCep = useRef(0);
  // Decisão 5: em PF, "Nome completo" nasce preenchido com "Seu nome" (editável); enquanto a pessoa não alterou, acompanha "Seu nome" e limpa ao trocar para PJ.
  const nomeCobrancaAuto = useRef(false);
  // Um ref por campo que recebe foco (a UF é uma folha de escolha, sem foco por ref).
  const refConsultoria = useRef<TextInput>(null);
  const refNome = useRef<TextInput>(null);
  const refEmail = useRef<TextInput>(null);
  const refTipo = useRef<{ focus: () => void } | null>(null);
  const refDocumento = useRef<TextInput>(null);
  const refNomeCobranca = useRef<TextInput>(null);
  const refWhatsapp = useRef<TextInput>(null);
  const refCep = useRef<TextInput>(null);
  const refLogradouro = useRef<TextInput>(null);
  const refNumero = useRef<TextInput>(null);
  const refComplemento = useRef<TextInput>(null);
  const refBairro = useRef<TextInput>(null);
  const refCidade = useRef<TextInput>(null);

  useEffect(() => {
    if (!paraFocar) return;
    focarPrimeiroComErro(paraFocar, [
      ['nomeConsultoria', refConsultoria], ['nome', refNome], ['email', refEmail], ['tipoPessoa', refTipo], ['documento', refDocumento],
      ['nomeCobranca', refNomeCobranca], ['whatsapp', refWhatsapp], ['cep', refCep], ['logradouro', refLogradouro], ['numero', refNumero],
      ['complemento', refComplemento], ['bairro', refBairro], ['cidade', refCidade],
    ]);
  }, [paraFocar]);
  useEffect(() => () => { buscaDoCep.current += 1; }, []);
  // Voltar do aparelho (Android) e do navegador num passo depois do primeiro: volta um passo, sem sair da tela nem perder nada.
  useEffect(() => {
    if (Platform.OS !== 'android' || passo === 1 || enviadoPara !== null) return;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      setPasso((p) => (p > 1 ? ((p - 1) as PassoDoCadastro) : p));
      setTrocas((t) => t + 1);
      return true;
    });
    return () => assinatura.remove();
  }, [passo, enviadoPara]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const aoVoltar = (e: PopStateEvent) => {
      const anterior = (e.state as { passoDoCadastro?: number } | null)?.passoDoCadastro;
      setPasso(anterior === 2 || anterior === 3 ? anterior : 1);
      setTrocas((t) => t + 1);
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);
  // Fechar ou recarregar a aba com algo digitado (e antes do envio) pergunta antes: o digitado não fica guardado em lugar nenhum.
  const temAlgo = CAMPOS_DO_CADASTRO.some((c) => dados[c].trim() !== '');
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !temAlgo || enviadoPara !== null) return;
    const perguntar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', perguntar);
    return () => window.removeEventListener('beforeunload', perguntar);
  }, [temAlgo, enviadoPara]);

  if (sessao.situacao === 'autenticado') {
    return <Redirect href="/" />;
  }
  if (verificacao.carregando) {
    return <TelaPublica titulo={TITULO_CADASTRO_AOS_POUCOS}><Carregando /></TelaPublica>;
  }
  if (!verificacao.cadastroAberto) {
    return <ConviteDoCadastro />;
  }

  const limparErro = (...lista: CampoDoCadastro[]) => setCampos((c) => {
    if (!lista.some((campo) => campo in c)) return c;
    const resto = { ...c };
    for (const campo of lista) delete resto[campo];
    return resto;
  });
  const mudar = (campo: CampoDoCadastro) => (valor: string) => {
    if (campo === 'nomeCobranca') nomeCobrancaAuto.current = false;
    setDados((d) => {
      const proximo = { ...d, [campo]: valor };
      if (campo === 'nome' && d.tipoPessoa === 'PF' && nomeCobrancaAuto.current) {
        proximo.nomeCobranca = valor.trim();
      }
      return proximo;
    });
    limparErro(campo);
  };
  const mudarTipo = (tipo: TipoPessoa | '') => {
    setDados((d) => {
      let nomeCobranca = d.nomeCobranca;
      if (tipo === 'PF' && !d.nomeCobranca.trim() && d.nome.trim()) {
        nomeCobranca = d.nome.trim();
        nomeCobrancaAuto.current = true;
      } else if (tipo === 'PJ' && nomeCobrancaAuto.current) {
        nomeCobranca = '';
        nomeCobrancaAuto.current = false;
      }
      return { ...d, tipoPessoa: tipo, documento: mascaraDoDocumentoDoTipo(tipo, d.documento), nomeCobranca };
    });
    limparErro('tipoPessoa', 'documento', 'nomeCobranca');
  };
  const mudarCep = (texto: string) => {
    const cep = mascaraCep(texto);
    setDados((d) => ({ ...d, cep }));
    limparErro('cep');
    const digitos = somenteDigitos(cep);
    const id = ++buscaDoCep.current;
    setAvisoCep(null);
    if (digitos.length !== 8 || digitos === cepTratado.current) {
      setBuscandoCep(false);
      return;
    }
    cepTratado.current = digitos;
    setBuscandoCep(true);
    buscarCepDoCadastro(digitos)
      .then((achado) => {
        if (buscaDoCep.current !== id) return;
        setDados((d) => cadastroComCep(d, achado));
        limparErro('logradouro', 'bairro', 'cidade', 'uf');
      })
      .catch((e: unknown) => {
        if (buscaDoCep.current !== id) return;
        cepTratado.current = '';
        setAvisoCep(avisoDoCep(e instanceof ErroApi ? e.status : 0));
      })
      .finally(() => { if (buscaDoCep.current === id) setBuscandoCep(false); });
  };

  const irPara = (p: PassoDoCadastro) => {
    setPasso(p);
    setTrocas((t) => t + 1);
    setErro(null);
    // Na web cada avanço entra no histórico: o voltar do navegador volta um passo em vez de sair da tela.
    if (Platform.OS === 'web' && typeof window !== 'undefined' && p > passo) window.history.pushState({ passoDoCadastro: p }, '');
  };
  const voltar = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && (window.history.state as { passoDoCadastro?: number } | null)?.passoDoCadastro === passo) {
      window.history.back(); // o `popstate` acima volta o passo
      return;
    }
    irPara((passo - 1) as PassoDoCadastro);
  };
  /** Mostra os erros no passo do primeiro deles e foca o campo depois de ele aparecer. */
  const mostrarErros = (locais: Partial<Record<CampoDoCadastro, string>>, geral: string | null) => {
    setCampos(locais);
    setErro(geral);
    const destino = passoComErro(locais);
    if (destino && destino !== passo) {
      setPasso(destino);
      setTrocas((t) => t + 1);
    }
    setParaFocar({ ...locais });
  };

  const continuar = () => {
    const locais = errosDoPasso(passo, dados);
    if (Object.keys(locais).length) {
      mostrarErros(locais, null);
      return;
    }
    setCampos({});
    irPara((passo + 1) as PassoDoCadastro);
  };

  // `tokenQueChegou`: o envio esperou o token (toque antes de ele chegar) e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    const reenvio = enviadoPara !== null;
    const locais = errosDoPedido(dados);
    if (Object.keys(locais).length) {
      mostrarErros(locais, null);
      return;
    }
    if (enviando) return;
    const token = tokenQueChegou ?? verificacao.token;
    // Sem o token ainda (o quadro quase nunca aparece): o botão carrega e o envio sai quando ele chegar.
    if (verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    setCampos({});
    setEnviando(true);
    setErro(null);
    setReenviado(false);
    let falha: unknown;
    try {
      await cadastrarTreinador(corpoDoPedido(dados, token));
      setEnviadoPara(dados.email.trim());
      setReenviado(reenvio);
    } catch (e) {
      falha = e;
      // Os campos dos três passos: o erro de um campo de outro passo leva a ele (nunca vai para o alerta genérico).
      const separados = separarErros(e, CAMPOS_DO_CADASTRO, textoFixoDoPedido(e) ?? mensagemDaVerificacao(e) ?? textoDoErro(e));
      // No reenvio os campos não estão na tela: tudo vai ao alerta.
      if (reenvio) setErro([...Object.values(separados.campos), separados.geral].filter(Boolean).join(' '));
      else mostrarErros(separados.campos, separados.geral);
    } finally {
      setEnviando(false);
      // Token de uso único: gasto com a tentativa (sucesso ou erro).
      verificacao.depoisDoEnvio(falha);
    }
  };

  const corrigirEmail = () => {
    setEnviadoPara(null);
    setReenviado(false);
    setErro(null);
    setPasso(1);
    setParaFocar({ email: ' ' });
  };

  const widget = verificacao.exigida ? (
    <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave} aoReconferir={verificacao.reconferir}
      aoFalhar={verificacao.aoFalhar} />
  ) : null;

  if (enviadoPara !== null) {
    return (
      // O pedido é "enviado" para qualquer e-mail: a tela nunca diz se ele já tem conta nem se já usou o teste.
      <TelaPublica titulo="Confira seu e-mail">
        <Cartao>
          <View accessibilityLiveRegion="polite" style={estilos.textos}>
            <Texto>{textoDoEnvio(enviadoPara)}</Texto>
            <Texto variante="suave">{TEXTO_NAO_CHEGOU}</Texto>
          </View>
          {reenviado ? <Alerta tom="sucesso" texto={TEXTO_REENVIADO} /> : null}
          {erro ? <MensagemErro texto={erro} /> : null}
          {widget}
          <Botao rotulo="Reenviar o link" tipo="secundario" aoTocar={() => void enviar()} cheio
            carregando={enviando || verificacao.esperandoToken} desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
          <Botao rotulo="Corrigir o e-mail" tipo="fantasma" aoTocar={corrigirEmail} cheio />
          <JaUsouOTeste aoFalhar={() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')} />
        </Cartao>
        <View style={estilos.links}>
          <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
        </View>
      </TelaPublica>
    );
  }

  return (
    <TelaPublica titulo="Criar conta de treinador" subtitulo="Sua consultoria nasce com receitas de séries, semanas de treino e dieta prontas para editar.">
      <Cartao>
        <CabecalhoDoPasso passo={passo} aviso={trocas} aoVoltar={voltar} />
        <CamposDoPasso>
          {passo === 1 ? (
            <>
              <Campo ref={refConsultoria} rotulo="Nome da consultoria" valor={dados.nomeConsultoria} aoMudar={mudar('nomeConsultoria')}
                erro={campos.nomeConsultoria} maxLength={LIMITES_DO_CADASTRO.nomeConsultoria} autoComplete="organization" />
              <Campo ref={refNome} rotulo="Seu nome" valor={dados.nome} aoMudar={mudar('nome')} erro={campos.nome} maxLength={LIMITES_DO_CADASTRO.nome}
                autoComplete="name" ajuda="Você será o contato principal da consultoria." />
              <Campo ref={refEmail} rotulo="E-mail" valor={dados.email} aoMudar={mudar('email')} erro={campos.email} autoCapitalize="none" autoCorrect={false}
                keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="emailAddress" maxLength={LIMITES_DO_CADASTRO.email}
                ajuda="Enviaremos um link para você criar a senha." onSubmitEditing={continuar} returnKeyType="next" />
            </>
          ) : null}
          {passo === 2 ? (
            <>
              <Escolha<TipoPessoa | ''> ref={refTipo} rotulo="Tipo" valor={dados.tipoPessoa} aoMudar={mudarTipo} opcoes={OPCOES_DO_TIPO} erro={campos.tipoPessoa}
                segmentosIguais />
              <Campo ref={refDocumento} rotulo={rotuloDoDocumento(dados.tipoPessoa)} valor={dados.documento}
                aoMudar={(t) => mudar('documento')(mascaraDoDocumentoDoTipo(dados.tipoPessoa, t))} erro={campos.documento}
                keyboardType={dados.tipoPessoa === 'PF' ? 'number-pad' : 'default'} inputMode={dados.tipoPessoa === 'PF' ? 'numeric' : 'text'}
                autoCapitalize="characters" autoCorrect={false} autoComplete="off" maxLength={LIMITES_DO_CADASTRO.documento} numerico />
              <Campo ref={refNomeCobranca} rotulo={rotuloDoNomeCobranca(dados.tipoPessoa)} valor={dados.nomeCobranca} aoMudar={mudar('nomeCobranca')}
                erro={campos.nomeCobranca} maxLength={LIMITES_DO_CADASTRO.nomeCobranca} autoComplete={dados.tipoPessoa === 'PJ' ? 'organization' : 'name'}
                ajuda="Aparece na cobrança quando você assinar." />
              <CampoDeTelefone ref={refWhatsapp} rotulo="WhatsApp" rotuloDoPais="País do WhatsApp" valor={dados.whatsapp} aoMudar={mudar('whatsapp')}
                erro={campos.whatsapp} autoComplete="tel-national" textContentType="telephoneNumber" onSubmitEditing={continuar} returnKeyType="next" />
            </>
          ) : null}
          {passo === 3 ? (
            <EnderecoDoCadastro dados={dados} mudar={mudar} mudarCep={mudarCep} erros={campos} refs={{ cep: refCep, logradouro: refLogradouro, numero: refNumero, complemento: refComplemento, bairro: refBairro, cidade: refCidade }} buscando={buscandoCep} avisoDoCep={avisoCep} />
          ) : null}
        </CamposDoPasso>
        {erro ? <MensagemErro texto={erro} /> : null}
        {passo === 3 ? (
          <>
            <Texto variante="pequeno">
              Ao criar a conta, você concorda com os <LinkDeLeitura caminho="/termos-de-uso" texto="Termos de uso" /> e a{' '}
              <LinkDeLeitura caminho="/privacidade" texto="Política de privacidade" />.
            </Texto>
            {widget}
            <BotaoPublico rotulo="Criar conta" aoTocar={() => void enviar()} carregando={enviando || verificacao.esperandoToken}
              desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
          </>
        ) : <BotaoPublico rotulo="Continuar" aoTocar={continuar} />}
      </Cartao>
      <QuemRecebeNoCadastro />
      <View style={estilos.links}>
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

/**
 * Link para os termos ou a privacidade no meio da frase. Na web abre noutra aba: o cadastro não sai da tela (o digitado mora só
 * nela e o voltar do navegador é o dos passos). No celular entra na pilha por cima, e voltar devolve o cadastro como estava.
 */
function LinkDeLeitura({ caminho, texto }: { caminho: '/termos-de-uso' | '/privacidade'; texto: string }) {
  const { cores } = useTema();
  const abrir = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(caminho, '_blank', 'noopener');
    else router.push(caminho);
  };
  return (
    <Texto variante="pequeno" accessibilityRole="link" onPress={abrir} style={[estilos.link, { color: cores.texto }]}>{texto}</Texto>
  );
}

/** Linha fixa do "Confira seu e-mail", igual para todos: quem já usou o teste fala com a equipe pelo WhatsApp (decisão 8). */
function JaUsouOTeste({ aoFalhar }: { aoFalhar: () => void }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.jaUsou, { borderTopColor: cores.divisor }]}>
      <Texto variante="suave">{TEXTO_JA_USOU_O_TESTE}</Texto>
      <Botao rotulo="Falar com a gente" rotuloAcessivel="Falar com a gente pelo WhatsApp" tipo="secundario" Icone={IconeWhatsApp} cheio
        aoTocar={() => void Linking.openURL(LINK_TESTE_JA_USADO).catch(aoFalhar)} />
    </View>
  );
}

/** Cadastro fechado: os WhatsApps dos cofundadores com a mensagem pronta, abertos fora do app, e o "Já tenho conta". */
function ConviteDoCadastro() {
  const { avisar } = useAviso();
  return (
    <TelaPublica titulo={TITULO_CADASTRO_AOS_POUCOS} subtitulo={TEXTO_CADASTRO_AOS_POUCOS}>
      <Cartao>
        {CONTATOS_DO_CADASTRO.map((c) => (
          <Botao key={c.rotulo} rotulo={c.rotulo} rotuloAcessivel={`${c.rotulo} pelo WhatsApp`} tipo="secundario" Icone={IconeWhatsApp} cheio
            aoTocar={() => void Linking.openURL(c.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />
        ))}
      </Cartao>
      <View style={estilos.links}>
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  textos: { gap: espaco(1) },
  links: { alignItems: 'center', marginTop: espaco(1) },
  link: { textDecorationLine: 'underline', fontFamily: fontes.semi },
  jaUsou: { gap: espaco(1), borderTopWidth: 1, paddingTop: espaco(2) },
});
