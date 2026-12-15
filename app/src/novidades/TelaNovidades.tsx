import { useLocalSearchParams } from 'expo-router';
import { CheckCheck, Sparkles } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { BarraDeFiltros, GrupoDoPainel } from '../ui/BarraDeFiltros';
import { Botao } from '../ui/Botao';
import { Cabecalho } from '../ui/Cabecalho';
import { Escolha } from '../ui/Escolha';
import { Vazio } from '../ui/Estados';
import { useFixoAoRolar } from '../ui/IndiceDosTermos';
import { Selo } from '../ui/Selo';
import { Tela } from '../ui/Tela';
import { Texto } from '../ui/Texto';
import { useAreaDaTela } from '../ui/useAreaDaTela';
import { CartaoDaNovidade } from './CartaoDaNovidade';
import { useNovidades } from './estadoDasNovidades';
import { BUSCA_DAS_NOVIDADES, FiltrosLateraisDasNovidades } from './FiltrosLateraisDasNovidades';
import { TIPOS, type Novidade } from './leitura';
import { NesteMes } from './NesteMes';
import {
  areasDa, arranjoDasNovidades, chipsDoFiltro, contagensDoFiltro, filtrar, FILTRO_NAO_VISTAS, LARGURA_DO_RESUMO, LARGURA_DOS_FILTROS, mesDeHoje,
  partesDoDia, porMesEDia, ROTULO_DO_TIPO, SEM_FILTRO, VAO_DAS_COLUNAS, type DiaDaLinhaDoTempo, type FiltroDasNovidades,
} from './regras';

/**
 * Página "Novidades" do treinador, de leitura (como os Termos): um bloco centralizado de no máximo 1300 px, medido na área
 * da `Tela` (`arranjoDasNovidades`). Largo: filtros com contagem à esquerda (a busca no topo), a linha do tempo no meio
 * (mês › dia › cartões) e, no `completo`, "Neste mês" à direita; as laterais ficam paradas ao rolar. Estreito: a barra de
 * sempre (busca + "Filtros" no painel). Abrir a página não marca nada: cada item conta como visto quando aparece na tela
 * (web), ao abrir o "Ler mais" ou no "Marcar todas como vistas". `?aberta=<id>` abre um item já expandido (a janela de
 * entrada e o teste-guarda usam) e `?filtro=nao-vistas` liga "Só não vistas" assim que o estado do servidor chega.
 */
export function TelaNovidades() {
  return (
    <Tela bordas={['top']}>
      <PaginaDasNovidades />
    </Tela>
  );
}

/** Dentro da `Tela`: só aqui o `useAreaDaTela` enxerga a largura útil. */
function PaginaDasNovidades() {
  const { lista, estado, naoVistas, marcarVistas } = useNovidades();
  const { aberta, filtro: filtroDoLink } = useLocalSearchParams<{ aberta?: string; filtro?: string }>();
  const { largura } = useAreaDaTela();
  const fixo = useFixoAoRolar();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDasNovidades>(SEM_FILTRO);
  // A foto dos ids não vistos de quando "Só não vistas" foi ligado: a lista não encolhe enquanto os itens contam como vistos.
  const [foto, setFoto] = useState<ReadonlySet<string> | null>(null);
  const [doLinkPendente, setDoLinkPendente] = useState(filtroDoLink === FILTRO_NAO_VISTAS);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(aberta ? [aberta] : []));
  const naoVistasAgora = estado ? new Set(naoVistas.map((n) => n.id)) : null;

  // `?filtro=nao-vistas`: liga uma vez, no primeiro desenho com o estado conhecido (antes nada conta como visto, então a
  // foto tirada aqui é a de quem acabou de chegar). Desligar depois não religa.
  if (doLinkPendente && estado) {
    setDoLinkPendente(false);
    setFiltro((atual) => ({ ...atual, soNaoVistas: true }));
    setFoto(naoVistasAgora);
  }

  /** Todo filtro passa por aqui: tira a foto quando "Só não vistas" liga e a solta quando desliga. Sem estado, nunca liga. */
  const aplicar = (novo: FiltroDasNovidades) => {
    const soNaoVistas = novo.soNaoVistas && !!estado;
    if (soNaoVistas && !filtro.soNaoVistas) setFoto(naoVistasAgora);
    if (!soNaoVistas) setFoto(null);
    setFiltro({ ...novo, soNaoVistas });
  };
  /** O conjunto de não vistas que vale para um filtro: a foto, se o filtro em vigor já a tirou; senão as de agora. */
  const naoVistasPara = (f: FiltroDasNovidades) => (f.soNaoVistas && filtro.soNaoVistas && foto ? foto : naoVistasAgora);
  const mostradas = filtrar(lista, filtro, busca, naoVistasPara(filtro));
  const contagens = contagensDoFiltro(lista, filtro, busca, naoVistasPara(filtro));
  const areas = areasDa(lista);

  const alternar = (n: Novidade) => {
    const abrir = !abertas.has(n.id);
    if (abrir) marcarVistas([n.id]);
    setAbertas((atual) => {
      const proximo = new Set(atual);
      if (abrir) proximo.add(n.id);
      else proximo.delete(n.id);
      return proximo;
    });
  };
  const limparTudo = () => { setBusca(''); aplicar(SEM_FILTRO); };

  // Antes da primeira medida não desenha nada: sem isso o título nasceria num lugar e pularia para o centro.
  if (!largura) return null;
  const { arranjo, feed, conjunto } = arranjoDasNovidades(largura);

  const marcarTodas = estado ? (
    <Botao rotulo="Marcar todas como vistas" tipo="secundario" Icone={CheckCheck} desabilitado={naoVistas.length === 0}
      motivo={naoVistas.length === 0 ? 'Você já viu todas.' : undefined} aoTocar={() => marcarVistas(naoVistas.map((n) => n.id))} />
  ) : null;

  const linhaDoTempo = mostradas.length === 0 ? (
    <Vazio titulo="Nenhuma novidade encontrada" texto={busca.trim() ? `Nada com “${busca.trim()}” nestes filtros. Tente outra palavra ou limpe os filtros.` : 'Nenhuma novidade com estes filtros.'}
      acao={{ rotulo: 'Limpar busca e filtros', aoTocar: limparTudo }} />
  ) : (
    <LinhaDoTempo lista={mostradas} estreito={arranjo === 'estreito'}>
      {(n) => (
        <CartaoDaNovidade key={n.id} novidade={n} aberta={abertas.has(n.id)} naoVista={!!estado && !estado.vistas.has(n.id)}
          aoAlternar={() => alternar(n)} aoVer={(id) => marcarVistas([id])} />
      )}
    </LinhaDoTempo>
  );

  return (
    <View testID="bloco-das-novidades" style={[estilos.bloco, { maxWidth: conjunto }]}>
      <Cabecalho titulo="Novidades" descricao="O que mudou no Overtraining, do mais novo para o mais antigo. Cada novidade conta como vista quando aparece na tela."
        depoisDaAjuda={estado && naoVistas.length ? <Selo texto={plural(naoVistas.length, 'não vista', 'não vistas')} pilula /> : undefined}
        acoes={marcarTodas} />
      {lista.length === 0 ? (
        <Vazio Icone={Sparkles} titulo="Nenhuma novidade por enquanto" texto="Quando o Overtraining ganhar algo novo para você, a novidade aparece aqui." />
      ) : arranjo === 'estreito' ? (
        <View style={estilos.estreito}>
          <BarraDeFiltros busca={{ valor: busca, aoMudar: setBusca, rotulo: BUSCA_DAS_NOVIDADES.rotulo, placeholder: BUSCA_DAS_NOVIDADES.placeholder, inputMode: 'search' }}
            valor={filtro} aoAplicar={aplicar} limpo={SEM_FILTRO} chips={chipsDoFiltro(filtro)}
            aoTirar={(chave) => aplicar(chave === 'soNaoVistas' ? { ...filtro, soNaoVistas: false } : { ...filtro, [chave]: null })}
            painelLateral={{ titulo: 'Filtros das novidades' }}
            resultado={{ itens: { um: 'novidade', varios: 'novidades' }, contar: (r) => filtrar(lista, r, busca, naoVistasPara(r)).length, total: mostradas.length }}
            seletores={(atuais, mudar) => {
              const c = contagensDoFiltro(lista, atuais, busca, naoVistasPara(atuais));
              return <>
                <GrupoDoPainel titulo="Identificação" primeiro>
                  <Escolha rotulo="Tipo" chips valor={atuais.tipo} aoMudar={(tipo) => mudar({ ...atuais, tipo })}
                    opcoes={[{ valor: null, rotulo: 'Todos' }, ...TIPOS.map((t) => ({ valor: t, rotulo: ROTULO_DO_TIPO[t], contagem: c.tipos[t] }))]} />
                </GrupoDoPainel>
                <GrupoDoPainel titulo="Área">
                  <Escolha rotulo="Área" chips valor={atuais.area} aoMudar={(area) => mudar({ ...atuais, area })}
                    opcoes={[{ valor: null, rotulo: 'Todas' }, ...areas.map((a) => ({ valor: a, rotulo: a, contagem: c.areas[a] ?? 0 }))]} />
                </GrupoDoPainel>
                {estado ? (
                  <GrupoDoPainel titulo="Leitura">
                    <Escolha rotulo="Leitura" chips valor={atuais.soNaoVistas ? FILTRO_NAO_VISTAS : 'todas'}
                      aoMudar={(v) => mudar({ ...atuais, soNaoVistas: v === FILTRO_NAO_VISTAS })}
                      opcoes={[{ valor: 'todas', rotulo: 'Todas' }, { valor: FILTRO_NAO_VISTAS, rotulo: 'Só não vistas', contagem: c.naoVistas }]} />
                  </GrupoDoPainel>
                ) : null}
              </>;
            }} />
          {linhaDoTempo}
        </View>
      ) : (
        <View style={estilos.colunas}>
          <FiltrosLateraisDasNovidades busca={busca} aoBuscar={setBusca} filtro={filtro} aoMudar={aplicar} contagens={contagens} areas={areas}
            comNaoVistas={!!estado} style={[{ width: LARGURA_DOS_FILTROS }, fixo]} />
          <View testID="linha-do-tempo" style={[estilos.feed, { width: feed }]}>{linhaDoTempo}</View>
          {arranjo === 'completo' ? (
            <NesteMes lista={lista} mes={mesDeHoje()} tipoFiltrado={filtro.tipo} style={[{ width: LARGURA_DO_RESUMO }, fixo]}
              aoFiltrar={(tipo) => aplicar({ ...filtro, tipo: filtro.tipo === tipo ? null : tipo })} />
          ) : null}
        </View>
      )}
    </View>
  );
}

/** Mês (h2, com o fio até a borda) › dia › cartões, do mais novo para o mais antigo. */
function LinhaDoTempo({ lista, estreito, children }: { lista: readonly Novidade[]; estreito: boolean; children: (n: Novidade) => ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.meses}>
      {porMesEDia(lista).map((g) => (
        <View key={g.chave} style={estilos.mes}>
          <View style={estilos.topoDoMes}>
            <Texto variante="bloco" nivel={2} style={estilos.tituloDoMes}>{g.rotulo}</Texto>
            <View aria-hidden style={[estilos.fio, { backgroundColor: cores.divisor }]} />
          </View>
          {g.dias.map((d) => <Dia key={d.data} dia={d} estreito={estreito}>{children}</Dia>)}
        </View>
      ))}
    </View>
  );
}

/** Um dia: a data pequena à esquerda dos cartões (no estreito, numa linha acima deles, para o cartão ganhar a largura). */
function Dia({ dia, estreito, children }: { dia: DiaDaLinhaDoTempo; estreito: boolean; children: (n: Novidade) => ReactNode }) {
  const { dia: numero, mes, semana } = partesDoDia(dia.data);
  const cartoes = <View style={estilos.cartoes}>{dia.itens.map(children)}</View>;
  if (estreito) {
    return (
      <View style={estilos.diaEstreito}>
        <Texto variante="rotulo" numerico>{`${semana}, ${numero} ${mes}`}</Texto>
        {cartoes}
      </View>
    );
  }
  return (
    <View style={estilos.dia}>
      <View style={estilos.data}>
        <Texto variante="bloco" numerico style={estilos.numeroDoDia}>{numero}</Texto>
        <Texto variante="pequeno">{mes}</Texto>
        <Texto variante="pequeno">{semana}</Texto>
      </View>
      {cartoes}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O bloco inteiro (título incluído) para na soma das colunas e fica no centro (exceção "texto corrido de leitura" do
  // "sem faixa vazia", como os Termos: a sobra da tela larga fica dos dois lados).
  bloco: { width: '100%', alignSelf: 'center', gap: espaco(3) },
  estreito: { gap: espaco(3) },
  // `flex-start`: sem isso as laterais esticam até a altura do feed e o `sticky` não fica parado.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_COLUNAS },
  // No `completo` a soma passa 4 px do teto de 1300: o feed é quem cede.
  feed: { flexShrink: 1, minWidth: 0 },
  meses: { gap: espaco(5) },
  mes: { gap: espaco(2) },
  topoDoMes: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  tituloDoMes: { fontSize: 22, lineHeight: 28 },
  fio: { flex: 1, height: 1 },
  dia: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  diaEstreito: { gap: espaco(1) },
  // A data acompanha o topo do cartão (o recuo de 20 do cartão no PC), centrada numa coluna estreita.
  data: { width: espaco(6), alignItems: 'center', paddingTop: espaco(2.5) },
  numeroDoDia: { fontSize: 22, lineHeight: 28 },
  cartoes: { flex: 1, minWidth: 0, gap: espaco(2) },
});
