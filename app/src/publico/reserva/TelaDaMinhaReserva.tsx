import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { cancelarReserva, minhaReserva, remarcarReserva, type MinhaReserva } from '../../api/reserva';
import { credencialDoFragmento, diaPorExtenso, horaNoFuso, rotuloDoFuso } from '../../dominio/reservaOnline';
import { plural } from '../../dominio/formatos';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, LARGURA_PUBLICA, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useSemFragmentoNoEndereco } from '../../ui/useSemFragmentoNoEndereco';
import { EscolhaDoHorario, FalhaDaReserva } from './PartesDaReserva';

/**
 * Destino do link do e-mail (`/reservar/gerenciar#token=...`). A credencial está no fragmento, que não vai ao servidor nem
 * ao Referer, sai do endereço ao abrir e vive só na memória.
 */
export default function TelaDaMinhaReserva() {
  // Lida antes do `useSemFragmentoNoEndereco`, que limpa o endereço.
  const [credencial] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? credencialDoFragmento(window.location.hash) : null);
  useSemFragmentoNoEndereco();
  if (!credencial) {
    return (
      <TelaPublica titulo="Abra o link do e-mail" subtitulo="Para ver, remarcar ou cancelar a reserva, abra de novo o link que mandamos na confirmação.">
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  return <ReservaDoVisitante credencial={credencial} />;
}

export function ReservaDoVisitante({ credencial, recemConfirmada }: { credencial: string; recemConfirmada?: boolean }) {
  const dados = useCarregar(`minha-reserva:${credencial}`, () => minhaReserva(credencial));
  if (dados.erro) return <FalhaDaReserva erro={dados.erro} aoTentar={dados.recarregar} />;
  if (!dados.dados) return <Tela largura={LARGURA_PUBLICA}><Carregando texto="Carregando a reserva…" /></Tela>;
  return <Reserva credencial={credencial} reserva={dados.dados} aoMudar={dados.definir} recarregar={dados.recarregar}
    recemConfirmada={recemConfirmada} />;
}

function Reserva({ credencial, reserva, aoMudar, recarregar, recemConfirmada }: {
  credencial: string;
  reserva: MinhaReserva;
  aoMudar: (r: MinhaReserva) => void;
  recarregar: () => void;
  recemConfirmada?: boolean;
}) {
  const [remarcando, setRemarcando] = useState(false);
  const [novo, setNovo] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(recemConfirmada ? 'Reserva confirmada. Mandamos para o seu e-mail o link para remarcar ou cancelar.' : null);

  const gravar = async (acao: () => Promise<MinhaReserva>, sucesso: string) => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      aoMudar(await acao());
      setAviso(sucesso);
      setRemarcando(false);
      setNovo('');
    } catch (e) {
      setErro(textoDoErro(e));
      setAviso(null);
      // Horário tomado, limite ou cancelamento em outro lugar: o que está na tela mudou.
      if (codigoApi(e) === 'HORARIO_INDISPONIVEL') setNovo('');
      recarregar();
    } finally {
      setEnviando(false);
      setCancelando(false);
    }
  };

  const restantes = reserva.remarcacoesRestantes;
  return (
    <TelaPublica titulo="Sua reserva" subtitulo={`${reserva.tipo} com ${reserva.profissional}`} marca={reserva.marca} largura={560}>
      {aviso ? <View accessibilityLiveRegion="polite"><Texto>{aviso}</Texto></View> : null}
      <Cartao titulo={`${diaPorExtenso(reserva.inicio, reserva.fuso)}, às ${horaNoFuso(reserva.inicio, reserva.fuso)}`}
        acoes={<Selo texto={reserva.cancelada ? 'Cancelada' : 'Confirmada'} tipo={reserva.cancelada ? 'neutro' : 'sucesso'} />}>
        <Texto>{`Até ${horaNoFuso(reserva.fim, reserva.fuso)} (fuso de ${rotuloDoFuso(reserva.fuso)}).`}</Texto>
        {reserva.local ? <Texto>{`Local: ${reserva.local}`}</Texto> : null}
        {reserva.podeCancelar ? (
          <>
            {restantes > 0 ? (
              <>
                <Botao rotulo={remarcando ? 'Manter o horário atual' : 'Remarcar'} tipo="secundario" cheio
                  aoTocar={() => { setRemarcando(!remarcando); setNovo(''); setErro(null); }} />
                <Texto variante="pequeno">{`Você ainda pode remarcar ${plural(restantes, 'vez', 'vezes')}.`}</Texto>
              </>
            ) : null}
            <Botao rotulo="Cancelar reserva" tipo="perigoTexto" cheio aoTocar={() => setCancelando(true)} desabilitado={enviando} />
          </>
        ) : reserva.cancelada ? null : (
          <Texto variante="pequeno">Para mudar ou cancelar este horário, fale com o profissional.</Texto>
        )}
        {erro ? <MensagemErro texto={erro} /> : null}
      </Cartao>

      {remarcando && restantes > 0 ? (
        <Cartao titulo="Novo horário">
          <EscolhaDoHorario horarios={reserva.horarios} fuso={reserva.fuso} escolhido={novo} aoEscolher={setNovo} />
          <BotaoPublico rotulo="Confirmar novo horário" carregando={enviando} desabilitado={!novo} motivo="Escolha um horário."
            aoTocar={() => void gravar(() => remarcarReserva(credencial, novo), 'Reserva remarcada.')} />
        </Cartao>
      ) : null}

      {reserva.inscricao && !reserva.cancelada ? (
        <Cartao titulo="Próximo passo">
          <Texto>{`Quer começar o acompanhamento com ${reserva.marca.nome}? Preencha a inscrição.`}</Texto>
          <BotaoPublico rotulo="Fazer minha inscrição" aoTocar={() => router.push(`/inscricao/${reserva.inscricao}` as never)} />
        </Cartao>
      ) : null}

      <LinksDosTermos />
      <PainelConfirmacao visivel={cancelando} titulo="Cancelar a reserva?" mensagem="O horário volta a ficar livre para outra pessoa."
        rotuloConfirmar="Cancelar reserva" rotuloCancelar="Voltar" perigo carregando={enviando}
        aoConfirmar={() => void gravar(() => cancelarReserva(credencial), 'Reserva cancelada.')}
        aoCancelar={() => setCancelando(false)} />
    </TelaPublica>
  );
}
