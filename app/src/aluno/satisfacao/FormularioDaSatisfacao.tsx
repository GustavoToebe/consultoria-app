import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { responderPesquisa, type AreaDaPergunta } from '../../api/satisfacao';
import {
  corpoDaResposta, erroDoPasso, escolherProblema, passosDaPesquisa, rascunhoVazio, rotuloDoPasso, TEXTO_MAXIMO_DA_PESQUISA,
  TRANSPARENCIA_DA_PESQUISA, type PassoDaPesquisa, type RascunhoDaPesquisa,
} from '../../dominio/satisfacao';
import { inteiroComMilhar } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';
import { useEmPrevia } from '../../ui/emPrevia';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { RodapeDasPaginas } from '../atualizacao/PaginasDoQuestionario';
import { ReguaDeNota } from './ReguaDeNota';

const TITULO_DO_PASSO: Record<PassoDaPesquisa, string> = {
  NPS: 'Sua nota para a consultoria',
  AREAS: 'Cada parte do acompanhamento',
  PROBLEMA: 'Algum problema?',
};
const SEM_INTERNET = 'Sem internet. Suas respostas continuam aqui: envie de novo quando conectar.';

type SimNao = 'sim' | 'nao';
const SIM_NAO = [{ valor: 'sim' as SimNao, rotulo: 'Sim' }, { valor: 'nao' as SimNao, rotulo: 'Não' }];
const paraEscolha = (v: boolean | null): SimNao | null => (v === null ? null : v ? 'sim' : 'nao');

const ajudaDoTexto = (texto: string) => `Opcional. ${inteiroComMilhar(texto.length)} de ${inteiroComMilhar(TEXTO_MAXIMO_DA_PESQUISA)} caracteres.`;

/**
 * Os passos da pesquisa de satisfação (`passosDaPesquisa`: nota geral, áreas se houver, problema), um por vez, com
 * "Passo X de N", "Voltar" e "Avançar" (o rodapé da anamnese) e "Enviar avaliação" no último. A primeira linha é a de
 * transparência (LGPD). Cada passo só avança sem `erroDoPasso`; o erro aparece no controle que falta e perto do botão.
 * As respostas ficam só na memória (nada no aparelho): sem internet no envio, ficam na tela para enviar de novo.
 */
export function FormularioDaSatisfacao({ areas, aoEnviado, aoIndisponivel }: {
  areas: readonly AreaDaPergunta[];
  aoEnviado: () => void;
  /** 404 `SEM_CONVITE` (já respondida, expirada ou pesquisa desligada) ou 409. */
  aoIndisponivel: () => void;
}) {
  const passos = passosDaPesquisa(areas);
  const [posicao, setPosicao] = useState(0);
  const [r, setR] = useState<RascunhoDaPesquisa>(rascunhoVazio);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const passo = passos[posicao] ?? 'NPS';
  const scroll = useRef<ScrollView>(null);
  const titulo = useRef<View>(null);
  const trocouDePasso = useRef(false);
  const emPrevia = useEmPrevia();

  // Ao trocar de passo, o topo e o foco vão para o título do passo novo (o leitor de tela começa por ele).
  useEffect(() => {
    if (!trocouDePasso.current) return;
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (Platform.OS === 'web') (titulo.current as unknown as { focus?: () => void } | null)?.focus?.();
  }, [posicao]);

  const irPara = (p: number) => {
    trocouDePasso.current = true;
    setErro(null);
    setPosicao(p);
  };
  const mudar = (parte: Partial<RascunhoDaPesquisa>) => {
    setR((atual) => ({ ...atual, ...parte }));
    setErro(null);
  };

  const avancar = () => {
    // Na prévia do treinador ("Como o aluno vê") os passos andam sem responder, para mostrar as áreas e o último passo.
    const falta = emPrevia ? null : erroDoPasso(passo, r, areas);
    if (falta) { setErro(falta); return; }
    irPara(posicao + 1);
  };
  const enviar = async () => {
    if (emPrevia) return;
    const falta = erroDoPasso(passo, r, areas);
    if (falta) { setErro(falta); return; }
    const corpo = corpoDaResposta(r, areas);
    if (!corpo) {
      // Falta algo num passo anterior: leva até ele, com o erro.
      const p = passos.findIndex((x) => erroDoPasso(x, r, areas) !== null);
      if (p >= 0) { irPara(p); setErro(erroDoPasso(passos[p], r, areas)); }
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      await responderPesquisa(corpo);
      aoEnviado();
    } catch (e) {
      if (e instanceof ErroApi && (e.status === 404 || e.status === 409)) aoIndisponivel();
      else if (e instanceof ErroApi && e.semConexao) setErro(SEM_INTERNET);
      // 422: a API aponta o campo (nunca repete o texto do aluno); as áreas podem ter mudado no meio do caminho.
      else setErro(e instanceof ErroApi && e.campos[0] ? e.campos[0].message : textoDoErro(e));
      setEnviando(false);
    }
  };

  const tentou = erro !== null;
  return (
    <View style={estilos.moldura}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={estilos.conteudo}>
        <Texto variante="suave" testID="transparencia-da-pesquisa">{TRANSPARENCIA_DA_PESQUISA}</Texto>
        <Cartao>
          <View style={estilos.passo}>
            <View style={estilos.parte}>
              <Texto variante="pequeno" numerico>{rotuloDoPasso(passos, passo)}</Texto>
              <BarraProgresso feitas={posicao + 1} total={passos.length} rotulo="Progresso da avaliação" valorEmTexto={rotuloDoPasso(passos, passo)} />
            </View>
            <View ref={titulo} {...({ tabIndex: -1 } as object)}>
              <Texto variante="bloco" nivel={2}>{TITULO_DO_PASSO[passo]}</Texto>
            </View>
            {passo === 'NPS' ? <>
              <ReguaDeNota rotulo="De 0 a 10, quanto você recomendaria a consultoria a um amigo?" rotuloMinimo="nada provável" rotuloMaximo="muito provável"
                valor={r.nota} aoMudar={(nota) => typeof nota === 'number' && mudar({ nota })} erro={tentou && r.nota === null ? 'Escolha uma nota.' : null} />
              <CampoQueCresce rotulo="Por que essa nota?" linhas={3} maximoDeLinhas={8} valor={r.motivo} aoMudar={(motivo) => mudar({ motivo })}
                maxLength={TEXTO_MAXIMO_DA_PESQUISA} ajuda={ajudaDoTexto(r.motivo)} />
              <Escolha rotulo="Podemos entrar em contato com você sobre esta resposta?" opcoes={SIM_NAO} valor={paraEscolha(r.autorizaContato)}
                aoMudar={(v) => mudar({ autorizaContato: v === 'sim' })} erro={tentou && r.nota !== null && r.autorizaContato === null ? 'Escolha Sim ou Não.' : null} />
            </> : null}
            {passo === 'AREAS' ? <>
              <Texto variante="suave">Dê uma nota de 0 a 10 para cada área, ou marque Não se aplica.</Texto>
              {areas.map((a) => (
                <ReguaDeNota key={a.codigo} testID={`area-${a.codigo}`} rotulo={a.nome} naoSeAplica valor={r.areas[a.codigo] ?? null}
                  aoMudar={(nota) => { setR((atual) => ({ ...atual, areas: { ...atual.areas, [a.codigo]: nota } })); setErro(null); }}
                  erro={tentou && r.areas[a.codigo] === undefined ? 'Falta avaliar esta área.' : null} />
              ))}
            </> : null}
            {passo === 'PROBLEMA' ? <>
              <Escolha rotulo="Você teve algum problema com a gente?" opcoes={SIM_NAO} valor={paraEscolha(r.teveProblema)}
                aoMudar={(v) => { setR((atual) => escolherProblema(atual, v === 'sim')); setErro(null); }}
                erro={tentou && r.teveProblema === null ? 'Escolha Sim ou Não.' : null} />
              {r.teveProblema ? (
                <CampoQueCresce rotulo="Conte o que aconteceu" linhas={3} maximoDeLinhas={8} valor={r.relato} aoMudar={(relato) => mudar({ relato })}
                  maxLength={TEXTO_MAXIMO_DA_PESQUISA} ajuda={ajudaDoTexto(r.relato)} />
              ) : null}
            </> : null}
          </View>
        </Cartao>
        {erro ? <MensagemDeErro erro={erro} /> : null}
        {emPrevia && posicao >= passos.length - 1 ? (
          // Prévia do treinador, último passo: o mesmo rodapé, com o envio inerte e o motivo.
          <View style={estilos.rodapeDaPrevia}>
            {posicao > 0 ? <Botao rotulo="Voltar" rotuloAcessivel="Voltar à parte anterior" tipo="secundario" aoTocar={() => irPara(posicao - 1)} /> : <View />}
            <Botao rotulo="Enviar avaliação" desabilitado motivo="Prévia: nada é enviado." aoTocar={() => undefined} />
          </View>
        ) : (
          <RodapeDasPaginas posicao={posicao} total={passos.length} ocupado={enviando} rotuloFinal="Enviar avaliação"
            aoVoltar={() => irPara(posicao - 1)} aoAvancar={avancar} aoConcluir={() => void enviar()} />
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  moldura: { flex: 1, minHeight: 0 },
  conteudo: { gap: espaco(3), paddingBottom: espaco(3) },
  passo: { gap: espaco(3) },
  parte: { gap: espaco(1) },
  rodapeDaPrevia: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco(1), flexWrap: 'wrap' },
});
