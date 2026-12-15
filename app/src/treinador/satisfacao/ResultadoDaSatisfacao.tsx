import { Smile } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { PainelDaSatisfacao } from '../../api/satisfacao';
import { faixasDoNps, linhaDaTaxa, textoDaMedia, textoDaTaxa, textoDoNps } from '../../dominio/satisfacao';
import { plural } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { Vazio } from '../../ui/Estados';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** Faixas e médias lado a lado a partir desta largura medida (cada cartão com uns 340 px). */
const LARGURA_DOIS_CARTOES = 720;

/**
 * Os números do período (`GET /satisfacao/painel`): NPS, taxa de resposta e "Precisam de atenção" nos indicadores; as faixas
 * (promotores, neutros, detratores) e a média por área em dois cartões, lado a lado quando cabem. Número neutro; só a
 * contagem de atenção leva a cor (âmbar, com o texto do rótulo). Sem base, "—" (nunca 0). Sem resposta no período, o vazio
 * diz o porquê e a ação certa (`vazio`, montada pela tela).
 */
export function ResultadoDaSatisfacao({ painel, vazio }: {
  painel: PainelDaSatisfacao;
  vazio: { texto: string; acao?: { rotulo: string; aoTocar: () => void } };
}) {
  const { largura, aoMedir } = useFaixaDeLargura();
  if (painel.totalRespostas === 0) {
    // Num cartão da largura toda (sem faixa vazia, 14/12): solto no fundo, o texto centrado deixava as laterais vazias.
    return <Cartao><Vazio Icone={Smile} titulo="Sem respostas no período" texto={vazio.texto} acao={vazio.acao} /></Cartao>;
  }
  const lado = largura >= LARGURA_DOIS_CARTOES;
  const total = painel.totalRespostas;
  return (
    <View style={estilos.bloco}>
      <GradeDeIndicadores minimo={160}>
        <CartaoDeIndicador rotulo="NPS" valor={textoDoNps(painel.nps)} estado={painel.nps === null ? 'indisponivel' : 'valor'}
          motivo="Sem respostas" detalhe={plural(total, 'resposta', 'respostas')} />
        <CartaoDeIndicador rotulo="Taxa de resposta" valor={textoDaTaxa(painel.taxaDeResposta)}
          estado={painel.taxaDeResposta === null ? 'indisponivel' : 'valor'} motivo="Nenhum convite no período" detalhe={linhaDaTaxa(painel)} />
        <CartaoDeIndicador rotulo="Precisam de atenção" valor={String(painel.comAtencao)} tom="atencao"
          estado={painel.comAtencao === 0 ? 'zero' : 'valor'} detalhe="Nota de 0 a 6 ou problema relatado" />
      </GradeDeIndicadores>
      <View onLayout={aoMedir} style={[estilos.cartoes, lado ? estilos.lado : null]}>
        <View style={lado ? estilos.metade : null}>
          <Cartao style={lado ? estilos.esticado : undefined} titulo="Como as notas se dividem" descricao="NPS = % de promotores − % de detratores.">
            <View style={estilos.linhas}>
              {faixasDoNps(painel).map((f, i) => (
                <LinhaDeNumero key={f.chave} ultima={i === 2} nome={f.rotulo} valor={String(f.total)}
                  detalhe={`${Math.round((f.total * 100) / total)}% das respostas`} />
              ))}
            </View>
          </Cartao>
        </View>
        <View style={lado ? estilos.metade : null}>
          <Cartao style={lado ? estilos.esticado : undefined} titulo="Média por área" descricao="De 0 a 10. “Não se aplica” fica fora da conta.">
            {painel.areas.length === 0 ? <Texto variante="suave">Nenhuma área avaliada no período.</Texto> : (
              <View style={estilos.linhas}>
                {painel.areas.map((a, i) => (
                  <LinhaDeNumero key={a.codigo} ultima={i === painel.areas.length - 1} nome={a.nome} valor={textoDaMedia(a.media)}
                    detalhe={[plural(a.avaliacoes, 'avaliação', 'avaliações'), a.naoSeAplica ? `${a.naoSeAplica} “Não se aplica”` : null].filter(Boolean).join(' · ')} />
                ))}
              </View>
            )}
          </Cartao>
        </View>
      </View>
    </View>
  );
}

/** Nome (e detalhe) à esquerda, número à direita, fio entre as linhas; "—" em tom secundário. */
function LinhaDeNumero({ nome, valor, detalhe, ultima }: { nome: string; valor: string; detalhe: string; ultima: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.linha, ultima ? null : { borderBottomWidth: 1, borderBottomColor: cores.divisor }]}>
      <View style={estilos.textos}>
        <Texto>{nome}</Texto>
        <Texto variante="pequeno">{detalhe}</Texto>
      </View>
      <Texto variante="numero" numerico cor={valor === '—' ? cores.textoSuave : cores.texto}>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  cartoes: { gap: espaco(3) },
  // Lado a lado os dois cartões fecham na mesma linha (sem faixa vazia, 09/12): o mais curto cresce, com o vazio embaixo da lista.
  lado: { flexDirection: 'row', alignItems: 'stretch' },
  metade: { flex: 1, minWidth: 0 },
  esticado: { flexGrow: 1 },
  linhas: { marginVertical: -espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingVertical: espaco(1.5) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
});
