import { Plus } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { useRegistroDoRodapeFixo } from '../../ui/rodapeFixoDaPagina';
import { Tela } from '../../ui/Tela';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { AcoesDeSalvar, CartaoDosHorarios, Resumo } from './CartaoDosHorarios';
import { CartaoDosDiasSem } from './CartaoDosDiasSem';
import { CartaoDosLinks } from './CartaoDosLinks';
import { FolhaDeCopiar } from './FolhaDeCopiar';
import { FolhaDoDia } from './FolhaDoDia';
import { PassosDaReserva } from './PassosDaReserva';
import { useReservaOnline } from './useReservaOnline';

/** Pela largura que a tela tem (ao lado do menu, ou ao lado da lista em Configurações), não pela da janela. */
const TRES_COLUNAS = 1360;
const DUAS_COLUNAS = 900;
/** O cartão dos horários com espaço para dois horários na linha do dia. */
const HORARIOS_EM_LINHA = 600;

type Aba = 'horarios' | 'links' | 'dias';

/**
 * A reserva online do próprio membro (`/treinador/reserva-online` e Configurações): em que horários atende, os dias sem
 * atendimento e os links que divulga. Cada um configura só a sua; sem `AGENDA_ALTERAR`, só leitura.
 */
export function TelaReservaOnline() {
  const { pode } = useSessao();
  const podeAlterar = pode('AGENDA_ALTERAR');
  const reserva = useReservaOnline();
  const { config, erroDaCarga, recarregar, horarios, erros, mudou, salvar } = reserva;
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const { largura, aoMedir } = useFaixaDeLargura();
  const [aba, setAba] = useState<Aba>('horarios');
  const [criando, setCriando] = useState(false);
  const [diaAberto, setDiaAberto] = useState<number | null>(null);
  const [copiando, setCopiando] = useState<number | null>(null);
  const corpo = useRef<View>(null);
  useGuardaDeSaida(mudou, salvar, { nome: 'horários de atendimento' });

  const colunas = largura >= TRES_COLUNAS ? 3 : largura >= DUAS_COLUNAS ? 2 : 1;
  const emLinha = Platform.OS === 'web' && !celular && largura >= HORARIOS_EM_LINHA;
  const rodapeFora = celular && podeAlterar;

  const pedirSalvar = () => {
    const comErro = horarios?.semana.findIndex((d) => d.ligado && d.trechos.some((t) => erros[t.id])) ?? -1;
    void salvar();
    if (comErro < 0) return;
    // O primeiro erro à vista: na linha, o foco vai ao campo; na lista de dias, o dia abre.
    if (!emLinha) setDiaAberto(comErro);
    else setTimeout(() => (corpo.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>('input[aria-invalid="true"]')?.focus(), 0);
  };

  let conteudo: ReactNode = null;
  if (config && horarios && largura > 0) {
    const { disponibilidade, links } = config;
    const temHorarios = disponibilidade.janelas.length > 0;
    const temLink = links.some((l) => !l.revogado);
    const cartaoDosHorarios = <CartaoDosHorarios reserva={reserva} podeAlterar={podeAlterar} emLinha={emLinha} celular={celular}
      aoSalvar={pedirSalvar} aoCopiar={setCopiando} aoAbrirDia={setDiaAberto} />;
    const cartaoDosLinks = <CartaoDosLinks links={links} janelas={disponibilidade.janelas} podeAlterar={podeAlterar} criando={criando} aoCriar={setCriando}
      celular={celular} recarregar={recarregar} />;
    const cartaoDosDias = <CartaoDosDiasSem reserva={reserva} podeAlterar={podeAlterar} listaAoLado={colunas === 1} />;
    conteudo = (
      <>
        {!config.envioDisponivel ? <Alerta tom="atencao" texto="O envio de e-mail não está disponível: sem ele ninguém consegue confirmar uma reserva." /> : null}
        {podeAlterar && !(temHorarios && temLink) ? <PassosDaReserva temHorarios={temHorarios} temLink={temLink} compacto={largura < 600} /> : null}
        {colunas === 1 ? (
          <Abas ativa={aba} aoMudar={setAba} vao={espaco(2)}
            abas={[{ valor: 'horarios', rotulo: 'Horários' }, { valor: 'links', rotulo: 'Links' }, { valor: 'dias', rotulo: 'Dias sem' }]}>
            {aba === 'horarios' ? cartaoDosHorarios : aba === 'links' ? cartaoDosLinks : cartaoDosDias}
          </Abas>
        ) : (
          // Três cartões acabam na mesma base (4.19, item 5); em duas colunas a diferença fica no fim da mais curta (`colunasLivres`).
          <View style={[estilos.colunas, colunas === 2 ? estilos.livres : null]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
            <View style={[estilos.coluna, colunas === 3 ? estilos.larga : estilos.principal]}>{cartaoDosHorarios}</View>
            {colunas === 3 ? <><View style={[estilos.coluna, estilos.media]}>{cartaoDosLinks}</View><View style={estilos.coluna}>{cartaoDosDias}</View></>
              : <View style={estilos.coluna}>{cartaoDosLinks}{cartaoDosDias}</View>}
          </View>
        )}
      </>
    );
  }

  return (
    <View style={estilos.raiz}>
      <Tela bordas={['top']}>
        <Cabecalho titulo="Reserva online" descricao="Links para a pessoa marcar um horário com você, sem precisar de conta. Compromissos e eventos da sua agenda já saem dos horários livres." />
        {erroDaCarga ? <MensagemErro texto={textoDoErro(erroDaCarga)} erro={erroDaCarga} tentarDeNovo={recarregar} /> : null}
        {!config && !erroDaCarga ? <Esqueleto texto="Carregando a reserva online" /> : null}
        <View ref={corpo} onLayout={aoMedir} style={estilos.corpo}>{conteudo}</View>
      </Tela>
      {conteudo && rodapeFora && aba !== 'dias' ? (
        <RodapeDaPagina>
          {aba === 'links' ? <Botao rotulo="Novo link" Icone={Plus} cheio aoTocar={() => setCriando(true)} /> : (
            <View style={estilos.salvar}><View style={estilos.resumo}><Resumo reserva={reserva} /></View><AcoesDeSalvar reserva={reserva} aoSalvar={pedirSalvar} cheio /></View>
          )}
        </RodapeDaPagina>
      ) : null}
      {diaAberto !== null ? <FolhaDoDia dia={diaAberto} reserva={reserva} aoCopiar={() => setCopiando(diaAberto)} aoFechar={() => setDiaAberto(null)} /> : null}
      {copiando !== null && horarios ? <FolhaDeCopiar dia={copiando} horarios={horarios} editar={reserva.editar} aoFechar={() => setCopiando(null)} /> : null}
    </View>
  );
}

/** Rodapé preso no pé da página no celular (o aviso rápido sobe acima dele). */
function RodapeDaPagina({ children }: { children: ReactNode }) {
  const { cores, bordas } = useTema();
  const { bottom } = useSafeAreaInsets();
  const { ref, onLayout } = useRegistroDoRodapeFixo();
  return (
    <View ref={ref} onLayout={onLayout} style={[estilos.rodape, { backgroundColor: cores.superficie, borderTopColor: cores.divisor, borderTopWidth: bordas.bloco, paddingBottom: espaco(1.5) + bottom }]}>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  corpo: { gap: espaco(3) },
  colunas: { flexDirection: 'row', gap: espaco(3) },
  livres: { alignItems: 'flex-start' },
  coluna: { flex: 1, minWidth: 0, gap: espaco(3) },
  principal: { flex: 1.85 },
  larga: { flex: 1.5 },
  media: { flex: 1.1 },
  // `sticky` (web): é assim que o aviso rápido reconhece um rodapé e sobe acima dele (`ui/rodapeFixoDaPagina`).
  rodape: { ...(Platform.OS === 'web' ? { position: 'sticky' as never, bottom: 0 } : null), paddingTop: espaco(1.5), paddingHorizontal: espaco(2) },
  salvar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1) },
  resumo: { flexGrow: 1, flexBasis: 110 },
});
