import { Ellipsis, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import { definir, TEXTO_LIVRE_MAXIMO, textoAceito, type ConfigPdf, type ValoresPdf } from '../../../dominio/configuracaoPdf';
import { OPCOES_DO_PDF } from '../../../dominio/editorDoPdf';
import { linhasDasSecoes, mostrarSecao, moverSecao, type DocumentoDoPdf, type LinhaDaSecao } from '../../../dominio/secoesDoPdf';
import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../../tema/tokens';
import { AlcaDeArraste, ItemArrastavel, useArrasteDaLista } from '../../../ui/ArrasteDaLista';
import { Botao } from '../../../ui/Botao';
import { CampoQueCresce } from '../../../ui/CampoQueCresce';
import { Escolha } from '../../../ui/Escolha';
import { IconeBotao } from '../../../ui/IconeBotao';
import { LinhaDeConfiguracao } from '../../../ui/LinhaDeConfiguracao';
import { Texto } from '../../../ui/Texto';
import { acoesDeMover } from '../../acoesDeMover';
import { FolhaDeAcoes } from '../../FolhaDeAcoes';
import { Linhas } from './Linhas';
import { ajudaDoTexto } from './OpcoesDoRodape';

interface Props {
  documento: DocumentoDoPdf;
  config: ConfigPdf;
  valores: ValoresPdf;
  aoMudar: (config: ConfigPdf) => void;
  /** "Voltar ao padrão" (só com algo mudado): a tela mostra o Desfazer. */
  aoRestaurar: (() => void) | null;
}

/**
 * Um documento no painel (D17, D18): a lista das seções, que se arrasta (ou se move pelo ⋯ e pelo teclado) e se esconde no
 * interruptor, o texto livre e o que só ele tem. O conteúdo principal não se esconde e diz isso no lugar do interruptor.
 */
export function SecoesDoDocumento({ documento, config, valores, aoMudar, aoRestaurar }: Props) {
  const { cores } = useTema();
  const [menu, setMenu] = useState<number | null>(null);
  const linhas = linhasDasSecoes(documento, valores);
  const mover = (de: number, para: number) => aoMudar(moverSecao(config, documento, valores, de, para));
  const arraste = useArrasteDaLista({ total: linhas.length, aoSoltar: mover, folga: 0 });
  const { textoLivre } = valores[documento];
  return (
    <View style={estilos.corpo}>
      <View>
        <Texto variante="pequeno">Arraste para mudar a ordem no PDF. Seção sem conteúdo não sai.</Texto>
        <View role="list" aria-label="Seções do documento">
          {linhas.map((s, i) => (
            <ItemArrastavel key={s.id} arraste={arraste} indice={i} style={[{ backgroundColor: cores.superficie }, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              <View role="listitem" style={estilos.linha}>
                <AlcaDeArraste arraste={arraste} indice={i} rotulo={`Reordenar ${s.nome}`} />
                <View style={estilos.textos}>
                  <Texto cor={s.visivel ? cores.texto : cores.textoSuave} style={estilos.nome}>{s.nome}</Texto>
                  <Detalhe secao={s} />
                </View>
                {s.fixa ? null : (
                  <Switch checked={s.visivel} onCheckedChange={(v) => aoMudar(mostrarSecao(config, documento, valores, s.id, v))} accessibilityLabel={`Mostrar ${s.nome}`} />
                )}
                <IconeBotao Icone={Ellipsis} rotulo={`Mover ${s.nome}`} aoTocar={() => setMenu(i)} />
              </View>
            </ItemArrastavel>
          ))}
        </View>
      </View>
      <CampoQueCresce rotulo="Texto livre" valor={textoLivre} linhas={3} maximoDeLinhas={10} maxLength={TEXTO_LIVRE_MAXIMO}
        placeholder="Um recado que sai em todos os PDFs deste tipo." ajuda={ajudaDoTexto(textoLivre, TEXTO_LIVRE_MAXIMO)}
        aoMudar={(t) => aoMudar(definir(config, documento, 'textoLivre', textoAceito(t, TEXTO_LIVRE_MAXIMO)))} />
      {documento === 'treino' ? (
        <Linhas>
          <LinhaDeConfiguracao nome="Tabela da semana" descricao="Os dias e as sessões, no começo das sessões de treino." forma="interruptor">
            <Switch checked={valores.treino.tabelaDaSemana} onCheckedChange={(v) => aoMudar(definir(config, 'treino', 'tabelaDaSemana', v))} accessibilityLabel="Tabela da semana" />
          </LinhaDeConfiguracao>
          <LinhaDeConfiguracao nome="Nova página por sessão" descricao="Cada sessão começa numa folha." forma="interruptor">
            <Switch checked={valores.treino.paginaPorSessao} onCheckedChange={(v) => aoMudar(definir(config, 'treino', 'paginaPorSessao', v))} accessibilityLabel="Nova página por sessão" />
          </LinhaDeConfiguracao>
        </Linhas>
      ) : null}
      {documento === 'dieta' ? (
        <LinhaDeConfiguracao nome="Forma padrão" descricao="A que já vem marcada para quem ainda não escolheu outra ao gerar. O detalhado traz as opções das refeições e a lista de compras." forma="grade">
          <Escolha descricao="Forma padrão" segmentosIguais opcoes={[...OPCOES_DO_PDF.formaDaDieta]} valor={valores.dieta.formaPadrao} aoMudar={(v) => aoMudar(definir(config, 'dieta', 'formaPadrao', v))} />
        </LinhaDeConfiguracao>
      ) : null}
      {aoRestaurar ? <View style={estilos.acao}><Botao rotulo="Voltar ao padrão" tipo="secundario" tamanho="pequeno" Icone={RotateCcw} aoTocar={aoRestaurar} /></View> : null}
      {menu !== null && linhas[menu] ? (
        <FolhaDeAcoes titulo={linhas[menu].nome} aoFechar={() => setMenu(null)}
          acoes={acoesDeMover({ nome: linhas[menu].nome, posicao: menu, total: linhas.length, nomes: linhas.map((s) => s.nome), aoMover: (d) => mover(menu, menu + d), aoMoverPara: (para) => arraste.moverPara(menu, para) })} />
      ) : null}
    </View>
  );
}

/** O que a seção traz e, na que não se esconde, por quê; na escondida, que ela não sai. */
function Detalhe({ secao }: { secao: LinhaDaSecao }) {
  const partes = [secao.visivel ? secao.detalhe : 'Não sai no PDF.', secao.fixa ? `${secao.fixa}.` : undefined].filter(Boolean);
  return partes.length ? <Texto variante="pequeno">{partes.join(' ')}</Texto> : null;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE + espaco(1), paddingVertical: espaco(0.5) },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.medio },
  acao: { flexDirection: 'row' },
});
