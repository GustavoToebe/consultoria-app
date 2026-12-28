import { router } from 'expo-router';
import { Check, Play, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { cardiosPorFazer } from '../../dominio/cardioDoAluno';
import { semanaDoCardio } from '../../dominio/evolucaoDoCardio';
import { hojeIso } from '../../dominio/formatos';
import { useAluno } from '../../offline/AlunoProvider';
import { espaco, fontes, LARGURA_EDITOR } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useFaixaDaTela } from '../../ui/Tela';
import { sessaoDeHoje } from '../mobilidade/useTreinoDeHoje';
import { ehExercicioDeCardio } from '../serieDoAluno';
import { TelaDoAluno } from '../TelaDoAluno';
import { alvoNovo, CAMINHO_REGISTRAR, rotuloDoTipo } from './alvoDoCardio';
import { CartaoEvolucaoDoCardio } from './CartaoEvolucaoDoCardio';
import { ALTURA_DO_BOTAO } from './EtapaDaJanela';
import { TempoDaFaixa } from './FaixaCardioEmAndamento';
import { QuadroDoCardio } from './IconeDoCardio';
import { BarrasDaSemana, NumerosDaSemana } from './SemanaDoCardio';
import { UltimosCardios } from './UltimosCardios';
import { useAcoesDoCardio } from './useAcoesDoCardio';

/**
 * A casa do cardio: o que fazer agora (continuar, o do treino de hoje ou outro), a semana e os últimos. Um botão cheio só: o do
 * que está em cima. Computador em duas colunas, na mesma ordem de leitura do celular.
 */
export function TelaDoCardio() {
  return <TelaDoAluno bordas={['top']}><Conteudo /></TelaDoAluno>;
}

function Conteudo() {
  const { pacote, cardios, registroDe, carregando, online } = useAluno();
  const duasColunas = useFaixaDaTela() !== 'compacta';
  const [evolucao, setEvolucao] = useState(false);
  const acoes = useAcoesDoCardio();
  const { andamento } = acoes;
  const hoje = hojeEmBrasilia();
  // O dia do treino é o do aparelho, como no cartão "Hoje" e na tela do dia.
  const diaDoTreino = hojeIso();
  const treino = pacote?.pacote.treino ?? null;
  const pedidos = treino ? cardiosPorFazer(sessaoDeHoje(treino, diaDoTreino), {
    feita: (uid) => !!registroDe(treino.versaoId, uid, diaDoTreino)?.concluida || (andamento?.serieUid === uid && andamento.data === diaDoTreino),
    ehCardio: ehExercicioDeCardio, tipos: pacote?.pacote.tiposDeCardio,
  }) : [];
  const semana = semanaDoCardio(cardios, hoje);
  const semNadaAntes = !andamento && !pedidos.length;

  const agora = (
    <View style={[estilos.coluna, duasColunas && estilos.metade]}>
      {!pacote && carregando ? <Esqueleto texto="Carregando seu cardio" cartoes={1} /> : null}
      {andamento ? (
        <Cartao>
          <View style={estilos.linha}>
            <QuadroDoCardio tipo={andamento.tipo} />
            <View style={estilos.textos}>
              <Texto variante="suave">Cardio em andamento</Texto>
              <Texto nivel={2} style={estilos.nome}>{rotuloDoTipo(andamento.tipo)}</Texto>
              <TempoDaFaixa andamento={andamento} />
            </View>
          </View>
          <Botao rotulo="Continuar" rotuloAcessivel={`Continuar cardio: ${rotuloDoTipo(andamento.tipo)}`} tipo="acaoCheia" cheio Icone={Play} style={estilos.botao} aoTocar={acoes.abrir} />
        </Cartao>
      ) : null}
      {pedidos.length ? (
        <Cartao>
          <Texto variante="suave" nivel={2}>Do treino de hoje</Texto>
          {pedidos.map((p, i) => (
            <View key={p.serieUid} style={estilos.pedido}>
              <View style={estilos.linha}>
                <QuadroDoCardio tipo={p.tipo} />
                {/* Quebra entre as partes, nunca antes da unidade. */}
                <Texto numerico style={[estilos.nome, estilos.textos]}>{p.texto.split(' · ').map((parte, n) => (n ? parte.replaceAll(' ', '\u00a0') : parte)).join(' · ')}</Texto>
              </View>
              <Botao rotulo="Começar" rotuloAcessivel={`Começar ${p.texto}`} tipo={i || andamento ? 'secundario' : 'acaoCheia'} cheio Icone={Play} style={estilos.botao}
                aoTocar={() => acoes.comecar({
                  data: diaDoTreino, tipo: p.tipo, cardio: p.cardio,
                  planoVersaoId: treino!.versaoId, sessaoUid: p.sessaoUid, exercicioUid: p.exercicioUid, serieUid: p.serieUid, exercicioId: p.exercicioId,
                })} />
            </View>
          ))}
        </Cartao>
      ) : null}
      <View style={estilos.lado}>
        {/* Um cardio por vez: com um correndo, só dá para digitar outro. */}
        {andamento ? null : <Botao rotulo="Outro cardio" tipo={semNadaAntes ? 'acaoCheia' : 'secundario'} cheio Icone={Plus} style={[estilos.botao, estilos.metade]} aoTocar={() => router.push(CAMINHO_REGISTRAR)} />}
        <Botao rotulo="Já fiz" rotuloAcessivel="Já fiz: digitar um cardio" tipo="secundario" cheio Icone={Check} style={[estilos.botao, estilos.metade]} aoTocar={() => acoes.registrar(alvoNovo(hoje))} />
      </View>
      {semana ? <Cartao><NumerosDaSemana semana={semana} /><BarrasDaSemana semana={semana} /></Cartao> : null}
    </View>
  );

  return (
    <>
      <Cabecalho titulo="Cardio" voltar="/aluno" />
      {online ? null : <Texto variante="suave">Sem internet: aparecem só os cardios guardados neste aparelho.</Texto>}
      <View style={duasColunas ? estilos.colunas : estilos.coluna}>
        {agora}
        <View style={duasColunas && estilos.metade}><UltimosCardios registrar={acoes.registrar} aoVerEvolucao={() => setEvolucao(true)} /></View>
      </View>
      <Folha visivel={evolucao} titulo="Evolução do cardio" largura={LARGURA_EDITOR} telaCheiaNoCelular aoFechar={() => setEvolucao(false)}>
        <CartaoEvolucaoDoCardio naFolha />
      </Folha>
      {acoes.pecas}
    </>
  );
}

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { gap: espaco(2) },
  metade: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.negrito, fontSize: 18, lineHeight: 24 },
  pedido: { gap: espaco(1.5) },
  lado: { flexDirection: 'row', gap: espaco(1) },
  botao: { minHeight: ALTURA_DO_BOTAO },
});
