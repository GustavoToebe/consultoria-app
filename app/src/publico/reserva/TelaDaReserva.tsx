import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { confirmarReserva, paginaDaReserva, pedirReserva, type PaginaDaReserva } from '../../api/reserva';
import { codigoDaLoja } from '../../dominio/loja';
import { detalhesDoAtendimento, diaPorExtenso, errosDoPedido, horaNoFuso, type ContatoDigitado } from '../../dominio/reservaOnline';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../../dominio/verificacaoHumana';
import { Campo } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, separarErros, textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, LARGURA_PUBLICA, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useVerificacaoHumana } from '../../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../../ui/VerificacaoHumana';
import { EscolhaDoHorario, FalhaDaReserva } from './PartesDaReserva';
import { ReservaDoVisitante } from './TelaDaMinhaReserva';

/** Coluna das páginas de reserva: os chips de horário precisam de um pouco mais que um formulário. */
export const LARGURA_DA_RESERVA = 560;

/**
 * Página pública de um tipo de atendimento (`/reservar/<codigo>`), sem conta: escolher o horário livre, deixar o contato,
 * confirmar pelo código do e-mail. Confirmada, a mesma tela mostra a reserva com remarcar e cancelar.
 */
export default function TelaDaReserva() {
  const { codigo: bruto } = useLocalSearchParams<{ codigo?: string }>();
  // O código tem o mesmo formato do da loja: malformado não chama a API.
  const codigo = codigoDaLoja(bruto);
  const pagina = useCarregar(codigo ? `reserva:${codigo}` : null, () => paginaDaReserva(codigo ?? ''));
  const [credencial, setCredencial] = useState<string | null>(null);

  if (credencial) return <ReservaDoVisitante credencial={credencial} recemConfirmada />;
  if (!codigo || pagina.erro) return <FalhaDaReserva erro={pagina.erro} aoTentar={pagina.recarregar} />;
  const dados = pagina.dadosDeOutraChave ? undefined : pagina.dados;
  if (!dados) return <Tela largura={LARGURA_PUBLICA}><Carregando texto="Carregando os horários…" /></Tela>;
  return <Pedido key={codigo} codigo={codigo} pagina={dados} recarregar={pagina.recarregar} aoConfirmar={setCredencial} />;
}

function Pedido({ codigo, pagina, recarregar, aoConfirmar }: {
  codigo: string;
  pagina: PaginaDaReserva;
  recarregar: () => void;
  aoConfirmar: (credencial: string) => void;
}) {
  const verificacao = useVerificacaoHumana();
  const [inicio, setInicio] = useState('');
  const [contato, setContato] = useState<ContatoDigitado>({ nome: '', whatsapp: '', email: '' });
  const [erros, setErros] = useState<Partial<ContatoDigitado>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [retida, setRetida] = useState<string | null>(null);
  // A retenção já pedida por esta pessoa: o próximo pedido a substitui.
  const [anterior, setAnterior] = useState<string | undefined>(undefined);
  const [numero, setNumero] = useState('');

  const mudar = (campo: keyof ContatoDigitado) => (valor: string) => {
    setContato((c) => ({ ...c, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
  };

  /** O horário saiu enquanto a pessoa preenchia: volta à escolha com as opções novas. */
  const horarioSaiu = (e: unknown) => {
    if (codigoApi(e) !== 'HORARIO_INDISPONIVEL') return false;
    setInicio('');
    setRetida(null);
    setNumero('');
    recarregar();
    return true;
  };

  // `tokenQueChegou`: o envio esperou o token da verificação e roda de novo com ele.
  const pedir = async (tokenQueChegou?: string) => {
    if (enviando || !inicio) return;
    const locais = errosDoPedido(contato);
    setErros(locais);
    setErro(null);
    if (Object.keys(locais).length > 0) return;
    const token = tokenQueChegou ?? verificacao.token;
    if (verificacao.adiarSemToken(token, (t) => void pedir(t))) return;
    setEnviando(true);
    let falha: unknown;
    try {
      const resposta = await pedirReserva(codigo, {
        inicio, nome: contato.nome.trim(), whatsapp: contato.whatsapp, email: contato.email.trim(),
        turnstileToken: token ?? undefined, anterior,
      });
      setNumero('');
      setRetida(resposta.reserva);
      setAnterior(resposta.reserva);
    } catch (e) {
      falha = e;
      const separados = separarErros(e, ['nome', 'whatsapp', 'email'], mensagemDaVerificacao(e) ?? textoDoErro(e));
      setErros(separados.campos);
      setErro(separados.geral);
      horarioSaiu(e);
    } finally {
      setEnviando(false);
      verificacao.depoisDoEnvio(falha);
    }
  };

  const confirmar = async () => {
    if (enviando || !retida) return;
    if (!numero.trim()) {
      setErro('Informe o código que chegou no seu e-mail.');
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      aoConfirmar((await confirmarReserva(codigo, { reserva: retida, codigo: numero })).credencial);
    } catch (e) {
      setErro(textoDoErro(e));
      horarioSaiu(e);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TelaPublica titulo={`Agendar com ${pagina.profissional}`} marca={pagina.marca} largura={LARGURA_DA_RESERVA}
      subtitulo={`${pagina.tipo} · ${detalhesDoAtendimento(pagina.duracaoMinutos, pagina.local)}`}>
      {retida ? (
        <Cartao titulo="Confirme seu e-mail">
          <Texto>{`Mandamos um código para ${contato.email.trim()}. O horário de ${diaPorExtenso(inicio, pagina.fuso)}, às ${horaNoFuso(inicio, pagina.fuso)}, fica separado por 10 minutos.`}</Texto>
          <Campo rotulo="Código de 6 dígitos" valor={numero} aoMudar={setNumero} keyboardType="number-pad" inputMode="numeric"
            maxLength={7} autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={() => void confirmar()} />
          {erro ? <MensagemErro texto={erro} /> : null}
          <BotaoPublico rotulo="Confirmar reserva" aoTocar={() => void confirmar()} carregando={enviando} />
          <BotaoPublico rotulo="Voltar e pedir outro código" aoTocar={() => { setRetida(null); setErro(null); }} desabilitado={enviando} />
        </Cartao>
      ) : (
        <>
          <Cartao titulo="Escolha o horário">
            <EscolhaDoHorario horarios={pagina.horarios} fuso={pagina.fuso} escolhido={inicio}
              aoEscolher={(v) => { setInicio(v); setErro(null); }} />
          </Cartao>
          {/* O erro do horário que saiu aparece mesmo sem o formulário. */}
          {!inicio && erro ? <MensagemErro texto={erro} /> : null}
          {inicio ? (
            <Cartao titulo="Seus dados">
              <Campo rotulo="Seu nome" valor={contato.nome} aoMudar={mudar('nome')} erro={erros.nome ?? null} maxLength={120}
                autoComplete="name" textContentType="name" />
              <CampoDeTelefone rotulo="Seu WhatsApp" valor={contato.whatsapp} aoMudar={mudar('whatsapp')} erro={erros.whatsapp ?? null} />
              <Campo rotulo="Seu e-mail" valor={contato.email} aoMudar={mudar('email')} erro={erros.email ?? null} maxLength={254}
                keyboardType="email-address" inputMode="email" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
              <Texto variante="pequeno">{pagina.ciencia}</Texto>
              {erro ? <MensagemErro texto={erro} /> : null}
              {verificacao.exigida ? (
                <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave}
                  aoReconferir={verificacao.reconferir} aoFalhar={verificacao.aoFalhar} />
              ) : null}
              <BotaoPublico rotulo="Receber código por e-mail" aoTocar={() => void pedir()}
                carregando={enviando || verificacao.esperandoToken} desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
            </Cartao>
          ) : null}
        </>
      )}
      <LinkTexto href="/privacidade" texto="Como tratamos seus dados" />
      <LinksDosTermos />
    </TelaPublica>
  );
}
