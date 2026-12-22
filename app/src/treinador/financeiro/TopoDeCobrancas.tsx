import { ChevronDown, ChevronLeft, ChevronRight, Download } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ScrollView } from 'react-native';

import type { ContagensDasCobrancas } from '../../api/financeiroTipos';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
import { ATALHOS_DE_COBRANCAS, type AtalhoDeCobrancas } from '../../dominio/atalhosDeCobrancas';
import { SEM_PERIODO, temPeriodo, type Periodo } from '../../dominio/filtrosComuns';
import { mesesDoFiltro, mesVizinho, rotuloDoVencimento } from '../../dominio/filtroPadraoDasCobrancas';
import { comOVencimento, PROXIMOS_7_DIAS, type FiltrosDeCobrancas } from '../../dominio/filtrosDoFinanceiro';
import { inteiroComMilhar } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { DicaEscura, useDicaDePassar } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { FaixaRolavel } from '../../ui/FaixaRolavel';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { coresDoSegmento } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { CamposDePeriodo } from '../SeletoresDeFiltro';

/**
 * As peças do topo das Cobranças (21/12, `docs/planos/cobrancas-topo-21-12.md`): o mês, a situação e a exportação, todas com
 * 44 px de altura para dividirem a linha com a busca e o "Filtros". O arranjo por largura é da `AbaCobrancas`.
 */

const CONTAGEM_DO_SEGMENTO: Record<AtalhoDeCobrancas, keyof ContagensDasCobrancas> = {
  A_RECEBER: 'aReceber', INADIMPLENTES: 'inadimplentes', PAGAS: 'pagas', TODAS: 'todas',
};

/**
 * O segmentado que é o filtro de situação, com a contagem do servidor em cada um. `valor` nulo: a situação veio do painel e
 * nenhum fica marcado. O segmento da `ui/Escolha` não serve aqui: não leva contagem e tem 50 px de altura.
 */
export function SegmentoDeCobrancas({ valor, contagens, carregando, aoMudar }: {
  valor: AtalhoDeCobrancas | null; contagens?: ContagensDasCobrancas;
  /** Sem número ainda: o lugar do selo fica guardado, para a linha não mudar de largura quando ele chega. */
  carregando: boolean;
  aoMudar: (a: AtalhoDeCobrancas) => void;
}) {
  const { cores } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const rolagem = useRef<ScrollView | null>(null);
  const mostrado = useRef<AtalhoDeCobrancas | null>(null);
  // No celular a faixa rola: quem chega com "Pagas" ou "Todas" no endereço vê o segmento escolhido, não a ponta da faixa.
  const mostrarEscolhido = (a: AtalhoDeCobrancas) => (e: LayoutChangeEvent) => {
    if (a !== valor || mostrado.current === a) return;
    mostrado.current = a;
    rolagem.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - ALVO_TOQUE), animated: false });
  };
  const grupo = (
    <ToggleGroup type="single" role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel="Situação das cobranças" value={valor ?? ''}
      onValueChange={(v) => { if (v) aoMudar(v as AtalhoDeCobrancas); }} style={[estilos.trilha, { backgroundColor: cores.superficie2 }]}>
      {ATALHOS_DE_COBRANCAS.map((a) => {
        const ativo = a.valor === valor;
        const visual = coresDoSegmento(cores, ativo);
        const quantas = contagens?.[CONTAGEM_DO_SEGMENTO[a.valor]];
        return (
          <ToggleGroupItem key={a.valor} value={a.valor} role="radio" accessibilityRole="radio" accessibilityState={{ checked: ativo }}
            accessibilityLabel={quantas === undefined ? a.rotulo : `${a.rotulo}, ${inteiroComMilhar(quantas)}`} onLayout={mostrarEscolhido(a.valor)} style={estilos.alvo}>
            <View style={[estilos.segmento, { backgroundColor: visual.fundo, borderColor: visual.borda }]}>
              <Texto numberOfLines={1} style={[estilos.rotulo, { color: visual.texto, fontFamily: ativo ? fontes.semi : fontes.medio }]}>{a.rotulo}</Texto>
              {quantas === undefined && !carregando ? null : (
                <View style={[estilos.contagem, { backgroundColor: cores.superficie3 }]}>
                  {quantas === undefined ? null : <Texto numerico style={[estilos.numero, { color: cores.texto }]}>{inteiroComMilhar(quantas)}</Texto>}
                </View>
              )}
            </View>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
  return celular ? <FaixaRolavel ref={rolagem}>{grupo}</FaixaRolavel> : grupo;
}

const TODOS_OS_MESES = 'TODOS';
const ESCOLHER_PERIODO = 'PERIODO';

/**
 * O mês de vencimento: as setas andam um mês; tocar no nome abre a lista (meses, todos, próximos 7 dias e um período). Fora
 * do mês atual aparece "Voltar para este mês". Nunca vira chip nem conta no "Filtros". `cheio` (celular): ocupa a linha,
 * com o `aoLado` na ponta, e o "Voltar para este mês" desce sem empurrar os dois.
 */
export function MesDasCobrancas({ filtros, hoje, aoMudar, cheio, aoLado }: {
  filtros: FiltrosDeCobrancas; hoje: string; aoMudar: (f: FiltrosDeCobrancas) => void; cheio?: boolean; aoLado?: ReactNode;
}) {
  const { cores } = useTema();
  const [periodo, setPeriodo] = useState<Periodo | null>(null);
  const mes = filtros.mesVencimento;
  const atual = hoje.slice(0, 7);
  const texto = rotuloDoVencimento(filtros);
  const semMes = 'Escolha um mês para usar as setas.';
  const valor = filtros.proximos7Dias ? PROXIMOS_7_DIAS : temPeriodo(filtros.periodo) ? ESCOLHER_PERIODO : mes ?? TODOS_OS_MESES;
  // No celular a lista é uma Folha: gravar no endereço espera ela devolver a entrada do histórico.
  const escolher = (v: string) => depoisDeFecharAsFolhas(() => {
    if (v === ESCOLHER_PERIODO) setPeriodo(filtros.periodo);
    else aoMudar(comOVencimento(filtros, v === TODOS_OS_MESES ? null : v === PROXIMOS_7_DIAS ? { proximos7Dias: true } : { mes: v }));
  });
  const andar = (sentido: 1 | -1) => { if (mes) aoMudar(comOVencimento(filtros, { mes: mesVizinho(mes, sentido) })); };
  return (
    <>
      <View role="group" aria-label="Mês de vencimento" style={[estilos.mes, cheio && estilos.mesCheio, { backgroundColor: cores.campo }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.contorno, { borderColor: cores.bordaCampo }]} />
        <IconeBotao Icone={ChevronLeft} rotulo="Mês de vencimento anterior" desabilitado={!mes} motivo={semMes} aoTocar={() => andar(-1)} />
        <EscolhaSuspensa rotulo="Mês de vencimento" semBusca valor={valor} aoMudar={escolher}
          opcoes={[
            // Antes dos meses: no PC a lista rola, e no fim dela estas três não seriam vistas.
            { valor: TODOS_OS_MESES, rotulo: 'Todos os meses' },
            { valor: PROXIMOS_7_DIAS, rotulo: 'Próximos 7 dias' },
            { valor: ESCOLHER_PERIODO, rotulo: 'Escolher período' },
            ...mesesDoFiltro(hoje, mes),
          ]}
          gatilho={({ abrir, aberta }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Mês de vencimento: ${texto}. Escolher.`} accessibilityState={{ expanded: aberta }}
              aria-haspopup="listbox" onPress={abrir} style={(e) => [estilos.nomeDoMes, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <Texto numberOfLines={1} accessibilityLiveRegion="polite" style={[estilos.rotulo, { fontFamily: fontes.semi }]}>{texto}</Texto>
              <ChevronDown size={16} color={cores.textoSuave} strokeWidth={2} />
            </Pressable>
          )} />
        <IconeBotao Icone={ChevronRight} rotulo="Mês de vencimento seguinte" desabilitado={!mes} motivo={semMes} aoTocar={() => andar(1)} />
      </View>
      {aoLado}
      {mes !== atual ? <Botao rotulo="Voltar para este mês" tipo="fantasma" tamanho="pequeno" aoTocar={() => aoMudar(comOVencimento(filtros, { mes: atual }))} /> : null}
      {periodo ? (
        <Folha visivel titulo="Período de vencimento" aoFechar={() => setPeriodo(null)}
          rodape={<>
            <Botao rotulo="Cancelar" tipo="secundario" aoTocar={() => setPeriodo(null)} />
            <Botao rotulo="Ver o período" desabilitado={!temPeriodo(periodo)} motivo="Preencha uma das datas."
              aoTocar={() => { setPeriodo(null); depoisDeFecharAsFolhas(() => aoMudar(comOVencimento(filtros, { periodo }))); }} />
          </>}>
          <CamposDePeriodo rotulo="Vencimento entre" valor={periodo ?? SEM_PERIODO} aoMudar={setPeriodo} />
        </Folha>
      ) : null}
    </>
  );
}

/** "Exportar CSV" da linha dos filtros: a dica diz que sai só o que está filtrado. `total` nulo = a lista ainda não chegou. */
export function ExportarCobrancas({ total, soIcone, exportando, aoTocar }: { total: number | null; soIcone: boolean; exportando: boolean; aoTocar: () => void }) {
  const envolve = useRef<View>(null);
  const vazia = total === 0;
  const dica = useDicaDePassar(!soIcone && !vazia);
  const texto = `Exporta só o que está filtrado${total ? `: ${inteiroComMilhar(total)} ${total === 1 ? 'cobrança' : 'cobranças'}` : ''}.`;
  const motivo = vazia ? 'Nenhuma cobrança neste filtro para exportar.' : undefined;
  const nome = 'Exportar CSV das cobranças filtradas';
  if (soIcone) return <IconeBotao Icone={Download} moldura rotulo={nome} desabilitado={vazia || exportando} motivo={motivo ?? 'Exportando…'} dica={texto} aoTocar={aoTocar} />;
  return (
    <DicaDoBotao rotulo={nome} motivo={motivo}>
      {(noBotao) => (
        <View ref={envolve} onPointerEnter={(e) => { if (e.nativeEvent.pointerType === 'mouse') dica.entrar(); }} onPointerLeave={dica.sair}
          onFocus={dica.focar} onBlur={dica.desfocar}>
          <Botao rotulo="Exportar CSV" rotuloAcessivel={nome} tipo="secundario" Icone={Download} carregando={exportando} desabilitado={vazia} motivo={noBotao} aoTocar={aoTocar} />
          {dica.aberta ? <DicaEscura ancora={envolve} texto={texto} alinhar="centro" aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
        </View>
      )}
    </DicaDoBotao>
  );
}

const estilos = StyleSheet.create({
  // O alvo de cada segmento tem os 44 px da trilha; o desenho do escolhido fica 3 px para dentro.
  trilha: { flexDirection: 'row', height: ALVO_TOQUE, gap: 0, borderRadius: RAIO_CONTROLE },
  alvo: { height: ALVO_TOQUE, minHeight: ALVO_TOQUE, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 3, paddingVertical: 3, borderRadius: RAIO_CONTROLE },
  segmento: { height: ALVO_TOQUE - 6, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE - 2 },
  rotulo: { fontSize: 14 },
  contagem: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  numero: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
  mes: { flexDirection: 'row', alignItems: 'center', height: ALVO_TOQUE, borderRadius: RAIO_CONTROLE },
  mesCheio: { flexGrow: 1, justifyContent: 'space-between' },
  contorno: { borderWidth: 1, borderRadius: RAIO_CONTROLE },
  // Largura mínima do maior mês ("Fevereiro 2026", "Todos os meses"): as setas não andam debaixo do mouse.
  nomeDoMes: { minWidth: 148, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5), paddingHorizontal: espaco(0.5) },
});
