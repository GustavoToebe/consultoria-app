import { Copy, RotateCw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CobrancaResponse } from '../../api/financeiroTipos';
import { cancelarCobrancasEmLote, exportarCobrancasSelecionadas, gerarLinksEmLote } from '../../api/rotas';
import {
  juntarTentativa, linksGerados, linksParaTentarDeNovo, nomeDoCsvDasSelecionadas, resumoDaAcaoEmLote, textoDaExportacaoDasSelecionadas, type AcaoDoLote, type ResumoDaAcaoEmLote,
} from '../../dominio/acoesEmLote';
import { avisoDoRecebidoAoCancelar } from '../../dominio/descontoEParcial';
import { hojeEmBrasilia, LIMITES, problemaDoLote, referenciaDaCobranca, totalDoLote } from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Divisor } from '../../ui/Divisor';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { baixarCsv } from './baixarCsv';
import { copiarTexto } from './comum';
import { MarcaDoResultado } from './FolhaDoLote';

const quantas = (n: number) => (n === 1 ? '1 cobrança' : `${n} cobranças`);

export type OcupacaoDoLote = AcaoDoLote | 'EXPORTAR' | null;

/**
 * As ações em lote que não são a baixa (cancelar, gerar os links de pagamento e exportar em CSV), para a barra de seleção e
 * para o ⋯ de cada linha (uma lista de uma cobrança só). Cancelar pede o `PainelConfirmacao` destrutivo (motivo opcional, não
 * tem volta), que quem chama põe na tela (`painel`). Cancelar e link entregam o resultado de cada uma, na ordem do pedido, a
 * `aoResultado` (falha parcial nunca aparece como sucesso); as canceladas vão também a `aoCancelar`, que as tira da seleção.
 * O segundo toque chega antes de a tela redesenhar (o `ocupado` do estado ainda é o velho): sem a trava sairiam dois pedidos
 * (dois cancelamentos, links pedidos duas vezes, dois CSVs). Uma trava para as três ações.
 */
export function useAcoesEmLote({ aoCancelar, aoResultado }: {
  aoCancelar: (cancelados: string[]) => void;
  aoResultado: (resultado: ResultadoDaAcao) => void;
}) {
  const { avisar } = useAviso();
  const [cancelando, setCancelando] = useState<readonly CobrancaResponse[] | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState<OcupacaoDoLote>(null);
  const [erro, setErro] = useState<unknown>(null);
  const trava = useRef(false);
  const comecar = (acao: Exclude<OcupacaoDoLote, null>) => {
    if (trava.current) return false;
    trava.current = true;
    setOcupado(acao);
    return true;
  };
  const terminar = () => {
    trava.current = false;
    setOcupado(null);
  };

  const pedirCancelamento = (lista: readonly CobrancaResponse[]) => {
    if (problemaDoLote(lista.length)) return;
    setMotivo('');
    setErro(null);
    setCancelando([...lista]);
  };

  const cancelar = () => {
    if (!cancelando || problemaDoLote(cancelando.length) || !comecar('CANCELAR')) return;
    const enviadas = [...cancelando];
    setErro(null);
    cancelarCobrancasEmLote({ itens: enviadas.map((c) => ({ cobrancaId: c.id, versao: c.versao })), motivo: motivo.trim() || null }).then(
      ({ resultados }) => {
        const resumo = resumoDaAcaoEmLote('CANCELAR', enviadas.map((c) => c.id), resultados);
        terminar();
        setCancelando(null);
        aoResultado({ acao: 'CANCELAR', resumo, enviadas });
        aoCancelar(resumo.itens.filter((i) => i.ok).map((i) => i.cobrancaId));
      },
      // O pedido inteiro foi recusado (ou não chegou): fica no painel, com o motivo.
      (e: unknown) => { terminar(); setErro(e); },
    );
  };

  const gerarLinks = (lista: readonly CobrancaResponse[]) => {
    if (problemaDoLote(lista.length) || !comecar('LINK')) return;
    const enviadas = [...lista];
    gerarLinksEmLote({ cobrancaIds: enviadas.map((c) => c.id) }).then(
      ({ resultados }) => {
        terminar();
        aoResultado({ acao: 'LINK', resumo: resumoDaAcaoEmLote('LINK', enviadas.map((c) => c.id), resultados), enviadas });
      },
      (e: unknown) => { terminar(); avisar(textoDoErro(e), 'perigo'); },
    );
  };

  const exportar = (lista: readonly CobrancaResponse[]) => {
    if (problemaDoLote(lista.length) || !comecar('EXPORTAR')) return;
    const n = lista.length;
    exportarCobrancasSelecionadas({ cobrancaIds: lista.map((c) => c.id) })
      .then((texto) => baixarCsv(nomeDoCsvDasSelecionadas(hojeEmBrasilia()), texto))
      .then(() => avisar(textoDaExportacaoDasSelecionadas(n), 'sucesso'), (e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(terminar);
  };

  const n = cancelando?.length ?? 0;
  const recebido = avisoDoRecebidoAoCancelar(cancelando ?? []);
  const painel = (
    <PainelConfirmacao visivel={!!cancelando} perigo titulo={`Cancelar ${quantas(n)}?`}
      mensagem={`${n === 1 ? 'A cobrança deixa' : `As ${n} cobranças deixam`} de valer e ${n === 1 ? 'sai' : 'saem'} das contas de recebimento. Soma dos valores: ${centavosParaTela(totalDoLote(cancelando ?? []))}. ${recebido ? `${recebido} ` : ''}Não tem volta: para cobrar de novo, gere outra cobrança.`}
      rotuloConfirmar={`Cancelar ${quantas(n)}`} rotuloCancelar="Voltar" carregando={ocupado === 'CANCELAR'}
      aoConfirmar={cancelar} aoCancelar={() => { if (ocupado !== 'CANCELAR') setCancelando(null); }}>
      <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} linhas={2} maxLength={LIMITES.motivo}
        ajuda={n === 1 ? 'Só a equipe vê; o aluno não.' : 'Vai para todas. Só a equipe vê; o aluno não.'} />
      {erro ? (
        <>
          <MensagemErro texto={textoDoErro(erro)} erro={erro} />
          <Texto variante="suave">Nada foi cancelado por este envio.</Texto>
        </>
      ) : null}
    </PainelConfirmacao>
  );

  return { ocupado, pedirCancelamento, gerarLinks, exportar, painel };
}

export interface ResultadoDaAcao { acao: AcaoDoLote; resumo: ResumoDaAcaoEmLote; enviadas: CobrancaResponse[] }

/**
 * Resultado de cada cobrança (✓ ou ✕ com o motivo); nos links, o endereço de cada uma para copiar, e todos de uma vez. Link
 * que falhou por algo que passa (InfinitePay fora, sem resposta) tem "Tentar de novo as que falharam": só essas vão de novo,
 * e o resultado novo entra no lugar delas (os links que já tinham saído continuam).
 */
export function FolhaDoResultadoDaAcao({ acao, resumo: doLote, enviadas, aoFechar }: ResultadoDaAcao & { aoFechar: () => void }) {
  const { avisar } = useAviso();
  const [resumo, setResumo] = useState(doLote);
  const [tentando, setTentando] = useState(false);
  const trava = useRef(false);
  const porId = new Map(enviadas.map((c) => [c.id, c]));
  const links = linksGerados(resumo);
  const deNovo = acao === 'LINK' ? linksParaTentarDeNovo(resumo) : [];
  const copiar = (texto: string, sucesso: string) => {
    // O navegador pode recusar a escrita; os links estão na tela, selecionáveis, para copiar à mão.
    void copiarTexto(texto).then((ok) => avisar(ok ? sucesso : 'Não foi possível copiar sozinho. Selecione o link na lista e copie à mão.', ok ? 'sucesso' : 'neutro'));
  };
  const tentarDeNovo = () => {
    if (trava.current || deNovo.length === 0) return;
    trava.current = true;
    setTentando(true);
    const ids = deNovo;
    gerarLinksEmLote({ cobrancaIds: ids }).then(
      ({ resultados }) => setResumo((antes) => juntarTentativa('LINK', antes, resumoDaAcaoEmLote('LINK', ids, resultados))),
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => {
      trava.current = false;
      setTentando(false);
    });
  };
  return (
    <Folha visivel titulo={acao === 'LINK' ? 'Links de pagamento' : 'Resultado do cancelamento'} aoFechar={aoFechar}
      rodape={links.length > 1 ? (
        <>
          <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={`Copiar os ${links.length} links`} Icone={Copy} aoTocar={() => copiar(links.join('\n'), 'Links copiados, um por linha.')} />
        </>
      ) : <Botao rotulo="Fechar" aoTocar={aoFechar} />}>
      <View style={estilos.coluna}>
        {/* Âmbar na falha parcial e vermelho quando nada passou: nunca o verde de "tudo certo". */}
        <View aria-live="polite"><Alerta tom={resumo.tom} texto={resumo.texto} /></View>
        {acao === 'CANCELAR' && resumo.falhas > 0 ? <Texto variante="suave">As que falharam continuam selecionadas na lista.</Texto> : null}
        {deNovo.length > 0 ? (
          <LinhaDeAcoes>
            <Botao rotulo={deNovo.length === 1 ? 'Tentar de novo a que falhou' : `Tentar de novo as ${deNovo.length} que falharam`} tipo="secundario"
              Icone={RotateCw} carregando={tentando} aoTocar={tentarDeNovo} />
          </LinhaDeAcoes>
        ) : null}
        <View role="list" accessibilityLabel="Resultado de cada cobrança">
          {resumo.itens.map((r, i) => {
            const c = porId.get(r.cobrancaId);
            const nome = c?.alunoNome ?? 'aluno';
            return (
              <View key={r.cobrancaId} role="listitem">
                {i > 0 ? <Divisor /> : null}
                <View style={estilos.item}>
                  <MarcaDoResultado ok={r.ok} />
                  <View style={estilos.quem}>
                    <Texto variante="bloco" numberOfLines={2}>{c?.alunoNome ?? '—'}</Texto>
                    <Texto variante="suave" numerico>{c ? `${referenciaDaCobranca(c)} · ${centavosParaTela(c.valorCentavos)}` : '—'}</Texto>
                    {r.url ? <Texto variante="pequeno" selectable numberOfLines={2}>{r.url}</Texto>
                      : <Texto variante={r.ok ? 'suave' : 'rotulo'}>{r.ok ? 'Cancelada' : `${acao === 'LINK' ? 'Sem link' : 'Não cancelada'}: ${r.motivo}`}</Texto>}
                  </View>
                  {r.url ? <IconeBotao Icone={Copy} rotulo={`Copiar link de ${nome}`} aoTocar={() => copiar(r.url ?? '', 'Link copiado.')} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1) },
  quem: { flex: 1, minWidth: 0, gap: 2 },
});
