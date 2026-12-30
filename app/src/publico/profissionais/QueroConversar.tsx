import { useRef, useState } from 'react';
import { Platform, View, type TextInput } from 'react-native';

import { queroConversar, type PerfilPublico } from '../../api/profissionais';
import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { coresDaMarcaNaPagina } from '../../dominio/paginaDoProfissional';
import { errosDoContato } from '../../dominio/profissionais';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../../dominio/verificacaoHumana';
import { ehDesktop } from '../../plataforma/ambiente';
import { useTema } from '../../tema/TemaProvider';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { BotaoPublico } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useVerificacaoHumana } from '../../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../../ui/VerificacaoHumana';

/** O que a folha usa de quem recebe o contato. */
export type QuemRecebe = Pick<PerfilPublico, 'codigo' | 'nome' | 'marca' | 'textoConsentimento'>;
interface Recebido { mensagem: string; whatsapp: string | null }
const VAZIO = { nome: '', whatsapp: '', ciencia: false };

/**
 * "Quero conversar", numa folha: a pessoa autoriza o envio do nome e do WhatsApp à consultoria e só então recebe o número do
 * profissional. O WhatsApp abre por um toque dela (fora do app, sem credencial nenhuma); o app não envia mensagem. O que foi digitado e
 * a resposta ficam aqui: fechar e abrir a folha não perde nada.
 */
export function QueroConversar({ aberto, aoFechar, perfil, enviar = queroConversar }: {
  aberto: boolean;
  aoFechar: () => void;
  perfil: QuemRecebe;
  /** Para onde vai o contato: o profissional ou, na página dela, a consultoria. */
  enviar?: typeof queroConversar;
}) {
  const { cores } = useTema();
  const [dados, setDados] = useState(VAZIO);
  const [recebido, setRecebido] = useState<Recebido | null>(null);
  if (!aberto) return null;
  const cor = coresDaMarcaNaPagina(perfil.marca.corPrimaria, cores).botao.fundo;
  return recebido
    ? <Enviado recebido={recebido} nome={perfil.nome} cor={cor} aoFechar={aoFechar} />
    : <Formulario perfil={perfil} enviarContato={enviar} cor={cor} dados={dados} mudarDados={setDados} aoReceber={setRecebido} aoFechar={aoFechar} />;
}

function Enviado({ recebido, nome, cor, aoFechar }: { recebido: Recebido; nome: string; cor: string; aoFechar: () => void }) {
  const [naoAbriu, setNaoAbriu] = useState(false);
  const link = linkDoWhatsApp(recebido.whatsapp);
  const naWeb = Platform.OS === 'web' && !ehDesktop();
  return (
    <Folha visivel titulo="Contato enviado" aoFechar={aoFechar} rodape={link ? (
      <BotaoPublico rotulo="Abrir WhatsApp" cor={cor} href={naWeb ? link : undefined}
        aoTocar={naWeb ? undefined : () => void abrirLinkExterno(link).then((abriu) => setNaoAbriu(!abriu))} />
    ) : undefined}>
      <View accessibilityLiveRegion="polite">
        <Texto>{recebido.mensagem}</Texto>
      </View>
      {link ? <Texto variante="suave" selectable>{`Se preferir, chame ${nome} agora no WhatsApp: ${recebido.whatsapp}.`}</Texto> : null}
      {naoAbriu ? <MensagemErro texto={`Não foi possível abrir o WhatsApp. O número é ${recebido.whatsapp}.`} /> : null}
    </Folha>
  );
}

/** Montado só com a folha aberta: a verificação humana e a espera do token não sobram de uma abertura para a outra. */
function Formulario({ perfil, enviarContato, cor, dados, mudarDados, aoReceber, aoFechar }: {
  perfil: QuemRecebe; enviarContato: typeof queroConversar; cor: string; dados: typeof VAZIO; mudarDados: (d: typeof VAZIO) => void; aoReceber: (r: Recebido) => void; aoFechar: () => void;
}) {
  const verificacao = useVerificacaoHumana();
  const [erros, setErros] = useState<ReturnType<typeof errosDoContato>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campoNome = useRef<TextInput>(null);
  const campoWhatsapp = useRef<TextInput>(null);

  // Mexer no campo tira o aviso dele, como na anamnese pública.
  const mudar = <K extends keyof typeof VAZIO>(campo: K) => (valor: (typeof VAZIO)[K]) => {
    mudarDados({ ...dados, [campo]: valor });
    setErros((atuais) => ({ ...atuais, [campo]: undefined }));
  };
  const mostrarErros = (campos: typeof erros) => {
    setErros(campos);
    focarPrimeiroComErro(campos as Record<string, string>, [['nome', campoNome], ['whatsapp', campoWhatsapp]]);
  };

  // `tokenQueChegou`: o envio esperou o token da verificação e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    if (enviando) return;
    const locais = errosDoContato(dados.nome, dados.whatsapp, dados.ciencia);
    mostrarErros(locais);
    setErro(null);
    if (Object.keys(locais).length > 0) return;
    const token = tokenQueChegou ?? verificacao.token;
    if (verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    setEnviando(true);
    let falha: unknown;
    try {
      aoReceber(await enviarContato(perfil.codigo, {
        nome: dados.nome.trim(), whatsapp: dados.whatsapp, ciencia: dados.ciencia, textoConsentimento: perfil.textoConsentimento,
        turnstileToken: token ?? undefined,
      }));
    } catch (e) {
      falha = e;
      const separados = separarErros(e, ['nome', 'whatsapp'], mensagemDaVerificacao(e) ?? textoDoErro(e));
      mostrarErros(separados.campos);
      setErro(separados.geral);
    } finally {
      setEnviando(false);
      verificacao.depoisDoEnvio(falha);
    }
  };

  return (
    <Folha visivel titulo="Quero conversar" aoFechar={aoFechar} statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined} rodape={(
      <BotaoPublico rotulo="Enviar meu contato" cor={cor} aoTocar={() => void enviar()} carregando={enviando || verificacao.esperandoToken}
        desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
    )}>
      <Campo ref={campoNome} rotulo="Seu nome" valor={dados.nome} aoMudar={mudar('nome')} erro={erros.nome ?? null} maxLength={120} autoComplete="name" textContentType="name" />
      <CampoDeTelefone ref={campoWhatsapp} rotulo="Seu WhatsApp" valor={dados.whatsapp} aoMudar={mudar('whatsapp')} erro={erros.whatsapp ?? null} />
      <View>
        <CaixaSelecao rotulo={perfil.textoConsentimento} marcado={dados.ciencia} aoMudar={mudar('ciencia')} />
        {erros.ciencia ? <MensagemDeErro erro={erros.ciencia} /> : null}
      </View>
      {verificacao.exigida ? (
        <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave}
          aoReconferir={verificacao.reconferir} aoFalhar={verificacao.aoFalhar} />
      ) : null}
    </Folha>
  );
}
