import { Download } from 'lucide-react-native';
import { useRef } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ScrollView } from 'react-native';

import type { ContagensDasCobrancas, MesComCobrancas } from '../../api/financeiroTipos';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
import { ATALHOS_DE_COBRANCAS, type AtalhoDeCobrancas } from '../../dominio/atalhosDeCobrancas';
import { escolhaDoVencimento } from '../../dominio/filtroPadraoDasCobrancas';
import { comOVencimento, type FiltrosDeCobrancas } from '../../dominio/filtrosDoFinanceiro';
import { inteiroComMilhar } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { DicaEscura, useDicaDePassar } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { FaixaRolavel } from '../../ui/FaixaRolavel';
import { IconeBotao } from '../../ui/IconeBotao';
import { coresDoSegmento } from '../../ui/selecao';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { Texto } from '../../ui/Texto';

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

const textoDaContagem = (n: number) => (n ? `${inteiroComMilhar(n)} ${n === 1 ? 'cobrança' : 'cobranças'}` : 'nenhuma cobrança');

/**
 * O mês de vencimento no topo (`ui/SeletorDeMes`): o mês, os próximos 7 dias, um período ou todos. Nunca vira chip nem conta no
 * "Filtros". `meses`: as quantidades com os outros filtros (nulo enquanto não chegam). `cheio` (celular): ocupa a linha.
 */
export function MesDasCobrancas({ filtros, hoje, meses, aoMudar, cheio }: {
  filtros: FiltrosDeCobrancas; hoje: string; meses: MesComCobrancas[] | null | undefined; aoMudar: (f: FiltrosDeCobrancas) => void; cheio?: boolean;
}) {
  return (
    <SeletorDeMes rotulo="Mês de vencimento" escolha={escolhaDoVencimento(filtros)} hoje={hoje} aoEscolher={(e) => aoMudar(comOVencimento(filtros, e))}
      contagem={{ meses, texto: textoDaContagem }} comProximos7Dias cheio={cheio} />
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
});
