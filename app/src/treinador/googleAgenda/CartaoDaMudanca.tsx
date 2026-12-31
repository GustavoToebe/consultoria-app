import { TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { Compromisso } from '../../api/agendaTipos';
import type { RetornoPendente } from '../../api/inscricoesTipos';
import {
  alterarCancelamentoCompromisso, alterarCompromisso, alterarRetorno, concluirRetorno, detalheDoCompromisso, manterMudancaGoogleAgenda, retornosPendentes,
} from '../../api/rotas';
import type { MudancaGoogleAgenda } from '../../api/tipos';
import { textoDoQuando } from '../../dominio/agendaItem';
import { nomeDoCompromisso, nomesPorExtenso, textoDoCancelamentoInteiro } from '../../dominio/agendaPresencial';
import { aplicacaoDaMudanca, avisoAoAplicar, type LinhaDaMudanca, linhasDaMudanca, quandoDe } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** O dado do app por trás da mudança: dá o nome e a `versao` de quem aplica (a rota das mudanças não traz nome). */
type DoApp = { compromisso: Compromisso; retorno: null } | { compromisso: null; retorno: RetornoPendente | null };

interface Props {
  mudanca: MudancaGoogleAgenda;
  /** Aplicada ou mantida: o cartão sai na hora e a tela confere com a API. */
  aoResolver: () => void;
  /** O dado mudou em outro lugar: a tela relê a lista. */
  aoRecarregar: () => void;
}

/**
 * Um compromisso ou retorno mudado no Google (imagem 4 do pedido): o que era, o que virou e as duas saídas. Nada muda no app
 * nem avisa o aluno até a pessoa decidir; "Aplicar no app" usa as rotas de sempre (mesmas regras e avisos). Cada cartão tem
 * a própria carga e o próprio erro.
 */
export function CartaoDaMudanca({ mudanca: m, aoResolver, aoRecarregar }: Props) {
  const { cores } = useTema();
  const { pode, offline } = useSessao();
  const { avisar } = useAviso();
  const [agora] = useState(() => new Date());
  const hoje = useHojeEmBrasilia();
  const doRetorno = m.origem === 'RETORNO';
  const semNome = doRetorno && !pode('INSCRICAO_LER');
  const carga = useCarregar<DoApp>(semNome ? null : `google-mudanca:${m.id}:${m.antes.data}`, async () => (doRetorno
    ? { compromisso: null, retorno: (await retornosPendentes(true, { de: m.antes.data, ate: m.antes.data })).find((r) => r.id === m.id) ?? null }
    : { compromisso: await detalheDoCompromisso(m.id), retorno: null }));
  const c = carga.dados?.compromisso ?? null;
  const r = carga.dados?.retorno ?? null;
  const [enviando, setEnviando] = useState<'aplicar' | 'manter' | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [confirmar, setConfirmar] = useState(false);

  const rodar = async (qual: 'aplicar' | 'manter', acao: () => Promise<unknown>, pronto: string) => {
    setEnviando(qual);
    setErro(null);
    try {
      await acao();
      avisar(pronto, 'sucesso');
      aoResolver();
    } catch (x) {
      setErro(x);
      // Outra pessoa mexeu: relê o compromisso (a `versao` nova) e a lista; a mensagem fica até a próxima tentativa.
      if (codigoApi(x) === 'CONFLITO_EDICAO') { carga.recarregar(); aoRecarregar(); }
    } finally {
      setEnviando(null);
      setConfirmar(false);
    }
  };

  const aplicacao = c && m.depois ? aplicacaoDaMudanca(c, m.depois, pode('ALUNO_SENSIVEL_ALTERAR')) : null;
  const ocupado = codigoApi(erro) === 'HORARIO_OCUPADO';
  const aplicar = () => {
    if (r && m.depois) {
      const { data } = m.depois;
      void rodar('aplicar', () => alterarRetorno(r.id, { descricao: r.descricao, data, responsavelId: r.responsavelId, versao: r.versao }), 'Retorno mudado no app.');
    } else if (aplicacao?.pedido) {
      const { pedido } = aplicacao;
      void rodar('aplicar', () => alterarCompromisso(m.id, ocupado ? { ...pedido, aceitarConflito: true } : pedido, 'ESTA'), 'Mudança aplicada no app.');
    }
  };
  const cancelar = () => { if (c) void rodar('aplicar', () => alterarCancelamentoCompromisso(c.id, { cancelado: true, versao: c.versao }, 'ESTA'), 'Compromisso cancelado no app.'); };
  const concluir = () => { if (r) void rodar('aplicar', () => concluirRetorno(r.id, r.versao), 'Retorno concluído.'); };
  const manter = () => void rodar('manter', () => manterMudancaGoogleAgenda(m.id), 'Mantido como está no app. O Google volta ao mesmo horário.');

  const nome = c ? nomesPorExtenso(c) : r?.inscricaoNome;
  const tipo = c ? nomeDoCompromisso(c) : doRetorno ? 'Retorno' : 'Compromisso';
  const permissao = doRetorno ? 'INSCRICAO_ALTERAR' : 'AGENDA_ALTERAR';
  const sumiu = doRetorno && !!carga.dados && !r;
  const semAcao = sumiu || !!aplicacao?.motivo;
  const bloqueio = !pode(permissao) ? `O seu perfil não altera ${doRetorno ? 'os interessados' : 'a agenda'}.`
    : offline ? 'Sem internet.' : enviando ? 'Salvando.' : !carga.dados ? (carga.erro ? 'Carregue os dados antes.' : 'Carregando.') : null;
  const principal = m.apagado
    ? (doRetorno ? { rotulo: 'Concluir retorno', aoTocar: concluir, perigo: false } : { rotulo: 'Cancelar no app', aoTocar: () => setConfirmar(true), perigo: true })
    : { rotulo: ocupado ? 'Aplicar mesmo assim' : 'Aplicar no app', aoTocar: aplicar, perigo: false };
  const textoDaFalha = !erro ? null : codigoApi(erro) === 'CONFLITO_EDICAO' ? 'Isto mudou em outro lugar. Confira os dados atuais e tente de novo.'
    : ocupado ? 'O responsável já tem outro compromisso nesse horário. Dá para aplicar mesmo assim.' : textoDoErro(erro);
  const quem = nome ? ` de ${nome}` : '';

  return (
    <Cartao style={{ borderColor: cores.atencao }}>
      <View style={estilos.topo}>
        <TriangleAlert size={20} color={cores.atencao} strokeWidth={2.25} aria-hidden />
        <Texto variante="bloco" nivel={2} style={estilos.encolhe}>{`${tipo}${quem} ${m.apagado ? 'não está mais no Google' : 'mudou no Google'}`}</Texto>
      </View>
      {m.apagado ? <Texto>{`No app continua marcado: ${textoDoQuando(quandoDe(m.antes, doRetorno), hoje)}.`}</Texto> : null}
      {linhasDaMudanca(m, hoje).map((l) => <AntesEDepois key={l.rotulo} linha={l} />)}
      {carga.erro ? <MensagemErro texto={`Não deu para carregar os dados do app. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
      {aplicacao?.motivo ? <Texto>{aplicacao.motivo}</Texto> : null}
      {sumiu ? <Texto>Este retorno já foi concluído ou mudou de dia no app.</Texto> : null}
      {c && aplicacao?.pedido ? <Texto variante="suave">{avisoAoAplicar(c, m, agora)}</Texto> : null}
      {textoDaFalha ? <MensagemErro texto={textoDaFalha} erro={erro} /> : null}
      <LinhaDeAcoes>
        {semAcao ? null : <Botao rotulo={principal.rotulo} rotuloAcessivel={`${principal.rotulo}: ${tipo}${quem}`} tipo={principal.perigo ? 'perigo' : 'primario'} aoTocar={principal.aoTocar}
          carregando={enviando === 'aplicar' && !confirmar} desabilitado={!!bloqueio} motivo={bloqueio ?? undefined} />}
        <Botao rotulo="Manter" rotuloAcessivel={`Manter como está no app: ${tipo}${quem}`} tipo="secundario" aoTocar={manter}
          carregando={enviando === 'manter'} desabilitado={offline || enviando !== null} motivo={enviando ? undefined : 'Sem internet.'} />
      </LinhaDeAcoes>
      <PainelConfirmacao visivel={confirmar} titulo="Cancelar este compromisso?" mensagem={c ? textoDoCancelamentoInteiro(c, agora) : undefined} perigo
        rotuloConfirmar="Cancelar compromisso" rotuloCancelar="Voltar" carregando={enviando !== null} aoConfirmar={cancelar} aoCancelar={() => setConfirmar(false)} />
    </Cartao>
  );
}

/** "De" e "Para", uma linha cada; o leitor de tela ouve o horário por extenso. */
function AntesEDepois({ linha: l }: { linha: LinhaDaMudanca }) {
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={l.falado} style={estilos.mudanca}>
      <Texto variante="rotulo">{l.rotulo}</Texto>
      <View style={estilos.linha}><Texto variante="suave" style={estilos.lado}>De</Texto><Texto variante="suave" numerico style={estilos.encolhe}>{l.antes}</Texto></View>
      <View style={estilos.linha}><Texto variante="suave" style={estilos.lado}>Para</Texto><Texto numerico style={[estilos.encolhe, estilos.forte]}>{l.depois}</Texto></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  encolhe: { flex: 1, minWidth: 0 },
  mudanca: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', gap: espaco(1) },
  lado: { width: 40 },
  forte: { fontFamily: fontes.semi },
});
