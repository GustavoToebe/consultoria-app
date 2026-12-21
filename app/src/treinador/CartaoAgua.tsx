import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { aguaDoAlunoParaTreinador, listarPlanos, metaDeAguaDoAluno, versaoPlano } from '../api/rotas';
import type { ConteudoDieta, MetaDeAguaDoTreinador } from '../api/tipos';
import { DIAS_DA_AGUA, resumoDaAgua, ultimosDiasDeAgua } from '../dominio/aguaDoDia';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { numeroParaTela, somarDias } from '../dominio/formatos';
import { barrasDaAgua } from '../dominio/graficoDaAgua';
import { metaQueVale } from '../dominio/preferenciaDeAgua';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';
import { GraficoDaAgua } from './GraficoDaAgua';
import { useCarregarDaFicha } from './cacheDaFicha';
import { FolhaMetaDeAgua } from './FolhaMetaDeAgua';

/**
 * Água na ficha (docs/planos/agua-do-aluno.md; 24/11): a linha "● Registrou 5 de 7 dias · média 1,5 L por dia · meta 3,0 L"
 * (a bolinha em azul-água, `identificacao.AGUA`, só para ver) e o gráfico dos últimos 7 dias (`GraficoDaAgua`, do mais
 * antigo a "Hoje"), com a "Água por dia" da dieta publicada em uso como linha da meta. Dia sem registro é coluna vazia,
 * nunca zero; nenhum registro na semana fica só na frase (sete colunas vazias não dizem nada, guia de 11/11, pág. 33). O
 * dia que chegou à meta leva o ✓ (27/11, pedido do Gustavo); o resto só mostra, sem frase de "não cumpriu". Quem renderiza
 * já checou `REGISTRO_LER` e `ALUNO_SENSIVEL_LER` (dado de dieta); a meta só vem com `DIETA_LER` (`comDieta`).
 *
 * Meta do treinador sem dieta (21/12, docs/planos/agua-meta-do-treinador-21-12.md): a meta da linha e do gráfico é a que vale
 * para o treinador ver (`metaQueVale`: dieta em uso, senão a do cadastro; a meta própria do aluno não chega aqui), a frase
 * embaixo diz de onde ela vem e, com `DIETA_ALTERAR`, "Definir meta"/"Alterar meta" abre a `FolhaMetaDeAgua`.
 */
/** A chave e a busca do cartão (as mesmas do pré-carregamento da ficha, `preCarregarDaFicha`). */
export function consultaDaAgua(alunoId: string, comDieta: boolean) {
  const hoje = hojeDoCiclo();
  return {
    hoje,
    chave: `agua:${alunoId}:${hoje}:${comDieta}`,
    buscar: async () => {
      const [registros, meta, cadastro] = await Promise.all([
        aguaDoAlunoParaTreinador(alunoId, somarDias(hoje, -(DIAS_DA_AGUA - 1)), hoje),
        comDieta ? metaDaDietaEmUso(alunoId) : Promise.resolve(undefined),
        comDieta ? metaDeAguaDoAluno(alunoId) : Promise.resolve(undefined),
      ]);
      return { dias: ultimosDiasDeAgua(registros, hoje), meta, cadastro };
    },
  };
}

export function CartaoAgua({ alunoId, comDieta, esticar = true }: {
  alunoId: string; comDieta: boolean;
  /** Cresce até a base de quem o contém (a linha das contagens, ou o fim de uma pilha da ficha); `false` no meio de uma pilha. */
  esticar?: boolean;
}) {
  const { identificacao } = useTema();
  const { pode } = useSessao();
  const consulta = consultaDaAgua(alunoId, comDieta);
  const hoje = consulta.hoje;
  const { dados, erro, recarregar, definir } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  const [definindo, setDefinindo] = useState(false);
  const dietaLitros = dados && typeof dados.meta === 'number' ? dados.meta : null;
  const cadastroMl = dados?.cadastro?.metaMl ?? null;
  const vale = metaQueVale(dietaLitros, cadastroMl, null);
  const meta = vale === null ? null : vale.ml / 1000;
  const semRegistro = !!dados && dados.dias.every((d) => d.aguaMl === null);
  // Só diz de onde vem a meta; nunca "não cumpriu" (sem marcação não é meta perdida).
  const notaDaMeta = !dados || !comDieta ? null
    : vale?.fonte === 'DIETA' ? `Vem da dieta atual.${cadastroMl === null ? '' : ` A sua, de ${numeroParaTela(cadastroMl / 1000, 1)} L, vale quando a dieta não tiver.`}`
      : vale?.fonte === 'CADASTRO' ? 'Definida por você.'
        : 'Sem meta do treinador: vale a do aluno, se ele definiu uma.';
  const grafico = dados && !semRegistro ? barrasDaAgua(dados.dias, hoje, meta) : null;
  const podeDefinir = comDieta && pode('DIETA_ALTERAR') && !!dados?.cadastro;
  return (
    <Cartao titulo="Água" descricao="O que o aluno marcou nos últimos 7 dias, em copos de 250 ml." style={esticar ? estilos.esticar : undefined}
      acoes={podeDefinir ? (
        <Botao rotulo={cadastroMl === null ? 'Definir meta' : 'Alterar meta'} rotuloAcessivel={cadastroMl === null ? 'Definir meta de água' : 'Alterar meta de água'}
          tipo="secundario" tamanho="pequeno" aoTocar={() => setDefinindo(true)} />
      ) : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {dados ? (
        <>
          <View style={estilos.resumo}>
            {semRegistro ? null : <View aria-hidden style={[estilos.bolinha, { backgroundColor: identificacao.AGUA.cor }]} />}
            <Texto style={estilos.frase}>{resumoDaAgua(dados.dias, meta)}</Texto>
          </View>
          {notaDaMeta ? <Texto variante="suave">{notaDaMeta}</Texto> : null}
          {grafico ? <GraficoDaAgua grafico={grafico} /> : null}
        </>
      ) : null}
      {definindo && dados?.cadastro ? (
        <FolhaMetaDeAgua alunoId={alunoId} atual={dados.cadastro} dietaLitros={dietaLitros} aoFechar={() => setDefinindo(false)}
          aoMudar={(cadastro: MetaDeAguaDoTreinador) => { setDefinindo(false); definir({ ...dados, cadastro }); }} />
      ) : null}
    </Cartao>
  );
}

/**
 * "Água por dia" da dieta publicada em uso (a ativa): o número, `null` quando a dieta não tem a água e `'sem-dieta'`
 * quando não há dieta publicada em uso (a tela explica cada caso de um jeito).
 */
async function metaDaDietaEmUso(alunoId: string): Promise<number | null | 'sem-dieta'> {
  const planos = await listarPlanos('dieta', alunoId);
  const ativa = planos.find((p) => p.ativo && p.versaoPublicada > 0);
  if (!ativa) return 'sem-dieta';
  const versao = await versaoPlano<ConteudoDieta>('dieta', ativa.id, ativa.versaoPublicada);
  return versao.conteudo.aguaLitros ?? null;
}

const estilos = StyleSheet.create({
  // Na linha das contagens os dois cartões têm a mesma altura (a ficha estica a linha).
  esticar: { flexGrow: 1 },
  // Bolinha na altura da primeira linha (corpo 15/21), para a frase que quebra em 390 px.
  resumo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  bolinha: { width: 10, height: 10, borderRadius: 5, marginTop: 5.5 },
  frase: { flexShrink: 1 },
});
