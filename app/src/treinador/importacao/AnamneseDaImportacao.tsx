import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { opcoesDeQuestionario } from '../../api/rotas';
import { plural } from '../../dominio/formatos';
import { textoDoErroDaImportacao } from '../../dominio/importacaoAssistida';
import { sugestaoDeLigacao } from '../../dominio/importacaoDaFicha';
import { perguntasDaAnamnese } from '../../servicos/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

export interface LigacaoDaAnamnese {
  questionarioId: string | null;
  /** Pergunta do documento -> pergunta do questionário; vazio = não gravar. */
  ligacao: Record<string, string>;
  /** O treinador conferiu o questionário e as perguntas: só então as respostas vão junto. */
  conferida: boolean;
}

export const SEM_LIGACAO: LigacaoDaAnamnese = { questionarioId: null, ligacao: {}, conferida: false };

/**
 * Respostas de anamnese lidas nos documentos (3A): o treinador escolhe o questionário, liga cada pergunta do documento à
 * dele e confirma. Sem confirmar, nada da anamnese é gravado.
 */
export function AnamneseDaImportacao({ documento, valor, aoMudar, ocupado }: {
  documento: readonly string[];
  valor: LigacaoDaAnamnese;
  aoMudar: (v: LigacaoDaAnamnese) => void;
  ocupado: boolean;
}) {
  const { cores } = useTema();
  const questionarios = useCarregar('importacao-anamneses', () => opcoesDeQuestionario('ANAMNESE'));
  const { questionarioId, ligacao, conferida } = valor;
  const perguntas = useCarregar(questionarioId ? `importacao-perguntas:${questionarioId}` : null, () => perguntasDaAnamnese(questionarioId!));

  // O enunciado igual já vem ligado; a escolha do treinador (inclusive "Não gravar") vence.
  const efetiva: Record<string, string> = { ...sugestaoDeLigacao(documento, perguntas.dados ?? []), ...ligacao };
  const ligadas = documento.filter((t) => efetiva[t]).length;
  const erro = questionarios.erro ?? perguntas.erro;

  return (
    <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto variante="bloco" nivel={3}>Anamnese lida nos documentos</Texto>
      <Texto variante="suave">Escolha o questionário e confira a qual pergunta cada resposta vai. Sem confirmar, a anamnese não é gravada.</Texto>
      {erro ? (
        <MensagemErro texto={textoDoErroDaImportacao(erro)} erro={erro}
          tentarDeNovo={questionarios.erro ? questionarios.recarregar : perguntas.recarregar} />
      ) : questionarios.dados === undefined ? <Esqueleto /> : questionarios.dados.length === 0 ? (
        <Alerta tom="atencao" texto="Nenhum questionário de anamnese publicado. Publique um em Questionários para gravar as respostas." />
      ) : (
        <>
          <EscolhaSuspensa<string> rotulo="Questionário de anamnese" semBusca valor={questionarioId ?? ''}
            opcoes={[{ valor: '', rotulo: 'Não gravar a anamnese' }, ...questionarios.dados.map((q) => ({ valor: q.id, rotulo: q.nome }))]}
            aoMudar={(id) => aoMudar({ questionarioId: id || null, ligacao: {}, conferida: false })} />
          {questionarioId && perguntas.dados === undefined ? <Esqueleto /> : null}
          {questionarioId && perguntas.dados ? (
            <>
              <View role="list" aria-label="Perguntas do documento" style={estilos.lista}>
                {documento.map((texto) => (
                  <View key={texto} role="listitem">
                    <EscolhaSuspensa<string> rotulo={texto} valor={efetiva[texto] ?? ''} rotuloDaBusca="Buscar pergunta" textoVazio="Nenhuma pergunta encontrada."
                      linhasDoValor={2}
                      opcoes={[{ valor: '', rotulo: 'Não gravar' }, ...perguntas.dados!.map((p) => ({ valor: p.id, rotulo: p.rotulo }))]}
                      aoMudar={(id) => aoMudar({ questionarioId, ligacao: { ...efetiva, [texto]: id }, conferida: false })} />
                  </View>
                ))}
              </View>
              {conferida ? (
                <Alerta tom="sucesso" texto={`${plural(ligadas, 'pergunta conferida', 'perguntas conferidas')}: as respostas vão junto na gravação.`} />
              ) : (
                <LinhaDeAcoes>
                  <Botao rotulo="Confirmar perguntas" tipo="secundario" Icone={Check} desabilitado={ocupado || ligadas === 0}
                    motivo={ligadas === 0 ? 'Ligue ao menos uma pergunta.' : 'Aguarde a ação em andamento terminar.'}
                    aoTocar={() => aoMudar({ questionarioId, ligacao: efetiva, conferida: true })} />
                </LinhaDeAcoes>
              )}
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  lista: { gap: espaco(1.5) },
});
