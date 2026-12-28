import { usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { confirmarPropostaDoAgente, escolherNaPropostaDoAgente, propostaDoAgente, recusarPropostaDoAgente } from '../../api/rotas';
import type { PropostaDoPlano } from '../../api/tipos';
import { situacaoDaProposta, tipoDoPlano } from '../../dominio/agente';
import { abrirPlano } from '../../dominio/permissoes';
import { escolhasPendentes, resumoDoPlanoNovo, seloDaProposta, textoDaProposta } from '../../dominio/planoNovo';
import { horaEmBrasilia } from '../../dominio/resumoDeAuditoria';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAgente } from './agente';
import { EscolhasDaProposta } from './EscolhasDaProposta';
import { PlanoDaProposta } from './PlanoDaProposta';
import { useIrPara } from './useIrPara';

const SEM_INTERNET = 'Sem internet: a confirmação precisa de conexão.';

/** O relógio só anda uma vez: quando o prazo da proposta acaba com o cartão na tela. */
function useSituacao(p: PropostaDoPlano) {
  const [agora, setAgora] = useState(() => Date.now());
  const prazo = Date.parse(p.expiraEm);
  useEffect(() => {
    const relogio = setTimeout(() => setAgora(Math.max(Date.now(), prazo)), Math.max(0, prazo - Date.now()));
    return () => clearTimeout(relogio);
  }, [prazo]);
  return situacaoDaProposta(p, agora);
}

/**
 * O que o assistente propôs mudar no rascunho de um plano, com o antes e o depois inteiros, ou o plano novo inteiro (`novo`),
 * com o que falta escolher antes de aplicar. Nada é gravado até o clique em Aplicar; publicar continua só no editor. `bloqueio`: por que não dá para mexer agora.
 */
export function CartaoDaProposta({ proposta: p, bloqueio }: { proposta: PropostaDoPlano; bloqueio: string | null }) {
  const agente = useAgente()!;
  const { pode, offline } = useSessao();
  const { cores } = useTema();
  const irPara = useIrPara();
  const caminho = usePathname();
  const situacao = useSituacao(p);
  const [passo, setPasso] = useState<'aplicar' | 'recusar' | 'escolher' | null>(null);
  const [erro, setErro] = useState<{ texto: string; semPasta: boolean } | null>(null);
  const cartao = useRef<View>(null);
  const ocupado = useRef(false);

  const tipo = tipoDoPlano(p);
  const { novo } = p;
  const ficha = `/treinador/alunos/${p.alunoId}`;
  // O rascunho do plano novo só existe depois de aplicar, e o Desfazer o arquiva: a saída passa a ser a ficha.
  const arquivado = !!novo && p.desfeita;
  const destino = arquivado ? ficha : p.planoId ? abrirPlano(tipo, p.planoId, pode).href : null;
  const abre = destino !== null && caminho !== destino;
  const titulo = novo ? `Proposta de ${tipo === 'treino' ? 'treino novo' : 'dieta nova'}` : `Proposta para ${tipo === 'treino' ? 'o treino' : 'a dieta'}`;
  const selo = seloDaProposta(p, situacao);
  const aDecidir = situacao === 'ABERTA';
  const alteracaoId = situacao === 'APLICADA' && !p.desfeita ? p.alteracaoId : null;
  const motivo = offline ? SEM_INTERNET : bloqueio;
  const faltaEscolher = escolhasPendentes(p) > 0;

  const decidir = async (qual: 'aplicar' | 'recusar' | 'escolher', enviar: () => Promise<PropostaDoPlano>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setPasso(qual);
    setErro(null);
    try {
      agente.mudarProposta(await enviar());
    } catch (e) {
      // O servidor diz como ela está agora (a resposta pode ter se perdido). Aplicar de novo não grava duas vezes.
      const atual = await propostaDoAgente(p.id).catch(() => null);
      if (atual) agente.mudarProposta(atual);
      if (!atual || atual.situacao === 'ABERTA') setErro({ texto: textoDoErro(e), semPasta: codigoApi(e) === 'ALUNO_SEM_PASTA' });
    } finally {
      ocupado.current = false;
      setPasso(null);
      // O botão tocado pode ter saído da tela: o foco fica no cartão, e não no começo da página.
      if (Platform.OS === 'web') setTimeout(() => { if (document.activeElement === document.body) elementoDaWeb(cartao.current)?.focus(); }, 50);
    }
  };

  return (
    <View ref={cartao} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label={titulo} testID="proposta-do-agente">
      <Cartao titulo={titulo} nivel={3} aoLadoDoTitulo={<Selo {...selo} />}>
        <View>
          <Texto style={estilos.forte}>{p.aluno} · {p.plano}</Texto>
          {novo ? <Texto variante="suave">{resumoDoPlanoNovo(p)}</Texto> : null}
        </View>
        {novo ? <PlanoDaProposta novo={novo} aberto={aDecidir} /> : null}
        {p.consideracoes?.length ? (
          <View testID="o-que-levei-em-conta" style={estilos.consideracoes}>
            <Texto style={estilos.forte}>O que levei em conta</Texto>
            <View role="list" aria-label="O que levei em conta" style={estilos.consideracoes}>
              {p.consideracoes.map((c, i) => (
                <View key={i} role="listitem">
                  <Texto>{c.dado}</Texto>
                  <Texto variante="pequeno">De onde veio: {c.origem}</Texto>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {p.diferencas.length ? <View role="list">
          {p.diferencas.map((d, i) => (
            <View key={i} role="listitem" style={[estilos.bloco, { borderTopColor: cores.divisor }]}>
              <Texto style={estilos.forte}>{d.onde}</Texto>
              {d.antes === null ? null : (
                <View>
                  <Texto variante="pequeno">{d.depois === null ? 'Sai do rascunho' : 'Antes'}</Texto>
                  <Texto cor="suave">{d.antes}</Texto>
                </View>
              )}
              {d.depois === null ? null : (
                <View>
                  <Texto variante="pequeno">{d.antes === null ? 'Entra' : 'Depois'}</Texto>
                  <Texto>{d.depois}</Texto>
                </View>
              )}
            </View>
          ))}
        </View> : null}
        {novo && aDecidir && faltaEscolher ? (
          <EscolhasDaProposta tipo={p.tipo} itens={novo.naoEncontrados} motivo={motivo} enviando={passo === 'escolher'}
            aoConfirmar={(escolhas) => void decidir('escolher', () => escolherNaPropostaDoAgente(p.id, escolhas))} />
        ) : null}
        <Texto variante="suave">{textoDaProposta(p, situacao)}{aDecidir ? ` Vale até ${horaEmBrasilia(p.expiraEm)}.` : ''}</Texto>
        {bloqueio && p.planoId && agente.foraDoEditor.has(p.planoId) ? (
          <Texto variante="suave" cor={cores.atencao}>O editor aberto ainda mostra o rascunho de antes, porque tem alterações suas não salvas.</Texto>
        ) : null}
        {erro && aDecidir ? (
          <Alerta tom="atencao" texto={erro.texto}>
            {erro.semPasta ? <Botao rotulo="Abrir a ficha" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => irPara(ficha as Href)} /> : null}
          </Alerta>
        ) : null}
        {aDecidir || alteracaoId || abre ? (
          <LinhaDeAcoes>
            {aDecidir ? (
              <>
                <Botao rotulo={novo ? 'Aplicar como rascunho novo' : 'Aplicar no rascunho'} tamanho="pequeno" carregando={passo === 'aplicar'} desabilitado={motivo !== null || passo !== null || faltaEscolher}
                  motivo={motivo ?? (faltaEscolher ? 'Antes, resolva o que não foi encontrado.' : undefined)} aoTocar={() => void decidir('aplicar', () => confirmarPropostaDoAgente(p.id))} />
                <Botao rotulo="Recusar" tipo="secundario" tamanho="pequeno" carregando={passo === 'recusar'} desabilitado={offline || passo !== null}
                  aoTocar={() => void decidir('recusar', () => recusarPropostaDoAgente(p.id))} />
              </>
            ) : null}
            {alteracaoId ? (
              <Botao rotulo="Desfazer" tipo="secundario" tamanho="pequeno" carregando={agente.desfazendo === alteracaoId} desabilitado={motivo !== null}
                motivo={motivo ?? undefined} aoTocar={() => agente.desfazer(p)} />
            ) : null}
            {abre ? <Botao rotulo={arquivado ? 'Abrir a ficha' : 'Abrir rascunho'} tipo="secundario" tamanho="pequeno" aoTocar={() => irPara(destino as Href)} /> : null}
          </LinhaDeAcoes>
        ) : null}
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  forte: { fontFamily: fontes.semi },
  consideracoes: { gap: espaco(1) },
  bloco: { borderTopWidth: 1, paddingVertical: espaco(1), gap: espaco(0.5) },
});
