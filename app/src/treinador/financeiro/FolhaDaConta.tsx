import { useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions, type TextInput } from 'react-native';

import type { ContaFinanceira, TipoDeConta } from '../../api/financeiroTipos';
import { alterarConta, criarConta } from '../../api/rotas';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { hojeEmBrasilia, LIMITES } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { errosDaConta, ROTULO_DO_TIPO_DE_CONTA, saldoInicial } from '../../dominio/movimentacoes';
import { LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo } from '../../ui/Campo';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { erroDeConexao, focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';

const TIPOS = (Object.keys(ROTULO_DO_TIPO_DE_CONTA) as TipoDeConta[]).map((valor) => ({ valor, rotulo: ROTULO_DO_TIPO_DE_CONTA[valor] }));
const NA_TELA = ['nome', 'saldoInicialCentavos', 'dataInicial'] as const;

/** Nova conta e edição: só o que o saldo registrado precisa. Nada de agência, número ou senha. */
export function FolhaDaConta({ conta, aoMudar, aoFechar }: {
  conta: ContaFinanceira | null;
  /** Algo mudou no servidor; com `salva`, a conta criada ou alterada. */
  aoMudar: (salva?: ContaFinanceira) => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [nome, setNome] = useState(conta?.nome ?? '');
  const [tipo, setTipo] = useState<TipoDeConta>(conta?.tipo ?? 'BANCO');
  const [saldo, setSaldo] = useState(conta?.saldoInicialCentavos ? centavosParaCampo(conta.saldoInicialCentavos) : '');
  const [negativo, setNegativo] = useState((conta?.saldoInicialCentavos ?? 0) < 0);
  const hoje = useHojeEmBrasilia();
  const [data, setData] = useState(dataParaTela(conta?.dataInicial ?? hojeEmBrasilia()));
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const ocupado = useRef(false);
  const refNome = useRef<TextInput>(null);
  const refSaldo = useRef<TextInput>(null);
  const refData = useRef<TextInput>(null);
  // Aberta por cima de outra folha, a trava de foco do `Modal` de baixo tira o foco do Nome e o deixa no X: volta depois que ela solta.
  const { width } = useWindowDimensions();
  const [noPc] = useState(Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL);
  useEffect(() => {
    if (!noPc) return;
    const espera = setTimeout(() => refNome.current?.focus(), 0);
    return () => clearTimeout(espera);
  }, [noPc]);

  const formulario = { nome, saldo, negativo, dataInicial: dataDaTela(data) ?? null };
  const locais = errosDaConta(formulario, hoje);
  const daApi = erro ? separarErros(erro, NA_TELA) : { campos: {} as Record<string, string>, geral: null };
  const erros: Record<string, string | undefined> = { ...(tentou ? locais : null), ...daApi.campos };

  const salvar = () => {
    setTentou(true);
    if (Object.keys(locais).length > 0) return focarPrimeiroComErro(locais as Record<string, string>, [['nome', refNome], ['saldoInicialCentavos', refSaldo], ['dataInicial', refData]]);
    if (!formulario.dataInicial || ocupado.current) return;
    const corpo = { nome: nome.trim(), tipo, saldoInicialCentavos: saldoInicial(formulario), dataInicial: formulario.dataInicial, ...(conta ? { versao: conta.versao } : null) };
    ocupado.current = true;
    setEnviando(true);
    setErro(null);
    (conta ? alterarConta(conta.id, corpo) : criarConta(corpo)).then(
      (salva) => { avisar(conta ? 'Conta salva.' : 'Conta criada.', 'sucesso'); aoMudar(salva); aoFechar(); },
      (e: unknown) => {
        ocupado.current = false;
        setEnviando(false);
        if (erroDeConexao(e)) aoMudar();
        if (ehConflito(e)) { avisar(avisoDeConflito('A conta foi alterada'), 'neutro'); aoMudar(); aoFechar(); return; }
        setErro(e);
      },
    );
  };
  const ao = <T,>(definir: (v: T) => void) => (v: T) => { definir(v); setErro(null); };

  return (
    <Folha visivel titulo={conta ? 'Editar conta' : 'Nova conta'} aoFechar={aoFechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
          <Botao rotulo={conta ? 'Salvar conta' : 'Criar conta'} aoTocar={salvar} carregando={enviando} />
        </>
      )}>
      <Campo ref={refNome} rotulo="Nome" valor={nome} aoMudar={ao(setNome)} maxLength={LIMITES.categoria} erro={erros.nome}
        ajuda="Serve só para você reconhecer. Não pedimos agência, número nem senha." />
      <Escolha rotulo="Tipo" opcoes={TIPOS} valor={tipo} aoMudar={ao(setTipo)} />
      <CamposEmLinha minimo={210}>
        <CampoMoeda ref={refSaldo} mascara rotulo="Saldo inicial" texto={saldo} aoMudar={ao(setSaldo)} erro={erros.saldoInicialCentavos} ajuda="Quanto havia no primeiro dia. Em branco, começa em zero." />
        <CampoData ref={refData} rotulo="Contar a partir de" valor={data} aoMudar={ao(setData)} erro={erros.dataInicial} />
      </CamposEmLinha>
      {negativo || centavosDaTela(saldo) !== null ? <CaixaSelecao semMoldura rotulo="A conta estava no vermelho" marcado={negativo} aoMudar={ao(setNegativo)} /> : null}
      {daApi.geral ? <MensagemErro texto={daApi.geral} erro={erro} /> : null}
    </Folha>
  );
}
