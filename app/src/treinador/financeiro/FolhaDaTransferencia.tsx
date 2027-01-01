import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import type { ContaFinanceira, Transferencia } from '../../api/financeiroTipos';
import { alterarTransferencia, excluirTransferencia, transferir } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { hojeEmBrasilia, LIMITES } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { contasParaEscolher, errosDaTransferencia, pedidoDoEnvio, type Pedido } from '../../dominio/movimentacoes';
import { novoUid } from '../../dominio/uid';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { MensagemErro } from '../../ui/Estados';
import { erroDeConexao, focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CampoDaConta, SO_QUEM_ALTERA, useContaNova } from './CampoDaConta';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';

const NA_TELA = ['origemId', 'destinoId', 'valorCentavos', 'data', 'descricao'] as const;

interface Digitado { valor: string; descricao: string }

/**
 * Os campos e o rodapé da transferência, usados na folha própria e no tipo "Transferência" do Novo lançamento. Valor e descrição ficam
 * com quem chama: no Novo lançamento são os mesmos dos três tipos. `contas` indefinido = ainda não carregaram (ou falharam).
 */
export function useTransferencia({ contas, cadastrar, digitado: { valor, descricao }, aoDigitar, original, aoMudar, aoFechar }: {
  contas: readonly ContaFinanceira[] | undefined;
  /** Ausente: a pessoa não pode cadastrar conta. */
  cadastrar?: ReturnType<typeof useContaNova>['cadastrar'];
  digitado: Digitado;
  aoDigitar: (parte: Partial<Digitado>) => void;
  original: Transferencia | null;
  aoMudar: () => void;
  aoFechar: () => void;
}): { corpo: ReactNode; rodape: ReactNode; alterado: boolean } {
  const { avisar } = useAviso();
  const [origemId, setOrigem] = useState(original?.origemId ?? null);
  const [destinoId, setDestino] = useState(original?.destinoId ?? null);
  const hoje = useHojeEmBrasilia();
  const [data, setData] = useState(dataParaTela(original?.data ?? hojeEmBrasilia()));
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const pedido = useRef<Pedido | null>(null);
  const ocupado = useRef(false);
  const refOrigem = useRef<{ focus: () => void }>(null);
  const refDestino = useRef<{ focus: () => void }>(null);
  const refValor = useRef<TextInput>(null);
  const refData = useRef<TextInput>(null);

  const formulario = { origemId, destinoId, valorCentavos: centavosDaTela(valor), data: dataDaTela(data) ?? null };
  const locais = errosDaTransferencia(formulario, hoje);
  const daApi = erro && !excluindo ? separarErros(erro, NA_TELA) : { campos: {} as Record<string, string>, geral: null };
  const erros: Record<string, string | undefined> = { ...(tentou ? locais : null), ...daApi.campos };
  const alterado = original
    ? origemId !== original.origemId || destinoId !== original.destinoId || formulario.valorCentavos !== original.valorCentavos || formulario.data !== original.data || descricao !== (original.descricao ?? '')
    : valor !== '' || descricao.trim() !== '';

  const terminar = (mensagem: string) => { ocupado.current = false; avisar(mensagem, 'sucesso'); aoMudar(); aoFechar(); };
  const falhar = (e: unknown) => {
    ocupado.current = false;
    setEnviando(false);
    // Sem resposta, o pedido pode ter sido gravado: a lista por trás mostra a verdade.
    if (erroDeConexao(e)) aoMudar();
    if (ehConflito(e)) { avisar(avisoDeConflito('A transferência foi alterada'), 'neutro'); aoMudar(); aoFechar(); return; }
    setErro(e);
  };
  const salvar = () => {
    setTentou(true);
    if (Object.keys(locais).length > 0) return focarPrimeiroComErro(locais as Record<string, string>, [['origemId', refOrigem], ['destinoId', refDestino], ['valorCentavos', refValor], ['data', refData]]);
    const { valorCentavos, data: iso } = formulario;
    if (!origemId || !destinoId || valorCentavos === null || !iso || ocupado.current) return;
    const corpo = { origemId, destinoId, valorCentavos, data: iso, descricao: descricao.trim() || null };
    ocupado.current = true;
    setEnviando(true);
    setErro(null);
    if (!original) pedido.current = pedidoDoEnvio(pedido.current, corpo, novoUid);
    (original ? alterarTransferencia(original.id, { ...corpo, versao: original.versao }) : transferir({ ...corpo, pedidoId: pedido.current?.id }))
      .then(() => terminar(original ? 'Transferência salva.' : 'Transferência registrada.'), falhar);
  };
  const excluir = () => {
    if (!original || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setErro(null);
    excluirTransferencia(original.id, original.versao).then(() => terminar('Transferência excluída.'), falhar);
  };
  const ao = <T,>(definir: (v: T) => void) => (v: T) => { definir(v); setErro(null); };

  if (!contas) {
    return {
      alterado,
      corpo: <View style={estilos.explicacao}><Texto>As contas ainda não carregaram.</Texto><Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={aoMudar} /></View>,
      rodape: undefined,
    };
  }
  const quantas = contasParaEscolher(contas).length;
  if (!original && quantas < 2) {
    return {
      alterado,
      corpo: (
        <View style={estilos.explicacao}>
          <Texto>{`Transferência é entre duas contas suas. ${quantas ? 'Você tem 1.' : 'Você ainda não tem nenhuma.'}`}</Texto>
          {cadastrar ? <Botao rotulo="Cadastrar conta" tipo="secundario" aoTocar={() => cadastrar(refOrigem)} /> : <Texto variante="suave">{SO_QUEM_ALTERA}</Texto>}
        </View>
      ),
      rodape: undefined,
    };
  }
  return {
    alterado,
    corpo: (
      <View style={{ gap: espaco(1.5) }}>
        <Texto variante="suave">Não é receita nem despesa: só muda o dinheiro de lugar.</Texto>
        <CamposEmLinha minimo={210}>
          <CampoDaConta ref={refOrigem} rotulo="Sai de" contas={contas} valor={origemId} aoMudar={ao(setOrigem)} semConta={null} erro={erros.origemId}
            aoCadastrar={cadastrar && (() => cadastrar(refOrigem, ao(setOrigem)))} />
          <CampoDaConta ref={refDestino} rotulo="Vai para" contas={contas} valor={destinoId} aoMudar={ao(setDestino)} semConta={null} erro={erros.destinoId}
            aoCadastrar={cadastrar && (() => cadastrar(refDestino, ao(setDestino)))} />
        </CamposEmLinha>
        <CamposEmLinha minimo={210}>
          <CampoMoeda ref={refValor} mascara rotulo="Valor" texto={valor} aoMudar={ao((v: string) => aoDigitar({ valor: v }))} erro={erros.valorCentavos} />
          <CampoData ref={refData} rotulo="Data" valor={data} aoMudar={ao(setData)} erro={erros.data} />
        </CamposEmLinha>
        <Campo rotulo="Descrição (opcional)" valor={descricao} aoMudar={ao((v: string) => aoDigitar({ descricao: v }))} maxLength={LIMITES.descricaoDoLancamento} erro={erros.descricao} />
        {daApi.geral ? <MensagemErro texto={daApi.geral} erro={erro} /> : null}
        <PainelConfirmacao visivel={excluindo} titulo="Excluir esta transferência?" mensagem="O valor volta para a conta de origem no saldo registrado. Esta ação não pode ser desfeita."
          rotuloConfirmar="Excluir transferência" rotuloCancelar="Voltar" perigo carregando={enviando} aoConfirmar={excluir} aoCancelar={() => { setExcluindo(false); setErro(null); }}>
          {erro && excluindo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
        </PainelConfirmacao>
      </View>
    ),
    rodape: (
      <>
        {original ? <Botao rotulo="Excluir" tipo="perigoTexto" aoTocar={() => { setErro(null); setExcluindo(true); }} desabilitado={enviando} /> : null}
        <Botao rotulo={original ? 'Salvar transferência' : 'Transferir'} aoTocar={salvar} desabilitado={enviando} carregando={enviando && !excluindo} />
      </>
    ),
  };
}

export function FolhaDaTransferencia({ contas, original, aoMudar, aoFechar }: {
  /** Indefinido = a lista não carregou: a folha continua aberta, com o que foi digitado. */
  contas: readonly ContaFinanceira[] | undefined; original: Transferencia | null; aoMudar: () => void; aoFechar: () => void;
}) {
  const [digitado, setDigitado] = useState<Digitado>({ valor: centavosParaCampo(original?.valorCentavos), descricao: original?.descricao ?? '' });
  const nova = useContaNova(contas, aoMudar);
  const { corpo, rodape, alterado } = useTransferencia({
    contas: nova.contas, cadastrar: nova.cadastrar, digitado, aoDigitar: (parte) => setDigitado((a) => ({ ...a, ...parte })), original, aoMudar, aoFechar,
  });
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);
  return <Folha visivel titulo={original ? 'Editar transferência' : 'Transferir entre contas'} aoFechar={fechar} rodape={rodape}>{corpo}{aviso}{nova.folha}</Folha>;
}

const estilos = StyleSheet.create({ explicacao: { gap: espaco(1.5), alignItems: 'flex-start' } });
