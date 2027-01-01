import { useEffect, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { corpoDosArquivos } from '../../api/exames';
import type { Contas, LancamentoResponse } from '../../api/financeiroTipos';
import { anexarComprovante, desfazerPagamentoDoLancamento, pagarLancamento } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { validarValor } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, centavosParaTela, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { quandoVence } from '../../dominio/movimentacoes';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { CampoDaConta } from './CampoDaConta';
import { CampoDoComprovante, type MudancaDoComprovante } from './CampoDoComprovante';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';

/** Confirma quando, quanto e de onde saiu. O mesmo envio de novo não paga duas vezes, e o aviso traz o "Desfazer". */
export function FolhaMarcarComoPaga({ lancamento: l, contas, aoMudar, aoFechar }: {
  lancamento: LancamentoResponse;
  contas: Contas | undefined;
  aoMudar: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const hoje = useHojeEmBrasilia();
  const [data, setData] = useState(() => dataParaTela(hoje));
  const [valor, setValor] = useState(() => centavosParaCampo(l.valorCentavos));
  const [contaId, setConta] = useState(l.contaId);
  const [comprovante, setComprovante] = useState<MudancaDoComprovante>(null);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const refData = useRef<TextInput>(null);
  const refValor = useRef<TextInput>(null);
  const escolhido = useRef<MudancaDoComprovante>(null);
  useEffect(() => { escolhido.current = comprovante; }, [comprovante]);
  useEffect(() => () => { if (escolhido.current && escolhido.current !== 'REMOVER') void escolhido.current.descartar(); }, []);

  const alterado = !!comprovante || data !== dataParaTela(hoje) || valor !== centavosParaCampo(l.valorCentavos) || contaId !== l.contaId;
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, alterado, aoFechar);

  const em = dataDaTela(data) ?? null;
  const centavos = centavosDaTela(valor);
  const erroDaData = !em ? 'Informe a data do pagamento.' : em > hoje ? 'A data não pode ser no futuro.' : null;
  const erroDoValor = validarValor(centavos) ?? null;

  const desfazer = (versao: number) => desfazerPagamentoDoLancamento(l.id, versao).then(
    () => { avisar('Pagamento desfeito.', 'sucesso'); aoMudar(); },
    (e: unknown) => avisar(textoDoErro(e), 'perigo'),
  );
  const terminar = (salvo: LancamentoResponse, falhaDoComprovante?: string) => {
    if (falhaDoComprovante) avisar(`Pagamento registrado, mas o comprovante não. ${falhaDoComprovante} Abra o lançamento no Extrato para anexar.`, 'atencao');
    else avisar('Pagamento registrado.', 'sucesso', { rotulo: 'Desfazer', aoTocar: () => void desfazer(salvo.versao) });
    aoMudar();
    aoFechar();
  };

  const confirmar = () => {
    setTentou(true);
    if (erroDoValor) return refValor.current?.focus();
    if (erroDaData || !em || centavos === null) return refData.current?.focus();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    pagarLancamento(l.id, { data: em, valorCentavos: centavos, contaId, versao: l.versao }).then(
      (salvo) => {
        if (!comprovante || comprovante === 'REMOVER') return terminar(salvo);
        return corpoDosArquivos([comprovante.arquivo]).then((corpo) => anexarComprovante(l.id, corpo))
          .then((comAnexo) => terminar(comAnexo), (e: unknown) => terminar(salvo, textoDoErro(e)));
      },
      (e: unknown) => {
        setEnviando(false);
        // Sem resposta, pode ter sido gravado: a lista por trás mostra a verdade, e confirmar de novo não paga duas vezes.
        if (erroDeConexao(e)) aoMudar();
        if (ehConflito(e) || codigoApi(e) === 'LANCAMENTO_PAGO') {
          avisar(avisoDeConflito('O lançamento foi alterado'), 'neutro');
          aoMudar();
          aoFechar();
          return;
        }
        setErro(e);
      },
    );
  };

  return (
    <Folha visivel titulo="Marcar como paga" aoFechar={fechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo="Confirmar pagamento" aoTocar={confirmar} carregando={enviando} />
        </>
      )}>
      <Texto variante="bloco">{l.descricao}</Texto>
      <Texto variante="suave">{`${quandoVence(l.data, hoje).texto} · ${centavosParaTela(l.valorCentavos)}`}</Texto>
      <CamposEmLinha minimo={160}>
        <CampoData ref={refData} rotulo="Pago em" valor={data} aoMudar={(v) => { setData(v); setErro(null); }} erro={tentou ? erroDaData : null} />
        <CampoMoeda ref={refValor} mascara rotulo="Valor pago" texto={valor} aoMudar={(v) => { setValor(v); setErro(null); }} erro={tentou ? erroDoValor : null} />
      </CamposEmLinha>
      <CampoDaConta rotulo="Saiu da conta" contas={contas?.contas ?? []} valor={contaId} aoMudar={(id) => { setConta(id); setErro(null); }} />
      {contas?.comprovanteDisponivel ? <CampoDoComprovante lancamentoId={l.id} tem={l.temComprovante} mudanca={comprovante} aoMudar={setComprovante} desabilitado={enviando} /> : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {perguntaDeSaida}
    </Folha>
  );
}
