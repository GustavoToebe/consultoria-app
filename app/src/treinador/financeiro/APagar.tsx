import { useFocusEffect } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Categoria, Contas, LancamentoResponse } from '../../api/financeiroTipos';
import { contasAPagar } from '../../api/rotas';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { centavosParaTela } from '../../dominio/formatos';
import { gruposAPagar, quandoVence, quantasContas, repeticaoParaTela, type GrupoDeVencimento } from '../../dominio/movimentacoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDoLancamento } from './FolhaDoLancamento';
import { FolhaMarcarComoPaga } from './FolhaMarcarComoPaga';
import { ResumoDeValores } from './ResumoDeValores';

/** As saídas que faltam pagar: atrasadas, de hoje, dos próximos 7 dias e depois. "Marcar como paga" confirma data, valor e conta. */
export function APagar({ podeAlterar, contas, categorias, aberto, aoAbrir, aoMudouAlgo }: {
  podeAlterar: boolean;
  contas: Contas | undefined;
  categorias: readonly Categoria[];
  aberto: LancamentoResponse | 'novo' | null;
  aoAbrir: (l: LancamentoResponse | null) => void;
  aoMudouAlgo: () => void;
}) {
  const lista = useCarregar('contas-a-pagar', () => contasAPagar());
  const { recarregar } = lista;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const [pagando, setPagando] = useState<LancamentoResponse | null>(null);
  const { cores } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const hoje = useHojeEmBrasilia();
  const dados = lista.dados;
  const aoMudar = () => { recarregar(); aoMudouAlgo(); };
  const corDoGrupo: Record<GrupoDeVencimento, string> = { atrasadas: cores.perigo, hoje: cores.atencao, proximos7: cores.textoSuave, depois: cores.textoSuave };
  const nomeDaConta = (id: string | null) => (id ? contas?.contas.find((c) => c.id === id)?.nome : null) ?? 'Sem conta';

  return (
    <View style={estilos.coluna}>
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && lista.carregando ? <Esqueleto /> : null}
      {dados ? (
        <ResumoDeValores partes={[
          { rotulo: 'Atrasadas', valorCentavos: dados.atrasadas.valorCentavos, tom: 'perigo', detalhe: quantasContas(dados.atrasadas.quantidade) },
          { rotulo: 'Vence hoje', valorCentavos: dados.hoje.valorCentavos, tom: 'atencao', detalhe: quantasContas(dados.hoje.quantidade) },
          { rotulo: 'Próximos 7 dias', valorCentavos: dados.proximos7.valorCentavos, detalhe: quantasContas(dados.proximos7.quantidade) },
        ]} />
      ) : null}
      {dados && dados.itens.length === 0 ? (
        <Vazio titulo="Nada a pagar" texto={podeAlterar ? 'Registre uma saída como “A pagar” e ela aparece aqui.' : 'As contas a pagar registradas pela equipe aparecem aqui.'} />
      ) : null}
      {dados && dados.itens.length > 0 ? (
        <Cartao>
          {gruposAPagar(dados.itens, hoje).map((g) => (
            <View key={g.grupo} style={estilos.grupo}>
              <Texto variante="rotulo" cor={corDoGrupo[g.grupo]} accessibilityRole="header" aria-level={2}>{g.titulo}</Texto>
              <View role="list" aria-label={g.titulo}>
                {g.itens.map((l) => {
                  const vence = quandoVence(l.data, hoje);
                  const detalhe = [l.categoria, nomeDaConta(l.contaId), repeticaoParaTela(l)].filter(Boolean).join(' · ');
                  return (
                    <View key={l.id} role="listitem" style={[estilos.linha, { borderColor: cores.divisor }]}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${l.descricao}, ${centavosParaTela(l.valorCentavos)}, ${vence.texto}`} onPress={() => aoAbrir(l)}
                        style={(e) => [estilos.toque, celular ? estilos.toqueNoCelular : null, sobre(e) ? { backgroundColor: cores.sobre } : null]}>
                        <View style={estilos.textos}>
                          <Texto variante="bloco" numberOfLines={2}>{l.descricao}</Texto>
                          <Texto variante="pequeno">{detalhe}</Texto>
                          {/* No celular o vencimento desce: ao lado, ele esmagaria o nome. */}
                          {celular ? <Texto variante="pequeno" cor={corDoGrupo[vence.grupo]}>{vence.texto}</Texto> : null}
                        </View>
                        {celular ? null : <Texto variante="pequeno" cor={corDoGrupo[vence.grupo]}>{vence.texto}</Texto>}
                        <Texto numerico>{centavosParaTela(l.valorCentavos)}</Texto>
                      </Pressable>
                      {podeAlterar ? (
                        <View style={estilos.acao}>
                          <Botao rotulo="Marcar como paga" rotuloAcessivel={`Marcar como paga: ${l.descricao}`} tipo="secundario" tamanho="pequeno" Icone={Check} aoTocar={() => setPagando(l)} />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </Cartao>
      ) : null}
      {pagando ? <FolhaMarcarComoPaga key={pagando.id} lancamento={pagando} contas={contas} aoMudar={aoMudar} aoFechar={() => setPagando(null)} /> : null}
      {aberto ? (
        <FolhaDoLancamento key={aberto === 'novo' ? 'novo' : aberto.id} lancamento={aberto === 'novo' ? null : aberto} podeAlterar={podeAlterar} contas={contas}
          categorias={categorias} aoFechar={() => aoAbrir(null)} aoMudar={aoMudar} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  grupo: { gap: espaco(0.5), marginBottom: espaco(1.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), borderBottomWidth: 1, paddingVertical: espaco(0.5) },
  toque: { flex: 1, minWidth: 260, minHeight: ALVO_TOQUE + espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingVertical: espaco(0.75) },
  acao: { alignSelf: 'center' },
  toqueNoCelular: { flexBasis: '100%', gap: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
});
