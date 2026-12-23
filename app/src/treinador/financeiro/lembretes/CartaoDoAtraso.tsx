import { BellRing, CreditCard, LockOpen, Receipt, ToggleLeft, UserCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import { colunasDoAtraso, FOLGA_DO_CARTAO, VAO_DAS_COLUNAS } from '../../../dominio/colunasDosLembretes';
import { FAIXA_DA_PAUSA_AUTOMATICA, FAIXA_DO_AVISO_DE_ATRASO, type AtrasoNaTela, type FaixaDeDias } from '../../../dominio/lembretesDeCobranca';
import { espaco } from '../../../tema/tokens';
import { Campo } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { ListaComIcones, type ItemComIcone } from '../../../ui/ListaComIcones';
import { SecaoRecolhivel } from '../../../ui/SecaoRecolhivel';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { ColunasIguais } from './ColunasIguais';

/** Nomes dos interruptores (começam pelo título visível do cartão, WCAG 2.5.3); são também os da Ajuda. */
export const ROTULO_AVISO_DE_ATRASO = 'Avisar-me quando um aluno atrasar';
export const ROTULO_PAUSA_AUTOMATICA = 'Pausar o acesso automaticamente por atraso';
const TITULO_DA_PAUSA = 'Pausar o acesso automaticamente';
const AJUDA_DO_AVISO = 'Quando uma cobrança passa desses dias vencida, aparece no Início e avisa no celular de quem vê o financeiro. É a regra Pagamento atrasado.';
const RESUMO_DA_PAUSA = 'Depois desses dias de atraso, o aluno só vê as cobranças em aberto até pagar.';
/** O texto completo de antes de 11/12, sem cortar nada, uma regra por item (14/12, `ui/ListaComIcones`): fica em "Como funciona". */
const COMO_FUNCIONA_A_PAUSA: readonly ItemComIcone[] = [
  { icone: Receipt, texto: 'Depois desses dias de atraso, o aluno continua entrando no app, mas vê só as cobranças em aberto.' },
  { icone: BellRing, texto: 'Ele recebe um aviso por e-mail e no app 3 dias antes.' },
  { icone: LockOpen, texto: 'O acesso volta sozinho quando ele paga.' },
  { icone: CreditCard, texto: 'A mensalidade da Kiwify não entra na pausa automática.' },
  { icone: ToggleLeft, texto: 'Desligada, nada muda: atraso não bloqueia ninguém.' },
  { icone: UserCheck, texto: 'Para um aluno que nunca deve ser pausado, use "Nunca pausar automaticamente" no cartão Acesso ao app da ficha.' },
];

/**
 * Atraso, na aba Lembretes (30/11, `docs/planos/inadimplencia.md`; dois cartões desde 11/12): o aviso ao treinador e a pausa
 * automática, cada um com o interruptor no cabeçalho, uma linha de explicação e os dias. Lado a lado com a mesma altura
 * quando cabem (`colunasDoAtraso`), senão empilhados. Desligado (ou sem permissão), o campo fica no cinza do desabilitado com
 * o número guardado; o erro da faixa (do app ou o 422 da API) aparece no campo. Salva no mesmo rodapé da aba.
 */
export function CartoesDoAtraso({ tela, aoMudar, podeAlterar, motivo, semPermissaoDoAviso, erros }: {
  tela: AtrasoNaTela;
  aoMudar: (novo: AtrasoNaTela) => void;
  podeAlterar: boolean;
  /** Sem permissão: o porquê dos interruptores apagados (o texto visível fica no topo da aba, uma vez só). */
  motivo?: string;
  /** Pode mudar o financeiro, mas não as Regras de atenção: o aviso fica apagado, com esta frase no cartão. */
  semPermissaoDoAviso?: string;
  erros: { atrasoAvisoDias?: string | null; pausaAutomaticaDias?: string | null };
}) {
  const area = useAreaDaTela();
  const avisoEditavel = podeAlterar && !semPermissaoDoAviso;
  const colunas = colunasDoAtraso(area.largura);
  // O corpo de cada cartão (a área dividida pelas colunas, sem o recuo): dá as colunas do "Como funciona" já no 1º desenho.
  const corpoDoCartao = (area.largura - VAO_DAS_COLUNAS * (colunas - 1)) / colunas - FOLGA_DO_CARTAO;
  return (
    <ColunasIguais colunas={colunas} gap={VAO_DAS_COLUNAS}>
      <Cartao key="aviso" style={estilos.esticar} titulo={ROTULO_AVISO_DE_ATRASO} descricao={AJUDA_DO_AVISO}
        acoes={<Switch checked={tela.avisoLigado} onCheckedChange={(v) => aoMudar({ ...tela, avisoLigado: v })} disabled={!avisoEditavel} accessibilityLabel={ROTULO_AVISO_DE_ATRASO} accessibilityHint={semPermissaoDoAviso ?? motivo} />}>
        {semPermissaoDoAviso ? <Texto variante="pequeno">{semPermissaoDoAviso}</Texto> : null}
        <CampoDosDias rotulo="Dias de atraso para avisar" valor={tela.avisoDias} faixa={FAIXA_DO_AVISO_DE_ATRASO}
          editavel={avisoEditavel && tela.avisoLigado} erro={erros.atrasoAvisoDias} aoMudar={(t) => aoMudar({ ...tela, avisoDias: t })} />
      </Cartao>
      <Cartao key="pausa" style={estilos.esticar} titulo={TITULO_DA_PAUSA} descricao={RESUMO_DA_PAUSA}
        acoes={<Switch checked={tela.pausaLigada} onCheckedChange={(v) => aoMudar({ ...tela, pausaLigada: v })} disabled={!podeAlterar} accessibilityLabel={ROTULO_PAUSA_AUTOMATICA} accessibilityHint={motivo} />}>
        <CampoDosDias rotulo="Dias de atraso para pausar" valor={tela.pausaDias} faixa={FAIXA_DA_PAUSA_AUTOMATICA}
          editavel={podeAlterar && tela.pausaLigada} erro={erros.pausaAutomaticaDias} aoMudar={(t) => aoMudar({ ...tela, pausaDias: t })} />
        <SecaoRecolhivel titulo="Como funciona">
          <ListaComIcones itens={COMO_FUNCIONA_A_PAUSA} colunas="auto" larguraDisponivel={corpoDoCartao} />
        </SecaoRecolhivel>
      </Cartao>
    </ColunasIguais>
  );
}

function CampoDosDias({ rotulo, valor, faixa, editavel, erro, aoMudar }: {
  rotulo: string; valor: string; faixa: FaixaDeDias; editavel: boolean; erro?: string | null; aoMudar: (t: string) => void;
}) {
  return (
    <View style={estilos.campo}>
      {/* Desligado: só leitura e desabilitado também para o leitor de tela, com o número guardado à vista. */}
      <Campo rotulo={rotulo} valor={valor} aoMudar={(t) => aoMudar(t.replace(/\D/g, ''))} erro={erro} numerico sufixo="dias"
        ajuda={`De ${faixa.minimo} a ${faixa.maximo}.`} editable={editavel} aria-disabled={!editavel} keyboardType="number-pad" inputMode="numeric" maxLength={2} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // Os dois cartões com a altura da linha (a célula estica; o cartão a enche).
  esticar: { flexGrow: 1 },
  campo: { maxWidth: 240, gap: espaco(0.5) },
});
