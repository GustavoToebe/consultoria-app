import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { plural } from '../../dominio/formatos';
import { ETAPAS_DA_IMPORTACAO, type EstadoDaEtapa, type NumeroDaEtapa, type SituacaoDaEtapa } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/** Chave de rolagem da seção: a trilha das etapas rola até ela (`useRolagem().rolarAte`). */
export const chaveDaEtapa = (n: NumeroDaEtapa) => `etapa-${n}`;

/** Selo do estado da etapa: Concluída verde com ✓, Atual na cor de ação, Pendente neutro. O texto diz o estado (nunca só a cor). */
export function SeloDaEtapa({ estado }: { estado: EstadoDaEtapa }) {
  const { cores } = useTema();
  if (estado === 'concluida') return <Selo texto="Concluída" tipo="sucesso" Icone={Check} />;
  if (estado === 'atual') return <Selo texto="Atual" categoria={{ cor: cores.acao, fundo: cores.acaoSuave }} />;
  return <Selo texto="Pendente" pilula />;
}

/**
 * Uma etapa da importação como seção da página (10/12): o título "N · nome" (o mesmo da trilha), o selo do estado, as
 * pendências em âmbar e as ações no cabeçalho. Três desenhos:
 * - aberta: o `Cartao` com o conteúdo; a atual leva a borda de 2 px na cor de ação;
 * - recolhida (concluída): a faixa do título com a linha de `resumo` e "Ver"/"Editar", que abre o conteúdo; `sempre`
 *   (aviso, resultado do envio) fica à vista mesmo recolhida. Ao recolher sozinha com o foco perdido (o controle tocado
 *   sumiu com o conteúdo), o foco vai para o "Ver";
 * - apagada (futura, sem nada para fazer ainda): uma linha em `textoSuave` com o que a etapa libera, sem cartão.
 */
export function SecaoDaEtapa({ numero, situacao, apagada, resumo, rotuloDoVer = 'Ver', forcarAberta, sempre, acoes, selos, descricao, rotuloDasPendencias, children }: {
  numero: NumeroDaEtapa;
  situacao: SituacaoDaEtapa;
  /** Sem conteúdo ainda (etapa futura): só a linha do que ela libera. */
  apagada?: boolean;
  /** Linha da etapa concluída e recolhida ("1 arquivo lido: plano.pdf · …"). Sem ela a concluída fica aberta. */
  resumo?: ReactNode;
  rotuloDoVer?: 'Ver' | 'Editar';
  /** Abre o conteúdo mesmo concluída (o "Adicionar arquivos" da etapa 1). */
  forcarAberta?: boolean;
  sempre?: ReactNode;
  acoes?: ReactNode;
  /** Selos depois do estado e das pendências (o "×N" não; o que a etapa quiser dizer a mais). */
  selos?: ReactNode;
  descricao?: string;
  /** Texto do selo âmbar das pendências; padrão "N pendências". */
  rotuloDasPendencias?: (n: number) => string;
  children?: ReactNode;
}) {
  const { cores } = useTema();
  const [vendo, setVendo] = useState(false);
  const refVer = useRef<View>(null);
  const { titulo, linha } = ETAPAS_DA_IMPORTACAO[numero - 1];
  const nome = `${numero} · ${titulo}`;
  const recolhida = situacao.estado === 'concluida' && !!resumo && !vendo && !forcarAberta;

  // Recolheu sozinha (resposta do último termo, envio, leitura): o controle que tinha o foco sumiu; o foco não cai no começo da página.
  const antes = useRef(recolhida);
  useEffect(() => {
    const recolheuAgora = recolhida && !antes.current;
    antes.current = recolhida;
    if (!recolheuAgora || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const ativo = document.activeElement;
    if (!ativo || ativo === document.body) refVer.current?.focus();
  }, [recolhida]);

  if (apagada) {
    return (
      <AlvoDeRolagem chave={chaveDaEtapa(numero)}>
        <View style={[estilos.apagada, { borderColor: cores.divisor }]}>
          <View style={estilos.linhaDoTitulo}>
            <Texto variante="bloco" nivel={2} cor={cores.textoSuave} style={estilos.encolher}>{nome}</Texto>
            <SeloDaEtapa estado={situacao.estado} />
          </View>
          <Texto variante="suave">{linha}</Texto>
        </View>
      </AlvoDeRolagem>
    );
  }

  const pendencias = situacao.pendencias > 0 ? (
    <Selo texto={(rotuloDasPendencias ?? ((n: number) => plural(n, 'pendência', 'pendências')))(situacao.pendencias)} tipo="atencao" />
  ) : null;
  // Sem conteúdo para mostrar (só a linha), sem "Ver".
  const ver = situacao.estado === 'concluida' && resumo && !forcarAberta && children ? (
    <Botao ref={refVer} rotulo={vendo ? 'Recolher' : rotuloDoVer} rotuloAcessivel={`${vendo ? 'Recolher' : rotuloDoVer} a etapa ${nome}`}
      tipo="secundario" aoTocar={() => setVendo(!vendo)} />
  ) : null;
  return (
    <AlvoDeRolagem chave={chaveDaEtapa(numero)}>
      <Cartao
        titulo={nome}
        aoLadoDoTitulo={<View style={estilos.selos}><SeloDaEtapa estado={situacao.estado} />{pendencias}{selos}</View>}
        resumo={situacao.estado === 'concluida' ? resumo : undefined}
        descricao={recolhida ? undefined : descricao}
        acoes={ver || acoes ? <>{ver}{acoes}</> : undefined}
        style={situacao.estado === 'atual' ? { borderColor: cores.acao, borderWidth: 2 } : undefined}
      >
        {sempre}
        {recolhida ? null : children}
      </Cartao>
    </AlvoDeRolagem>
  );
}

const estilos = StyleSheet.create({
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  apagada: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2.5), gap: espaco(0.5) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  encolher: { flexShrink: 1 },
});
