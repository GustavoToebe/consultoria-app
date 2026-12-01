import { StyleSheet, View } from 'react-native';

import { FAIXA_DA_PAUSA_AUTOMATICA, FAIXA_DO_AVISO_DE_ATRASO, type AtrasoNaTela, type FaixaDeDias } from '../../../dominio/lembretesDeCobranca';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { Campo } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { Texto } from '../../../ui/Texto';
import { GrupoDeOpcoes, LinhaDeOpcao } from '../AjustesDaAba';

export const ROTULO_AVISO_DE_ATRASO = 'Avisar-me quando um aluno atrasar';
export const ROTULO_PAUSA_AUTOMATICA = 'Pausar o acesso automaticamente por atraso';
const AJUDA_DO_AVISO = 'Aparece no Início, em Próximo passo, quando uma cobrança passa desses dias vencida.';
const AJUDA_DA_PAUSA =
  'Depois desses dias de atraso, o aluno continua entrando no app, mas vê só as cobranças em aberto. Ele recebe um aviso por e-mail e no app 3 dias antes, e o acesso volta sozinho quando ele paga. A mensalidade da Kiwify não entra na pausa automática. Desligada, nada muda: atraso não bloqueia ninguém. Para um aluno que nunca deve ser pausado, use "Nunca pausar automaticamente" no cartão Acesso ao app da ficha.';

/**
 * Cartão "Atraso" da aba Lembretes (30/11, `docs/planos/inadimplencia.md`): dois controles independentes, cada um com o
 * interruptor e os dias. Desligado, o campo fica no cinza do desabilitado e o número guardado continua; o erro da faixa (do
 * app ou o 422 da API) aparece no campo. Quem não pode alterar vê os valores salvos, sem mexer. Salva no mesmo rodapé da aba.
 */
export function CartaoDoAtraso({ tela, aoMudar, podeAlterar, erros, resumo, motivo, crescer }: {
  tela: AtrasoNaTela;
  aoMudar: (novo: AtrasoNaTela) => void;
  podeAlterar: boolean;
  erros: { atrasoAvisoDias?: string | null; pausaAutomaticaDias?: string | null };
  resumo: string;
  /** Sem permissão: a mesma frase do cartão de lembretes. */
  motivo?: string;
  crescer?: boolean;
}) {
  const { cores } = useTema();
  return (
    <Cartao style={crescer ? estilos.crescer : null} titulo="Atraso" descricao={resumo}>
      <View style={estilos.corpo}>
      {motivo ? <Texto variante="suave" cor={cores.texto}>{motivo}</Texto> : null}
      <GrupoDeOpcoes>
        <LinhaDeOpcao titulo={ROTULO_AVISO_DE_ATRASO} descricao={AJUDA_DO_AVISO}
          interruptor={{ valor: tela.avisoLigado, aoMudar: (v) => aoMudar({ ...tela, avisoLigado: v }), desabilitado: !podeAlterar }}>
          <CampoDosDias rotulo="Dias de atraso para avisar" valor={tela.avisoDias} faixa={FAIXA_DO_AVISO_DE_ATRASO}
            editavel={podeAlterar && tela.avisoLigado} erro={erros.atrasoAvisoDias} aoMudar={(t) => aoMudar({ ...tela, avisoDias: t })} />
        </LinhaDeOpcao>
        <LinhaDeOpcao titulo={ROTULO_PAUSA_AUTOMATICA} descricao={AJUDA_DA_PAUSA}
          interruptor={{ valor: tela.pausaLigada, aoMudar: (v) => aoMudar({ ...tela, pausaLigada: v }), desabilitado: !podeAlterar }}>
          <CampoDosDias rotulo="Dias de atraso para pausar" valor={tela.pausaDias} faixa={FAIXA_DA_PAUSA_AUTOMATICA}
            editavel={podeAlterar && tela.pausaLigada} erro={erros.pausaAutomaticaDias} aoMudar={(t) => aoMudar({ ...tela, pausaDias: t })} />
        </LinhaDeOpcao>
      </GrupoDeOpcoes>
      </View>
    </Cartao>
  );
}

function CampoDosDias({ rotulo, valor, faixa, editavel, erro, aoMudar }: {
  rotulo: string; valor: string; faixa: FaixaDeDias; editavel: boolean; erro?: string | null; aoMudar: (t: string) => void;
}) {
  return (
    <View style={estilos.campo}>
      <Campo rotulo={rotulo} valor={valor} aoMudar={(t) => aoMudar(t.replace(/\D/g, ''))} erro={erro} numerico sufixo="dias"
        ajuda={`De ${faixa.minimo} a ${faixa.maximo}.`} editable={editavel} keyboardType="number-pad" inputMode="numeric" maxLength={2} />
    </View>
  );
}

const estilos = StyleSheet.create({
  crescer: { flexGrow: 1 },
  corpo: { gap: espaco(1) },
  campo: { maxWidth: 240, gap: espaco(0.5) },
});
