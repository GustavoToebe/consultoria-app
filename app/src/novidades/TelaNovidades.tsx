import { router, useLocalSearchParams } from 'expo-router';
import { CheckCheck, Rocket } from 'lucide-react-native';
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
import { ColunaDoResumo } from './ColunaDoResumo';
import { useNovidades } from './estadoDasNovidades';
import { BotaoDasAreas, BUSCA_DAS_NOVIDADES, FiltrosLateraisDasNovidades, type AlternarAreas } from './FiltrosLateraisDasNovidades';
import { GradeDoMes, pesoDoCartao } from './GradeDoMes';
import { TIPOS, type Novidade } from './leitura';
import { NesteMes } from './NesteMes';
import {
  areasDa, areasDoFiltro, arranjoDasNovidades, cabeAColunaDoResumo, chipsDoFiltro, contagensDoFiltro, filtrar, FILTRO_NAO_VISTAS, LARGURA_DO_RESUMO, LARGURA_DOS_FILTROS,
  mesDeHoje, porMes, ROTULO_DO_TIPO, SEM_FILTRO, semanaDoEndereco, VAO_DAS_COLUNAS, type FiltroDasNovidades,
} from './regras';

/**
 * Página "Novidades" do treinador, na largura toda da área (`arranjoDasNovidades` sobre a largura útil da `Tela`), sem
 * esticar o texto. `completo`: filtros (busca no topo, contagem em cada opção) encostados na lateral esquerda, o feed em
 * grade no meio e, encostada na direita, a coluna do resumo ("Marcar todas como vistas", "Neste mês" e "Por área"); as
 * laterais ficam paradas ao rolar. `filtros`: filtros | feed, com o "Neste mês" no topo do feed. `estreito`: a barra de sempre
 * (busca + "Filtros" no painel). O feed: por mês (h2 na largura toda), os cartões em colunas independentes (`GradeDoMes`),
 * cada cartão com a data no cabeçalho. Abrir a página não marca nada: cada item conta como visto quando aparece na tela
 * (web), ao abrir o "Ler mais" ou no "Marcar todas como vistas". `?aberta=<id>` abre um item já expandido (a janela de
 * entrada e o teste-guarda usam) e `?filtro=nao-vistas` liga "Só não vistas" assim que o estado do servidor chega. `?semana=AAAA-MM-DD`
 * (a linha "Novidades da semana" do sino) mostra só aquela semana, também com a página já aberta; tirar o filtro tira do endereço.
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
  const { aberta, filtro: filtroDoLink, semana: semanaDoLink } = useLocalSearchParams<{ aberta?: string; filtro?: string; semana?: string }>();
  const semana = semanaDoEndereco(semanaDoLink);
  const { largura } = useAreaDaTela();
  const fixo = useFixoAoRolar();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDasNovidades>({ ...SEM_FILTRO, semana });
  const [semanaAplicada, setSemanaAplicada] = useState(semana);
  // A foto dos ids não vistos de quando "Só não vistas" foi ligado: a lista não encolhe enquanto os itens contam como vistos.
  const [foto, setFoto] = useState<ReadonlySet<string> | null>(null);
  const [doLinkPendente, setDoLinkPendente] = useState(filtroDoLink === FILTRO_NAO_VISTAS);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(aberta ? [aberta] : []));
  // "Mostrar todas as áreas": também as com zero nos filtros de agora (vale para a coluna e para o painel "Filtros").
  const [todasAsAreas, setTodasAsAreas] = useState(false);
  const naoVistasAgora = estado ? new Set(naoVistas.map((n) => n.id)) : null;

  // `?filtro=nao-vistas`: liga uma vez, no primeiro desenho com o estado conhecido (antes nada conta como visto, então a
  // foto tirada aqui é a de quem acabou de chegar). Desligar depois não religa.
  if (doLinkPendente && estado) {
    setDoLinkPendente(false);
    setFiltro((atual) => ({ ...atual, soNaoVistas: true }));
    setFoto(naoVistasAgora);
  }

  // A semana manda no endereço: outra linha do sino, com a página já aberta, troca o filtro.
  if (semana !== semanaAplicada) {
    setSemanaAplicada(semana);
    setFiltro((atual) => ({ ...atual, semana }));
  }

  /** Todo filtro passa por aqui: tira a foto quando "Só não vistas" liga e a solta quando desliga. Sem estado, nunca liga. */
  const aplicar = (novo: FiltroDasNovidades) => {
    const soNaoVistas = novo.soNaoVistas && !!estado;
    if (soNaoVistas && !filtro.soNaoVistas) setFoto(naoVistasAgora);
    if (!soNaoVistas) setFoto(null);
    setFiltro({ ...novo, soNaoVistas });
    if (semana && !novo.semana) router.setParams({ semana: undefined });
  };
  /** O conjunto de não vistas que vale para um filtro: a foto, se o filtro em vigor já a tirou; senão as de agora. */
  const naoVistasPara = (f: FiltroDasNovidades) => (f.soNaoVistas && filtro.soNaoVistas && foto ? foto : naoVistasAgora);
  const mostradas = filtrar(lista, filtro, busca, naoVistasPara(filtro));
  const contagens = contagensDoFiltro(lista, filtro, busca, naoVistasPara(filtro));
  const areas = areasDa(lista);
  /** As áreas de um filtro (o em vigor ou o do painel) e, com alguma escondida, o botão que alterna. */
  const areasPara = (contagem: Record<string, number>, escolhida: string | null): { areas: string[]; alternar?: AlternarAreas } => ({
    areas: areasDoFiltro(areas, contagem, escolhida, todasAsAreas),
    alternar: areasDoFiltro(areas, contagem, escolhida, false).length < areas.length
      ? { todas: todasAsAreas, aoAlternar: () => setTodasAsAreas((v) => !v) }
      : undefined,
  });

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

  // Antes da primeira medida não desenha nada: sem isso o título nasceria num lugar e pularia de arranjo.
  if (!largura) return null;
  const mes = mesDeHoje();
  const { arranjo, colunas } = arranjoDasNovidades(largura, cabeAColunaDoResumo(lista, mes));

  const marcarTodas = estado ? (
    <Botao rotulo="Marcar todas como vistas" tipo="secundario" Icone={CheckCheck} desabilitado={naoVistas.length === 0}
      motivo={naoVistas.length === 0 ? 'Você já viu todas.' : undefined} aoTocar={() => marcarVistas(naoVistas.map((n) => n.id))} />
  ) : null;
  const alternarTipo = (tipo: Novidade['tipo']) => aplicar({ ...filtro, tipo: filtro.tipo === tipo ? null : tipo });

  const feed = mostradas.length === 0 ? (
    <Vazio titulo="Nenhuma novidade encontrada" texto={busca.trim() ? `Nada com “${busca.trim()}” nestes filtros. Tente outra palavra ou limpe os filtros.` : 'Nenhuma novidade com estes filtros.'}
      acao={{ rotulo: 'Limpar busca e filtros', aoTocar: limparTudo }} />
  ) : (
    <FeedPorMes lista={mostradas} colunas={colunas} peso={(n) => pesoDoCartao(n, n.id === aberta)}>
      {(n, esticar) => (
        <CartaoDaNovidade key={n.id} novidade={n} aberta={abertas.has(n.id)} naoVista={!!estado && !estado.vistas.has(n.id)} esticar={esticar}
          aoAlternar={() => alternar(n)} aoVer={(id) => marcarVistas([id])} />
      )}
    </FeedPorMes>
  );

  const lateral = areasPara(contagens.areas, filtro.area);
  return (
    <View testID="bloco-das-novidades" style={estilos.bloco}>
      <Cabecalho titulo="Novidades" descricao="O que mudou no Overtraining, do mais novo para o mais antigo. Cada novidade conta como vista quando aparece na tela."
        depoisDaAjuda={estado && naoVistas.length ? <Selo texto={plural(naoVistas.length, 'não vista', 'não vistas')} pilula /> : undefined}
        acoes={arranjo === 'completo' ? undefined : marcarTodas} />
      {lista.length === 0 ? (
        <Vazio Icone={Rocket} titulo="Nenhuma novidade por enquanto" texto="Quando o Overtraining ganhar algo novo para você, a novidade aparece aqui." />
      ) : arranjo === 'estreito' ? (
        <View style={estilos.pilha}>
          <BarraDeFiltros busca={{ valor: busca, aoMudar: setBusca, rotulo: BUSCA_DAS_NOVIDADES.rotulo, placeholder: BUSCA_DAS_NOVIDADES.placeholder, inputMode: 'search' }}
            valor={filtro} aoAplicar={aplicar} limpo={SEM_FILTRO} chips={chipsDoFiltro(filtro)}
            aoTirar={(chave) => aplicar(chave === 'soNaoVistas' ? { ...filtro, soNaoVistas: false } : { ...filtro, [chave]: null })}
            painelLateral={{ titulo: 'Filtros das novidades' }}
            resultado={{ itens: { um: 'novidade', varios: 'novidades' }, contar: (r) => filtrar(lista, r, busca, naoVistasPara(r)).length, total: mostradas.length }}
            seletores={(atuais, mudar) => {
              const c = contagensDoFiltro(lista, atuais, busca, naoVistasPara(atuais));
              const doPainel = areasPara(c.areas, atuais.area);
              return <>
                <GrupoDoPainel titulo="Identificação" primeiro>
                  <Escolha rotulo="Tipo" chips valor={atuais.tipo} aoMudar={(tipo) => mudar({ ...atuais, tipo })}
                    opcoes={[{ valor: null, rotulo: 'Todos' }, ...TIPOS.map((t) => ({ valor: t, rotulo: ROTULO_DO_TIPO[t], contagem: c.tipos[t] }))]} />
                </GrupoDoPainel>
                <GrupoDoPainel titulo="Área">
                  <Escolha rotulo="Área" chips valor={atuais.area} aoMudar={(area) => mudar({ ...atuais, area })}
                    opcoes={[{ valor: null, rotulo: 'Todas' }, ...doPainel.areas.map((a) => ({ valor: a, rotulo: a, contagem: c.areas[a] ?? 0 }))]} />
                  {doPainel.alternar ? <BotaoDasAreas {...doPainel.alternar} /> : null}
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
          {feed}
        </View>
      ) : (
        <View style={estilos.colunas}>
          <FiltrosLateraisDasNovidades busca={busca} aoBuscar={setBusca} filtro={filtro} aoMudar={aplicar} contagens={contagens} naSemana={mostradas.length}
            areas={lateral.areas} alternarAreas={lateral.alternar} comNaoVistas={!!estado} style={[{ width: LARGURA_DOS_FILTROS }, fixo]} />
          <View testID="feed-das-novidades" style={[estilos.feed, estilos.pilha]}>
            {arranjo === 'filtros' ? (
              <NesteMes lista={lista} mes={mes} tipoFiltrado={filtro.tipo} aoFiltrar={alternarTipo} colunas={3} style={estilos.nesteMesNoTopo} />
            ) : null}
            {feed}
          </View>
          {arranjo === 'completo' ? (
            <ColunaDoResumo lista={lista} mes={mes} filtro={filtro} aoMudar={aplicar} marcarTodas={marcarTodas} style={[{ width: LARGURA_DO_RESUMO }, fixo]} />
          ) : null}
        </View>
      )}
    </View>
  );
}

/** Mês (h2 na largura toda do feed, com o fio até a borda) e, embaixo, a grade dos cartões dele; do mais novo para o mais antigo. */
function FeedPorMes({ lista, colunas, peso, children }: {
  lista: readonly Novidade[]; colunas: number; peso: (n: Novidade) => number; children: (n: Novidade, esticar: boolean) => ReactNode;
}) {
  const { cores } = useTema();
  return (
    <View style={estilos.meses}>
      {porMes(lista).map((g) => (
        <View key={g.chave} style={estilos.mes}>
          <View style={estilos.topoDoMes}>
            <Texto variante="bloco" nivel={2} style={estilos.tituloDoMes}>{g.rotulo}</Texto>
            <View aria-hidden style={[estilos.fio, { backgroundColor: cores.divisor }]} />
          </View>
          <GradeDoMes chave={g.chave} itens={g.itens} colunas={colunas} peso={peso}>{children}</GradeDoMes>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  pilha: { gap: espaco(3) },
  // `flex-start`: sem isso as laterais esticam até a altura do feed e o `sticky` não fica parado.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_COLUNAS },
  // O feed fica com o que sobra entre as laterais de largura fixa (a mesma conta do `arranjoDasNovidades`).
  feed: { flex: 1, minWidth: 0 },
  nesteMesNoTopo: { alignSelf: 'stretch' },
  meses: { gap: espaco(5) },
  mes: { gap: espaco(2) },
  topoDoMes: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  tituloDoMes: { fontSize: 22, lineHeight: 28 },
  fio: { flex: 1, height: 1 },
});
