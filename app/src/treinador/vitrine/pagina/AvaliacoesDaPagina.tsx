import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { avaliacoesDaEquipe, escolherAvaliacoes, type AvaliacaoDaEquipe } from '../../../api/paginaDaConsultoria';
import { escolhidasPrimeiro, moverNaLista, notaEmTexto } from '../../../dominio/paginaDaConsultoria';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { Estrelas } from '../../../ui/Estrelas';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { BotoesDeMover } from './BotoesDeMover';

/** Quais textos aparecem e em que ordem, gravado na hora. A nota de todas conta na média: escolher só vale para o texto. */
export function AvaliacoesDaPagina({ podeAlterar }: { podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const carga = useCarregar('avaliacoes-da-pagina', avaliacoesDaEquipe);
  const [salvando, setSalvando] = useState(false);
  const { dados } = carga;
  const { escolhidas, outras } = escolhidasPrimeiro(dados?.avaliacoes ?? []);

  const gravar = (novas: AvaliacaoDaEquipe[], pronto: string) => {
    if (!dados) return;
    const ids = new Set(novas.map((a) => a.id));
    // Aparece na hora; a leitura de novo confere a versão de cada texto.
    carga.definir({ ...dados, avaliacoes: [
      ...novas.map((a) => ({ ...a, escolhida: true })),
      ...[...escolhidas, ...outras].filter((a) => !ids.has(a.id)).map((a) => ({ ...a, escolhida: false })),
    ] });
    setSalvando(true);
    escolherAvaliacoes(novas.map(({ id, atualizadaEm }) => ({ id, atualizadaEm })))
      .then(() => avisar(pronto, 'sucesso'), (e: unknown) => {
        const mudou = codigoApi(e) === 'AVALIACAO_MUDOU';
        avisar(mudou ? 'Um aluno mudou ou retirou a avaliação. Recarregamos para você ler de novo.' : textoDoErro(e), mudou ? 'neutro' : 'perigo');
      })
      .finally(() => { setSalvando(false); carga.recarregar(); });
  };

  const linha = (a: AvaliacaoDaEquipe, indice: number) => (
    <View key={a.id} role="listitem" style={[estilos.item, { borderColor: cores.divisor }]}>
      <View style={estilos.topo}>
        <View style={estilos.quem}>
          <Estrelas nota={a.nota} />
          <Texto variante="pequeno">{a.nome}</Texto>
        </View>
        {podeAlterar ? (
          <View style={estilos.acoes}>
            {a.escolhida ? (
              <>
                <BotoesDeMover nome={`avaliação de ${a.nome}`} indice={indice} total={escolhidas.length} ocupado={salvando}
                  aoMover={(sentido) => gravar(moverNaLista(escolhidas, indice, sentido), 'Ordem salva.')} />
                <Botao rotulo="Tirar" rotuloAcessivel={`Tirar da página a avaliação de ${a.nome}`} tipo="secundario" tamanho="pequeno" desabilitado={salvando}
                  aoTocar={() => gravar(escolhidas.filter((x) => x.id !== a.id), 'Texto fora da página.')} />
              </>
            ) : (
              <Botao rotulo="Mostrar" rotuloAcessivel={`Mostrar na página a avaliação de ${a.nome}`} tipo="secundario" tamanho="pequeno" desabilitado={salvando}
                aoTocar={() => gravar([...escolhidas, a], 'Texto na página.')} />
            )}
          </View>
        ) : null}
      </View>
      <Texto>{a.texto}</Texto>
    </View>
  );

  return (
    <Cartao titulo="Avaliações dos alunos">
      {dados?.notas ? <Texto variante="rotulo">{notaEmTexto(dados.notas)}</Texto> : null}
      <Texto variante="suave">
        A nota de quem permitiu entra sempre na média.{podeAlterar ? ' Você escolhe só quais textos aparecem e a ordem. Cada mudança vale na hora.' : ''}
      </Texto>
      {carga.erro && !dados ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
      {!dados && carga.carregando ? <Esqueleto texto="Carregando as avaliações" /> : null}
      {dados && dados.avaliacoes.length === 0 ? (
        <Texto>Nenhum aluno escreveu uma avaliação para a página ainda. Ela aparece aqui quando o aluno avaliar em Conta, Página da consultoria.</Texto>
      ) : null}
      {escolhidas.length ? (
        <View style={estilos.grupo}>
          <Texto variante="subtitulo" nivel={3}>Na página, nesta ordem</Texto>
          <View role="list" style={estilos.grupo}>{escolhidas.map(linha)}</View>
        </View>
      ) : null}
      {outras.length ? (
        <View style={estilos.grupo}>
          <Texto variante="subtitulo" nivel={3}>Fora da página</Texto>
          <View role="list" style={estilos.grupo}>{outras.map(linha)}</View>
        </View>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  item: { gap: espaco(0.5), borderTopWidth: 1, paddingTop: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  quem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
