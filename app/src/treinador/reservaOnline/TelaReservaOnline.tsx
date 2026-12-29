import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { configuracaoDaReserva, salvarDisponibilidade, type ConfiguracaoDaReserva, type Disponibilidade, type ExcecaoDeAtendimento } from '../../api/reserva';
import {
  comErro, DIAS_DA_SEMANA, diasDasJanelas, excecoesAFrente, hojeNoFuso, janelasDosDias, JANELAS_MAXIMAS, mesmasJanelas, rotuloDoFuso, textoDoDia,
} from '../../dominio/reservaOnline';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { BarraDeLote } from '../../ui/BarraDeLote';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { IndicadorDeEtapas, modoDasEtapas } from '../../ui/IndicadorDeEtapas';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { CartaoDosDiasSem } from './CartaoDosDiasSem';
import { AcoesDosHorarios, CartaoDosHorarios } from './CartaoDosHorarios';
import { CartaoDosLinks } from './CartaoDosLinks';

/** Largura da área (e não da janela: a tela também abre dentro de Configurações) em que cabem duas e três colunas. */
const LARGURA_DE_DUAS = 940;
const LARGURA_DE_TRES = 1480;
const CONFLITO = 'Outra aba alterou estes dados. O que você digitou continua aqui: confira e salve de novo.';

type Parte = 'horarios' | 'links' | 'dias';

/**
 * A reserva online do próprio membro (`/treinador/reserva-online`): em que horários atende, os dias sem atendimento e os links
 * que divulga. Cada um configura só a sua; sem `AGENDA_ALTERAR`, só leitura.
 */
export function TelaReservaOnline() {
  const { pode } = useSessao();
  const dados = useCarregar('reserva-online', configuracaoDaReserva);
  const config = dados.dados;
  const topo = (
    <>
      <Cabecalho titulo="Reserva online" descricao="Links para a pessoa marcar um horário com você, sem precisar de conta." />
      {dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : null}
    </>
  );
  if (config) return <Conteudo topo={topo} config={config} podeAlterar={pode('AGENDA_ALTERAR')} recarregar={dados.recarregar} definir={dados.definir} />;
  return (
    <Tela bordas={['top']}>
      {topo}
      {dados.erro ? null : <Esqueleto texto="Carregando a reserva online" />}
    </Tela>
  );
}

function Conteudo({ topo, config, podeAlterar, recarregar, definir }: {
  topo: ReactNode; config: ConfiguracaoDaReserva; podeAlterar: boolean; recarregar: () => void; definir: (c: ConfiguracaoDaReserva) => void;
}) {
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const salva = config.disponibilidade;
  const [fuso, setFuso] = useState(salva.fuso);
  const [dias, setDias] = useState(() => diasDasJanelas(salva.janelas));
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDosDias, setErroDosDias] = useState<string | null>(null);
  const [gravando, setGravando] = useState<'horarios' | 'dias' | null>(null);
  const [parte, setParte] = useState<Parte>('horarios');

  const hoje = hojeNoFuso(salva.fuso);
  const mudou = podeAlterar && (fuso !== salva.fuso || !mesmasJanelas(janelasDosDias(dias), salva.janelas));

  const voltarAo = (d: Disponibilidade) => { setFuso(d.fuso); setDias(diasDasJanelas(d.janelas)); setTentou(false); setErro(null); };

  /** As duas gravações usam a mesma rota e a mesma versão: uma por vez. */
  const gravar = async (qual: 'horarios' | 'dias', corpo: Pick<Disponibilidade, 'fuso' | 'janelas' | 'excecoes'>, dizerErro: (texto: string) => void) => {
    setGravando(qual);
    try {
      const nova = await salvarDisponibilidade({ ...corpo, versao: salva.versao });
      definir({ ...config, disponibilidade: nova });
      return nova;
    } catch (e) {
      const conflito = codigoApi(e) === 'CONFLITO_EDICAO';
      dizerErro(conflito ? CONFLITO : textoDoErro(e));
      if (conflito) recarregar();
      return null;
    } finally {
      setGravando(null);
    }
  };

  const salvarHorarios = async (): Promise<boolean> => {
    if (gravando) return false;
    const janelas = janelasDosDias(dias);
    if (comErro(dias)) { setTentou(true); setErro('Confira os horários marcados.'); return false; }
    if (janelas.length > JANELAS_MAXIMAS) { setErro(`São até ${JANELAS_MAXIMAS} horários na semana.`); return false; }
    setErro(null);
    const nova = await gravar('horarios', { fuso, janelas, excecoes: excecoesAFrente(salva.excecoes, hoje) }, setErro);
    if (nova) { voltarAo(nova); avisar('Horários salvos.', 'sucesso'); }
    return nova !== null;
  };
  useGuardaDeSaida(mudou, salvarHorarios, { nome: 'Horários de atendimento' });

  const gravarDias = async (excecoes: ExcecaoDeAtendimento[]) => {
    if (gravando) return false;
    setErroDosDias(null);
    const nova = await gravar('dias', { fuso: salva.fuso, janelas: salva.janelas, excecoes }, setErroDosDias);
    if (nova) avisar('Dias sem atendimento salvos.', 'sucesso');
    return nova !== null;
  };

  const semHorarios = salva.janelas.length === 0;
  const semLink = !config.links.some((l) => !l.revogado);
  const colunas = largura >= LARGURA_DE_TRES ? 3 : largura >= LARGURA_DE_DUAS ? 2 : 1;

  const compacto = colunas === 1 && largura < 620;
  const horarios = podeAlterar ? (
    <CartaoDosHorarios dias={dias} fuso={fuso} mudou={mudou} tentou={tentou} salvando={gravando === 'horarios'} erro={erro} compacto={compacto}
      aoMudarDias={(d) => { setDias(d); setErro(null); }} aoMudarFuso={setFuso} aoSalvar={() => void salvarHorarios()} aoDescartar={() => voltarAo(salva)} />
  ) : (
    <Cartao titulo="Horários de atendimento" descricao={`Horário de ${rotuloDoFuso(salva.fuso)}.`}>
      <ListaDeDados>
        {diasDasJanelas(salva.janelas).map((d, i) => <LinhaDeDado key={DIAS_DA_SEMANA[i]} rotulo={DIAS_DA_SEMANA[i]} valor={textoDoDia(d)} />)}
      </ListaDeDados>
    </Cartao>
  );
  const links = <CartaoDosLinks links={config.links} janelas={salva.janelas} podeAlterar={podeAlterar} recarregar={recarregar} />;
  const diasSem = <CartaoDosDiasSem excecoes={salva.excecoes} janelas={salva.janelas} hoje={hoje} podeAlterar={podeAlterar} erro={erroDosDias} gravando={gravando === 'dias'} aoGravar={gravarDias} />;

  return (
    <View style={estilos.raiz}>
      <Tela bordas={['top']}>
        {topo}
        <View onLayout={aoMedir} style={estilos.conteudo}>
          {!config.envioDisponivel ? (
            <Alerta tom="atencao" texto="O envio de e-mail não está disponível: sem ele ninguém consegue confirmar uma reserva." />
          ) : null}
          {podeAlterar && largura > 0 && (semHorarios || semLink) ? (
            <IndicadorDeEtapas rotuloDaLista="Como começar" modo={modoDasEtapas(largura, true)} atual={semHorarios ? 1 : 2}
              etapas={[{ etapa: 1, rotulo: 'Ligue os dias em que atende' }, { etapa: 2, rotulo: 'Crie um link' }, { etapa: 3, rotulo: 'Copie e envie' }]} />
          ) : null}
          {largura === 0 ? null : colunas === 1 ? (
            <Abas ativa={parte} aoMudar={setParte} vao={espaco(2)}
              abas={[{ valor: 'horarios', rotulo: 'Horários' }, { valor: 'links', rotulo: 'Links' }, { valor: 'dias', rotulo: 'Dias sem atendimento' }]}>
              {parte === 'horarios' ? horarios : parte === 'links' ? links : diasSem}
            </Abas>
          ) : (
            // `colunasLivres`: cada cartão tem a altura do que mostra; a sobra fica no fim da coluna mais curta.
            <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
              <View style={[estilos.coluna, estilos.maior]}>{horarios}</View>
              <View style={estilos.coluna}>{links}{colunas === 2 ? diasSem : null}</View>
              {colunas === 3 ? <View style={[estilos.coluna, estilos.menor]}>{diasSem}</View> : null}
            </View>
          )}
        </View>
      </Tela>
      {/* No celular, com alteração, o Salvar fica à vista em qualquer aba, sem rolar até o fim do cartão. */}
      {compacto && mudou ? (
        <BarraDeLote texto="Alterações não salvas">
          <AcoesDosHorarios salvando={gravando === 'horarios'} aoSalvar={() => void salvarHorarios()} aoDescartar={() => voltarAo(salva)} />
        </BarraDeLote>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  conteudo: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: espaco(3) },
  maior: { flexGrow: 1.35 },
  menor: { flexGrow: 0.85 },
});
