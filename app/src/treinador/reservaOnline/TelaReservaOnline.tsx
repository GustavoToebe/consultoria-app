import { useState } from 'react';

import { configuracaoDaReserva, salvarDisponibilidade, type Disponibilidade } from '../../api/reserva';
import {
  DIAS_DA_SEMANA, excecaoDigitada, FUSOS_DO_BRASIL, janelasDosTextos, rotuloDoFuso, textoDaExcecao, textosDasJanelas,
} from '../../dominio/reservaOnline';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDosLinks } from './CartaoDosLinks';

/**
 * A reserva online do próprio membro (`/treinador/reserva-online`): em que horários atende e os links que divulga. Cada um
 * configura só a sua; sem `AGENDA_ALTERAR`, só leitura.
 */
export function TelaReservaOnline() {
  const { pode } = useSessao();
  const podeAlterar = pode('AGENDA_ALTERAR');
  const dados = useCarregar('reserva-online', configuracaoDaReserva);
  const config = dados.dados;
  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Reserva online" descricao="Links para a pessoa marcar um horário com você, sem precisar de conta." />
      {dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : null}
      {!config && !dados.erro ? <Esqueleto texto="Carregando a reserva online" /> : null}
      {config ? (
        <>
          {!config.envioDisponivel ? (
            <Alerta tom="atencao" texto="O envio de e-mail não está disponível: sem ele ninguém consegue confirmar uma reserva." />
          ) : null}
          <Horarios disponibilidade={config.disponibilidade} podeAlterar={podeAlterar} recarregar={dados.recarregar}
            aoGravar={(disponibilidade) => dados.definir({ ...config, disponibilidade })} />
          <CartaoDosLinks links={config.links} podeAlterar={podeAlterar} semHorarios={config.disponibilidade.janelas.length === 0}
            recarregar={dados.recarregar} />
        </>
      ) : null}
    </Tela>
  );
}

function Horarios({ disponibilidade, podeAlterar, aoGravar, recarregar }: {
  disponibilidade: Disponibilidade;
  podeAlterar: boolean;
  aoGravar: (d: Disponibilidade) => void;
  recarregar: () => void;
}) {
  const { avisar } = useAviso();
  const [fuso, setFuso] = useState(disponibilidade.fuso);
  const [textos, setTextos] = useState(() => textosDasJanelas(disponibilidade.janelas));
  const [excecoes, setExcecoes] = useState(disponibilidade.excecoes);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [erros, setErros] = useState<(string | null)[]>([]);
  const [erroDaData, setErroDaData] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (!podeAlterar) {
    const atende = textosDasJanelas(disponibilidade.janelas);
    return (
      <Cartao titulo="Horários de atendimento" descricao={`Fuso de ${rotuloDoFuso(disponibilidade.fuso)}.`}>
        {DIAS_DA_SEMANA.map((dia, i) => <Texto key={dia}>{`${dia}: ${atende[i] || 'não atende'}`}</Texto>)}
      </Cartao>
    );
  }

  const adicionar = () => {
    const { excecao, erro: problema } = excecaoDigitada(de, ate);
    setErroDaData(problema ?? null);
    if (!excecao) return;
    setExcecoes((atuais) => [...atuais, excecao]);
    setDe('');
    setAte('');
  };

  const salvar = async () => {
    const { janelas, erros: dosDias } = janelasDosTextos(textos);
    setErros(dosDias);
    setErro(null);
    if (dosDias.some(Boolean)) return;
    setSalvando(true);
    try {
      aoGravar(await salvarDisponibilidade({ fuso, janelas, excecoes, versao: disponibilidade.versao }));
      avisar('Horários salvos.', 'sucesso');
    } catch (e) {
      if (codigoApi(e) === 'CONFLITO_EDICAO') {
        avisar(textoDoErro(e), 'neutro');
        recarregar();
      } else {
        setErro(textoDoErro(e));
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao titulo="Horários de atendimento"
      descricao="Preencha só os dias em que atende, por exemplo 08:00-12:00, 14:00-18:00. Compromissos e eventos da sua agenda já saem dos horários livres.">
      <EscolhaSuspensa rotulo="Fuso horário" semBusca valor={fuso} aoMudar={setFuso}
        opcoes={FUSOS_DO_BRASIL.map((f) => ({ valor: f.valor, rotulo: f.rotulo }))} />
      {DIAS_DA_SEMANA.map((dia, i) => (
        <Campo key={dia} rotulo={dia} valor={textos[i]} placeholder="Não atende" erro={erros[i] ?? null} maxLength={120}
          aoMudar={(v) => {
            setTextos((atuais) => atuais.map((t, j) => (j === i ? v : t)));
            setErros((atuais) => atuais.map((e, j) => (j === i ? null : e)));
          }} />
      ))}
      <Texto variante="rotulo">Datas sem atendimento</Texto>
      {excecoes.length === 0 ? <Texto variante="suave">Nenhuma.</Texto> : null}
      {excecoes.map((e, i) => (
        <LinhaDeAcoes key={`${i}-${e.de}-${e.ate}`}>
          <Texto numerico>{textoDaExcecao(e)}</Texto>
          <Botao rotulo="Remover" rotuloAcessivel={`Remover ${textoDaExcecao(e)}`} tipo="fantasma" tamanho="pequeno"
            aoTocar={() => setExcecoes((atuais) => atuais.filter((_, j) => j !== i))} />
        </LinhaDeAcoes>
      ))}
      <CampoData rotulo="De" valor={de} aoMudar={setDe} erro={erroDaData} />
      <CampoData rotulo="Até (opcional)" valor={ate} aoMudar={setAte} />
      <LinhaDeAcoes>
        <Botao rotulo="Adicionar datas" tipo="secundario" aoTocar={adicionar} />
      </LinhaDeAcoes>
      {erro ? <MensagemErro texto={erro} /> : null}
      <LinhaDeAcoes>
        <Botao rotulo="Salvar horários" tipo="primario" carregando={salvando} aoTocar={() => void salvar()} />
      </LinhaDeAcoes>
    </Cartao>
  );
}
