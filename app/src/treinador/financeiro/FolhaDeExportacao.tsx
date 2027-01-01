import { useLocalSearchParams } from 'expo-router';
import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { Painel } from '../../api/financeiroTipos';
import { exportarCobrancasFiltradas, exportarExtratoDoFinanceiro, exportarResultadoDoFinanceiro, resultadoDoFinanceiro } from '../../api/rotas';
import { juntarCsv, PARTES_DA_EXPORTACAO, tabelaDasCobrancas, tabelaDoExtrato, type ParteDaExportacao } from '../../dominio/exportacaoFinanceira';
import { avisoDaExportacao, nomeDoCsv, periodoDoMes } from '../../dominio/financeiro';
import { CHAVES_DO_EXTRATO, escolhaDoExtrato, lerExtratoDoEndereco } from '../../dominio/filtrosDoFinanceiro';
import { dataParaTela } from '../../dominio/formatos';
import { nomeDoCsvDoResultado } from '../../dominio/movimentacoes';
import type { EscolhaDeMes } from '../../dominio/seletorDeMes';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoDoFinanceiro } from '../../pdf/pdfResultado';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Escolha } from '../../ui/Escolha';
import { Incompleto, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { Texto } from '../../ui/Texto';
import { baixarCsv } from './baixarCsv';

/**
 * Exportar (`FINANCEIRO_LER`): o Resultado do mês, o Extrato e as Cobranças (por vencimento) do período, num arquivo só, em PDF ou
 * CSV. O arquivo pode ter nomes de alunos e valores: o aparelho só guarda o temporário do compartilhar (apagado ao sair), nunca uma
 * cópia do financeiro. Passando de 5.000 linhas a API recusa (422) e a mensagem pede um período menor. Monte só quando aberta: ela
 * começa no mês que a tela mostra.
 */
export function FolhaDeExportacao({ aoFechar, painel }: {
  aoFechar: () => void;
  /** O painel do mês (só o `historicoFinanceiroParcial` importa): com o histórico parcial, a folha explica a coluna nova do CSV. */
  painel?: Pick<Painel, 'historicoFinanceiroParcial'>;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const { marca, pode, temFuncionalidade } = useSessao();
  const naTela = useLocalSearchParams<Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], string>>>();
  const [escolha, setEscolha] = useState<EscolhaDeMes>(() => escolhaDoExtrato(lerExtratoDoEndereco(naTela, hoje)) ?? { mes: hoje.slice(0, 7) });
  const [partes, setPartes] = useState<ParteDaExportacao[]>(['RESULTADO', 'EXTRATO']);
  const [formato, setFormato] = useState<'PDF' | 'CSV'>('PDF');
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const periodo = escolha && 'mes' in escolha ? periodoDoMes(escolha.mes)
    : escolha && 'periodo' in escolha && escolha.periodo.de && escolha.periodo.ate ? { de: escolha.periodo.de, ate: escolha.periodo.ate } : null;
  // O Resultado é de um mês que já começou; o Extrato e as Cobranças trazem nome de aluno e pedem também ALUNO_LER.
  const mes = escolha && 'mes' in escolha && escolha.mes <= hoje.slice(0, 7) ? escolha.mes : null;
  const opcoes = PARTES_DA_EXPORTACAO.filter((p) => (p.valor === 'RESULTADO' ? mes : pode('ALUNO_LER')));
  const marcadas = opcoes.map((o) => o.valor).filter((v) => partes.includes(v));
  const comPdf = !!marca && temFuncionalidade('PDF');
  const emPdf = comPdf && formato === 'PDF';

  const gerar = async () => {
    if (!periodo) return;
    const { de, ate } = periodo;
    const extrato = () => exportarExtratoDoFinanceiro(de, ate);
    const cobrancas = () => exportarCobrancasFiltradas({ de, ate });
    if (emPdf && marca) {
      const tabelas = [];
      if (marcadas.includes('EXTRATO')) tabelas.push(tabelaDoExtrato(await extrato()));
      if (marcadas.includes('COBRANCAS')) tabelas.push(tabelaDasCobrancas(await cobrancas()));
      const resultado = mes && marcadas.includes('RESULTADO') ? await resultadoDoFinanceiro(mes) : null;
      await imprimir(documentoDoFinanceiro({ marca, logoDataUri: await logoComoDataUri(marca), periodo: tabelas.length ? periodo : resultado?.periodo ?? periodo, resultado, tabelas, emitidoEm: new Date() }));
      return;
    }
    const busca: Record<ParteDaExportacao, () => Promise<string>> = { RESULTADO: () => exportarResultadoDoFinanceiro(mes ?? undefined), EXTRATO: extrato, COBRANCAS: cobrancas };
    const textos = await Promise.all(marcadas.map((p) => busca[p]()));
    await baixarCsv(mes && marcadas.join() === 'RESULTADO' ? nomeDoCsvDoResultado(mes) : nomeDoCsv(de, ate), juntarCsv(textos));
    avisar('Arquivo gerado.', 'sucesso');
  };
  const baixar = () => {
    setBaixando(true);
    setErro(null);
    gerar().then(
      () => { setBaixando(false); aoFechar(); },
      (e: unknown) => { setBaixando(false); setErro(e); },
    );
  };
  const motivo = !periodo ? 'Escolha um mês ou um período.' : marcadas.length === 0 ? 'Escolha o que levar.' : undefined;

  return (
    <Folha visivel titulo="Exportar" aoFechar={aoFechar}
      rodape={<Botao rotulo="Baixar" Icone={Download} desabilitado={!!motivo} motivo={motivo} aoTocar={baixar} carregando={baixando} />}>
      <View style={{ gap: espaco(1.5) }}>
        <View style={{ gap: espaco(0.5) }}>
          <Texto variante="rotulo">Período</Texto>
          <SeletorDeMes rotulo="Período da exportação" escolha={escolha} hoje={hoje} aoEscolher={setEscolha} cheio />
          {periodo ? <Texto variante="pequeno">{dataParaTela(periodo.de)} a {dataParaTela(periodo.ate)}</Texto> : null}
        </View>
        <ChipsMultiplos rotulo="O que levar" opcoes={opcoes} marcados={marcadas} aoMudar={setPartes} />
        {mes ? null : <Texto variante="pequeno">O Resultado é de um mês só: escolha um mês para levá-lo.</Texto>}
        {comPdf ? <Escolha rotulo="Formato" opcoes={[{ valor: 'PDF' as const, rotulo: 'PDF' }, { valor: 'CSV' as const, rotulo: 'CSV para planilha' }]} valor={formato} aoMudar={setFormato} /> : null}
        <Texto variante="suave">
          Bom para mandar ao contador; confira com ele antes de usar para imposto. Cobranças e descrições podem ter nomes de alunos:
          guarde o arquivo com cuidado. O Extrato e as Cobranças ficam registrados na auditoria.
        </Texto>
        {!emPdf && avisoDaExportacao(painel) ? <Incompleto texto={avisoDaExportacao(painel)!} /> : null}
        {erro ? <MensagemErro texto={`O arquivo não foi gerado. ${textoDoErro(erro)}`} erro={erro} /> : null}
      </View>
    </Folha>
  );
}
