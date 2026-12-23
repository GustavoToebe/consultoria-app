import { Flag } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { MudancaDaAtualizacao } from '../../dominio/mudancasDaAtualizacao';
import { textoDosPontos, type PontoDeAtencao } from '../../dominio/pontosDeAtencao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { CamadaDaSerie } from '../../ui/CamadaDaSerie';
import { LinkTexto } from '../../ui/LinkTexto';
import { LARGURA_DA_FAIXA_DA_SERIE } from '../../ui/pinturaDaSerie';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';

/** Onde o treinador ajusta as regras (a rota leva às Configurações quando a tela tem as duas colunas). */
export const CAMINHO_DAS_REGRAS = '/treinador/regras-de-atencao';

/**
 * "Pontos de atenção" da revisão (`docs/planos/atualizacoes-pontos-de-atencao.md`): o grupo no topo do "O que mudou", um
 * fato por linha. A linha é o texto canônico do ponto (`textoDoPonto`, o mesmo do chip da lista): o rótulo e, na mesma linha,
 * o valor em negrito na cor de atenção (a cor só se passa 4,5:1 sobre o fundo, `superficiePintada`); embaixo, em tom suave,
 * a regra gravada no envio e o link "Ajustar regra" (abre a tela já no cartão daquela regra, `?regra=`). Superfície pintada de `atencao`, borda neutra, barrinha à esquerda e a
 * bandeira em cada linha; sem pontos, nada aparece.
 */
export function PontosDeAtencao({ pontos }: { pontos: readonly PontoDeAtencao[] }) {
  const { cores, variante, bordas } = useTema();
  const titulo = textoDosPontos(pontos.length);
  if (!titulo) return null;
  const pintura = superficiePintada(cores.atencao, cores.superficie, variante, cores);
  return (
    <View testID="pontos-de-atencao" style={[estilos.grupo, fundoPintado(pintura)]}>
      <Texto variante="rotulo" nivel={3} cor={cores.texto}>{titulo}</Texto>
      <View role="list" aria-label="Pontos de atenção" style={estilos.lista}>
        {pontos.map((p) => (
          <View key={p.id} role="listitem" testID="ponto-de-atencao" style={estilos.item}>
            <View style={estilos.linha}>
              <Flag size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden style={estilos.bandeira} />
              <Texto cor={cores.texto} style={estilos.texto}>
                {p.valor === null ? p.rotulo : <>{p.rotulo}: <Texto cor={pintura.texto} style={estilos.valor}>{p.valor}</Texto></>}
              </Texto>
            </View>
            <View style={estilos.detalhe}>
              {p.itens ? <Texto variante="pequeno" cor={cores.texto}>{p.itens}</Texto> : null}
              <View style={estilos.regra}>
                <Texto variante="pequeno">{`${p.regra} ·`}</Texto>
                <LinkTexto href={`${CAMINHO_DAS_REGRAS}?regra=${p.tipo}`} texto="Ajustar regra" />
              </View>
            </View>
          </View>
        ))}
      </View>
      <CamadaDaSerie pintura={{ pintada: null, faixa: cores.atencao, borda: cores.divisor, larguraDaBorda: bordas.bloco }} ativa={false} raio={0} semBorda />
    </View>
  );
}

/** "82,0 kg → 80,0 kg", com a seta suave; o leitor de tela ouve "para" no lugar da seta. A do "O que mudou". */
export function AnteriorParaAtual({ mudanca: m }: { mudanca: MudancaDaAtualizacao }) {
  const { cores } = useTema();
  // Sem anterior (pergunta de itens que a atualização anterior não tinha): só o fato de agora, sem seta.
  if (m.anterior === null) return <Texto cor={cores.texto}>{m.atual}</Texto>;
  return (
    <Texto cor={cores.texto} numerico>
      {m.anterior}
      <Texto variante="suave" aria-hidden>{'  →  '}</Texto>
      <Texto style={estilos.soParaLeitor}>{' para '}</Texto>
      {m.atual}
    </Texto>
  );
}

/** Recuo do texto: o respiro da caixa mais a barrinha; o "O que mudou" abaixo usa o mesmo, para as bordas se alinharem. */
export const RECUO_DOS_PONTOS = espaco(1.5) + LARGURA_DA_FAIXA_DA_SERIE;
/**
 * Coluna do rótulo do "O que mudou", pela faixa da área (4.10, não a janela). Da faixa normal para cima, larga o bastante
 * para os valores se alinharem nos rótulos comuns; na compacta (celular, tablet), 140, para "82,0 kg → 80,0 kg" caber ao lado.
 */
export function useRotuloDaLinha() {
  return { minWidth: useFaixaDaTela() === 'compacta' ? 140 : 180, flexShrink: 1 } as const;
}

const BANDEIRA = 16;
const estilos = StyleSheet.create({
  grupo: { padding: espaco(1.5), paddingLeft: RECUO_DOS_PONTOS, gap: espaco(1) },
  lista: { gap: espaco(1.5) },
  item: { gap: espaco(0.25) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  bandeira: { marginTop: 3 },
  texto: { flexShrink: 1 },
  // Os números na fonte do app, com algarismos tabulares (não a mono).
  valor: { fontFamily: fontes.negrito, fontVariant: ['tabular-nums'] },
  regra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(0.5) },
  detalhe: { paddingLeft: BANDEIRA + espaco(0.75), gap: espaco(0.25) },
  // Só o leitor de tela ouve "para" no lugar da seta.
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
