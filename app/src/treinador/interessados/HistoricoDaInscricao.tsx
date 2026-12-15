import { Archive, ArrowRightLeft, CircleX, Clock, Inbox, Lock, StickyNote, UserCheck, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { InscricaoDetalhe } from '../../api/inscricoesTipos';
import { dataHoraParaTela } from '../../dominio/formatos';
import {
  autorDoHistorico,
  categoriaDoHistorico,
  type CategoriaDoHistorico,
  historicoDaInscricao,
  LIMITES_INSCRICAO,
  ROTULO_DA_CATEGORIA,
} from '../../dominio/inscricoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { comIcones } from '../../ui/ListaComIcones';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

/** Quantos itens o histórico mostra antes de "Ver tudo". */
const ITENS_INICIAIS = 8;
const MARCA = 28;
const SOBRE_O_HISTORICO = ['Só a equipe vê.', 'Fica guardado junto com a inscrição.'] as const;

const ICONES: Record<CategoriaDoHistorico, LucideIcon> = {
  inscricao: Inbox, etapa: ArrowRightLeft, pagamento: Wallet, responsavel: UserRound, nota: StickyNote,
  aceite: UserCheck, encerramento: CircleX, atendimento: Clock,
};

/**
 * Histórico do atendimento em linha do tempo: a caixa "Nova nota" em cima e, do mais novo ao mais antigo, eventos (etapa,
 * pagamento, responsável, inscrição recebida, proposta, retornos, mensagens preparadas) e notas, cada um com ícone,
 * rótulo do tipo, quem e quando. A cor só reforça o tipo (ícone e rótulo dizem o mesmo). "Mensagem preparada" quer dizer
 * copiada ou WhatsApp aberto, nunca enviada. O rascunho da nota é da folha (não some ao salvar o andamento). Notas nunca
 * vão a log.
 */
export function HistoricoDaInscricao({ dados, podeAlterar, nota, aoMudarNota, aoAcrescentar, acrescentando, preencher }: {
  dados: InscricaoDetalhe;
  podeAlterar: boolean;
  nota: string;
  aoMudarNota: (texto: string) => void;
  aoAcrescentar: () => void;
  acrescentando: boolean;
  /** Último cartão da coluna: estica até a base dela. */
  preencher?: boolean;
}) {
  const { cores, identificacao } = useTema();
  const [tudo, setTudo] = useState(false);
  const itens = historicoDaInscricao(dados.eventos, dados.notas);
  const visiveis = tudo ? itens : itens.slice(0, ITENS_INICIAIS);
  const corDe: Record<CategoriaDoHistorico, string> = {
    inscricao: identificacao.INDIGO.cor, etapa: identificacao.AZUL.cor, pagamento: cores.sucesso, responsavel: identificacao.VIOLETA.cor,
    nota: identificacao.CIANO.cor, aceite: cores.sucesso, encerramento: cores.textoSuave, atendimento: cores.textoSuave,
  };
  const semTexto = !nota.trim();
  return (
    <Cartao titulo="Histórico e notas" nivel={3} preencher={preencher} style={preencher ? ESTICAR : undefined}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o histórico" texto={SOBRE_O_HISTORICO.join(' ')} itens={comIcones(SOBRE_O_HISTORICO, [Lock, Archive])} />}>
      {podeAlterar ? (
        <View style={estilos.novaNota}>
          <CampoQueCresce rotulo="Nova nota" valor={nota} aoMudar={aoMudarNota} linhas={3} maximoDeLinhas={12} maxLength={LIMITES_INSCRICAO.nota}
            ajuda={Platform.OS === 'web' ? 'Ctrl+Enter acrescenta.' : undefined} onKeyPress={(e) => {
              // Só a web tem Ctrl/Cmd: o evento do teclado nativo não traz modificador.
              const tecla = e.nativeEvent as { key: string; ctrlKey?: boolean; metaKey?: boolean };
              if (tecla.key !== 'Enter' || !(tecla.ctrlKey || tecla.metaKey)) return;
              e.preventDefault();
              if (!semTexto && !acrescentando) aoAcrescentar();
            }} />
          <View style={estilos.botaoDaNota}>
          <DicaDoBotao rotulo="Acrescentar nota" motivo={semTexto ? 'Escreva a nota antes.' : undefined}>
            {(motivo) => (
              <Botao rotulo="Acrescentar nota" tipo="acao" aoTocar={aoAcrescentar} carregando={acrescentando}
                desabilitado={semTexto} motivo={motivo} />
            )}
          </DicaDoBotao>
          </View>
        </View>
      ) : null}
      {itens.length === 0 ? <Texto variante="suave">Nada registrado ainda.</Texto> : null}
      <View role="list" accessibilityLabel="Linha do tempo do atendimento">
        {visiveis.map((item, i) => {
          const categoria = categoriaDoHistorico(item);
          const Icone = ICONES[categoria];
          const cor = corDe[categoria];
          const ultimo = i === visiveis.length - 1;
          return (
            <View key={`${item.tipo}:${item.id}`} role="listitem" style={estilos.item} testID={`historico-${item.tipo}`}>
              <View style={estilos.trilho}>
                <View style={[estilos.marca, { borderColor: cor, backgroundColor: cores.superficie2 }]}>
                  <Icone size={14} color={cor} aria-hidden />
                </View>
                {!ultimo ? <View style={[estilos.fio, { backgroundColor: cores.divisor }]} /> : null}
              </View>
              <View style={[estilos.corpo, !ultimo && estilos.corpoComFolga]}>
                <Texto variante="pequeno">
                  {ROTULO_DA_CATEGORIA[categoria]} · {autorDoHistorico(item)} · {dataHoraParaTela(item.quando)}
                </Texto>
                <Texto selectable>{item.texto}</Texto>
              </View>
            </View>
          );
        })}
      </View>
      {itens.length > ITENS_INICIAIS ? (
        <LinhaDeAcoes>
          <Botao rotulo={tudo ? 'Mostrar menos' : `Ver tudo (${itens.length})`} tipo="fantasma" aoTocar={() => setTudo(!tudo)} />
        </LinhaDeAcoes>
      ) : null}
    </Cartao>
  );
}

/** O cartão cresce até a base da coluna (o `preencher` estica o corpo dele junto). */
const ESTICAR = { flexGrow: 1 } as const;

const estilos = StyleSheet.create({
  // A caixa na largura toda do cartão e o botão embaixo, à direita.
  novaNota: { alignItems: 'stretch', gap: espaco(1) },
  // O envoltório da `DicaDoBotao` se alinha ao início: quem vai à direita é esta caixa, do tamanho do botão.
  botaoDaNota: { alignSelf: 'flex-end' },
  item: { flexDirection: 'row', gap: espaco(1.5) },
  trilho: { width: MARCA, alignItems: 'center' },
  marca: { width: MARCA, height: MARCA, borderRadius: MARCA / 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  fio: { width: 2, flexGrow: 1, marginVertical: 2 },
  corpo: { flex: 1, minWidth: 0, gap: 2, paddingTop: 4 },
  corpoComFolga: { paddingBottom: espaco(2) },
});
