import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  desativarAcessoEmLote, desativarEmLote, liberarAcessoEmLote, pausaAutomaticaEmLote, reativarAcessoEmLote, reativarEmLote,
  tagsEmLote, trocarQuestionarioEmLote, trocarResponsavelEmLote,
} from '../../api/rotas';
import {
  acoesPermitidas, aplicarEmFatias, avisoDoReativarAcesso, CAMPOS_VAZIOS, confirmacaoDa, explicacaoDaAcao, motivoParaNaoAplicar,
  opcoesDoQueAlterar, precisaConfirmar, QUESTIONARIO_PADRAO, resultadoNaTela, rotuloDoAplicar, somarResumos, textoDaParada,
  textoDoProgresso, textoDosSelecionados, type AcaoColetiva, type CamposDaManutencao, type ResumoDaManutencao,
} from '../../dominio/manutencaoColetiva';
import { TEXTO_GENERICO_DO_INATIVAR } from '../../dominio/saidaDoPlano';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { ConvitesEmLote } from '../convites/ConvitesEmLote';
import { CamposDaAcao } from './CamposDaAcao';

/**
 * Escolher (ação e campos) → confirmar (só o que tira ou substitui) → aplicando (fatias de 100, com o progresso) → pronto
 * (resumo somado e, se parou no meio, quanto ficou e "Tentar de novo" só com isso). "Gerar links de convite" troca a folha
 * pelo fluxo dos convites, que já existe.
 */
type Fase =
  | { tipo: 'escolher' }
  | { tipo: 'confirmar' }
  | { tipo: 'aplicando'; aplicando: number; total: number }
  | { tipo: 'pronto'; resumo: ResumoDaManutencao | null; aplicados: number; pendentes: string[]; motivo: string | null }
  | { tipo: 'convites' };

interface Props {
  /** Os marcados (fotografados ao abrir: a lista pode mudar por trás sem mudar o que será aplicado). */
  alunoIds: readonly string[];
  /** Abre já com a ação escolhida (o "Liberar acesso dos N importados" da importação). */
  acaoInicial?: AcaoColetiva;
  /** Fechou sem aplicar nada: quem chama mantém a seleção. */
  aoFechar: () => void;
  /** Fechou depois de aplicar algo (tudo ou parte): quem chama recarrega e sai da seleção. */
  aoConcluir: () => void;
}

/** A chamada da ação para uma fatia de até 100 ids, com os campos já escolhidos. */
function chamadaDa(acao: AcaoColetiva, c: CamposDaManutencao): (ids: string[]) => Promise<ResumoDaManutencao> {
  switch (acao) {
    case 'liberar': return liberarAcessoEmLote;
    case 'desativarAcesso': return desativarAcessoEmLote;
    case 'reativarAcesso': return reativarAcessoEmLote;
    case 'pausa': return (ids) => pausaAutomaticaEmLote(ids, c.pausa === 'NUNCA');
    case 'tags': return (ids) => tagsEmLote(ids, c.modoDasTags, c.tagIds);
    case 'responsavel': return (ids) => trocarResponsavelEmLote(ids, c.responsavelId ?? '');
    case 'questionario': return (ids) => trocarQuestionarioEmLote(ids, c.questionario === QUESTIONARIO_PADRAO ? null : c.questionario);
    case 'situacao': return c.situacao === 'REATIVAR' ? reativarEmLote : desativarEmLote;
    // Os convites têm o próprio fluxo (a folha troca para ele antes de chegar aqui).
    case 'convites': return () => Promise.reject(new Error('Os convites têm fluxo próprio.'));
  }
}

/**
 * Folha "Manutenção coletiva" da lista de Alunos (`docs/planos/manutencao-coletiva-alunos.md`): o seletor "O que alterar"
 * só traz o que o perfil pode fazer (`dominio/manutencaoColetiva.acoesPermitidas`), os campos da ação, a explicação e o
 * botão com verbo e quantos. A API aceita 100 por chamada: o app fatia, mostra "Aplicando 200 de 340" e para na primeira
 * fatia que falha sem repetir as que passaram. O resumo só traz contagens (nada de nome ou e-mail).
 */
export function ManutencaoColetiva({ alunoIds, acaoInicial, aoFechar, aoConcluir }: Props) {
  const { pode, pagamentosHabilitados, soAlunosProprios } = useSessao();
  const [ids] = useState(() => [...alunoIds]);
  const acoes = acoesPermitidas({ pode, financeiroLigado: pagamentosHabilitados, soAlunosProprios });
  const [acao, setAcao] = useState<AcaoColetiva | null>(acaoInicial && acoes.includes(acaoInicial) ? acaoInicial : null);
  const [campos, setCampos] = useState<CamposDaManutencao>(CAMPOS_VAZIOS);
  const [fase, setFase] = useState<Fase>({ tipo: 'escolher' });
  // Trava síncrona: dois toques antes do próximo desenho mandariam a mesma fatia duas vezes.
  const emAndamento = useRef(false);

  const aplicando = fase.tipo === 'aplicando';
  const n = ids.length;

  const aplicar = async (alvo: readonly string[], antes: { resumo: ResumoDaManutencao | null; aplicados: number }) => {
    if (!acao || emAndamento.current || alvo.length === 0) return;
    emAndamento.current = true;
    const d = await aplicarEmFatias(alvo, chamadaDa(acao, campos), (a, t) => setFase({ tipo: 'aplicando', aplicando: antes.aplicados + a, total: antes.aplicados + t }));
    const resumo = antes.resumo && d.resumo ? somarResumos<ResumoDaManutencao>(antes.resumo, d.resumo) : (d.resumo ?? antes.resumo);
    const motivo = d.erro === null ? null : erroDeConexao(d.erro) ? 'Sem conexão: confira a internet.' : textoDoErro(d.erro);
    setFase({ tipo: 'pronto', resumo, aplicados: antes.aplicados + d.aplicados.length, pendentes: d.pendentes, motivo });
    emAndamento.current = false;
  };

  const tocarAplicar = () => {
    if (!acao) return;
    if (acao === 'convites') return setFase({ tipo: 'convites' });
    if (precisaConfirmar(acao, campos)) return setFase({ tipo: 'confirmar' });
    void aplicar(ids, { resumo: null, aplicados: 0 });
  };

  // Enquanto aplica não fecha (o progresso some e a pessoa não saberia onde parou); depois de aplicar algo, recarrega a lista.
  const fechar = () => {
    if (aplicando) return;
    if (fase.tipo === 'pronto' && fase.aplicados > 0) aoConcluir();
    else aoFechar();
  };

  if (fase.tipo === 'convites') return <ConvitesEmLote alunoIds={ids} aoFechar={aoFechar} />;

  const motivo = motivoParaNaoAplicar(acao, campos, n);
  const confirmacao = acao && precisaConfirmar(acao, campos) ? confirmacaoDa(acao, campos, n) : null;
  const aviso = acao === 'reativarAcesso' ? avisoDoReativarAcesso(pagamentosHabilitados, pode('FINANCEIRO_ALTERAR')) : null;
  const pronto = fase.tipo === 'pronto' ? fase : null;

  const rodape = pronto ? (
    <>
      {pronto.pendentes.length > 0 ? (
        <Botao rotulo={`Tentar de novo (${pronto.pendentes.length})`} tipo="secundario"
          aoTocar={() => { void aplicar(pronto.pendentes, { resumo: pronto.resumo, aplicados: pronto.aplicados }); }} />
      ) : null}
      {/* key: monta outro botão, sem animar a cor do "Inativar" (perigo) para o primário */}
      <Botao key="concluir" rotulo="Concluir" aoTocar={fechar} />
    </>
  ) : (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" desabilitado={aplicando} aoTocar={fechar} />
      <Botao rotulo={acao ? rotuloDoAplicar(acao, campos, n) : 'Aplicar'} tipo={confirmacao ? 'perigo' : 'primario'} carregando={aplicando}
        desabilitado={!!motivo} motivo={motivo} aoTocar={tocarAplicar} />
    </>
  );

  return (
    <Folha visivel titulo="Manutenção coletiva" aoFechar={fechar}
      faixa={<Texto numerico variante="suave">{textoDosSelecionados(n)}</Texto>}
      statusDoRodape={aplicando ? (
        <Texto numerico accessibilityLiveRegion="polite" aria-live="polite">{textoDoProgresso(fase.aplicando, fase.total)}</Texto>
      ) : undefined}
      rodape={rodape}>
      {pronto ? <ResultadoDaManutencao acao={acao} campos={campos} total={n} fase={pronto} /> : (
        <View style={estilos.corpo}>
          <EscolhaSuspensa<AcaoColetiva | null> rotulo="O que alterar" titulo="O que alterar" semBusca valor={acao}
            opcoes={opcoesDoQueAlterar(acoes)} desabilitado={aplicando} aoMudar={(a) => { setAcao(a); setCampos(CAMPOS_VAZIOS); }} />
          {acao ? (
            <>
              <CamposDaAcao acao={acao} campos={campos} aoMudar={setCampos} desabilitado={aplicando} />
              <Texto variante="suave">{explicacaoDaAcao(acao, campos)}</Texto>
              {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
            </>
          ) : null}
        </View>
      )}
      {confirmacao ? (
        <PainelConfirmacao visivel={fase.tipo === 'confirmar'} titulo={confirmacao.titulo} mensagem={confirmacao.mensagem}
          rotuloConfirmar={confirmacao.rotulo} perigo aoCancelar={() => setFase({ tipo: 'escolher' })}
          aoConfirmar={() => { void aplicar(ids, { resumo: null, aplicados: 0 }); }}>
          {/* A mesma consequência que a ficha mostra ao inativar um aluno; sem valores (o lote não tem resumo). */}
          {acao === 'situacao' ? <Texto variante="suave">{TEXTO_GENERICO_DO_INATIVAR}</Texto> : null}
        </PainelConfirmacao>
      ) : null}
    </Folha>
  );
}

/** O resumo somado e, se parou no meio, o alerta com quanto foi aplicado, quanto ficou e o porquê. */
function ResultadoDaManutencao({ acao, campos, total, fase }: {
  acao: AcaoColetiva | null; campos: CamposDaManutencao; total: number; fase: Extract<Fase, { tipo: 'pronto' }>;
}) {
  const resultado = acao && fase.resumo ? resultadoNaTela(acao, campos, fase.resumo) : null;
  const parada = fase.pendentes.length > 0 ? textoDaParada(fase.aplicados, total, fase.pendentes.length) : null;
  return (
    <View style={estilos.corpo} accessibilityLiveRegion="polite" aria-live="polite">
      {parada ? (
        <Alerta tom="perigo" titulo={parada.titulo}>
          <Texto>{parada.texto}</Texto>
          {fase.motivo ? <Texto>{fase.motivo}</Texto> : null}
        </Alerta>
      ) : null}
      {resultado ? (
        <View style={estilos.resumo}>
          {parada ? <Texto variante="secao" nivel={3}>Já aplicado</Texto> : null}
          <Texto variante="bloco" nivel={parada ? undefined : 3} numerico>{resultado.titulo}</Texto>
          {resultado.linhas.length ? (
            <View role="list" aria-label="Quem ficou de fora" style={estilos.linhas}>
              {resultado.linhas.map((l) => <Texto key={l} role="listitem" numerico>{`• ${l}`}</Texto>)}
            </View>
          ) : null}
          {resultado.dica ? <Alerta tom="atencao" texto={resultado.dica} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  resumo: { gap: espaco(1) },
  linhas: { gap: espaco(0.5) },
});
