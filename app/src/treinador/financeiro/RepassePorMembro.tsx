import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Percent } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { LinhaDoRepasse, RepasseResponse } from '../../api/financeiroTipos';
import { definirRepasse, previaDoRepasse, repasseDoMes } from '../../api/rotas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { CHAVES_DO_EXTRATO, comOPeriodoDoExtrato, extratoParaEndereco, lerExtratoDoEndereco, mesDoResultado } from '../../dominio/filtrosDoFinanceiro';
import { centavosParaTela, mascaraDeNumero } from '../../dominio/formatos';
import { mesDoResultadoPorExtenso } from '../../dominio/movimentacoes';
import {
  AJUDA_DOS_MESES, AVISO_DO_REPASSE, mesesDoRepasseParaTela, percentualDigitado, repasseParaTela, textoDoPercentual, textoDoRepasse,
} from '../../dominio/reajusteERepasse';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useAtorEquipe } from '../equipe/useAtorEquipe';
import { ResumoDeValores } from './ResumoDeValores';

/**
 * Repasse por membro (item 24 parte 4): só relatório. O mês é o do Extrato (as mesmas chaves do endereço). O "Recebido" é o da
 * Visão geral e as linhas somam ele; a conta é toda da API. Sem porcentagem é "—", nunca zero.
 */
export function RepassePorMembro({ podeAlterar }: { podeAlterar: boolean }) {
  const hoje = useHojeEmBrasilia();
  const filtros = lerExtratoDoEndereco(useLocalSearchParams<Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], string>>>(), hoje);
  const mes = mesDoResultado(filtros, hoje);
  const leitura = useCarregar(`repasse|${mes}`, () => repasseDoMes(mes));
  const { recarregar } = leitura;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  // Só o Administrador muda a porcentagem (a API confere).
  const { administrador } = useAtorEquipe();
  const [editando, setEditando] = useState<LinhaDoRepasse | null>(null);
  const dados = leitura.dados;
  const esmaecido = leitura.dadosDeOutraChave ? estilos.esmaecido : null;

  return (
    <View style={estilos.coluna}>
      {dados ? (
        <View style={esmaecido}>
          <ResumoDeValores partes={[{ rotulo: 'Recebido', valorCentavos: dados.recebidoCentavos }, { rotulo: 'Repasse', valorCentavos: dados.repasseCentavos }]} />
        </View>
      ) : null}
      <View style={estilos.topo}>
        <SeletorDeMes rotulo="Mês do repasse" escolha={{ mes }} hoje={hoje} ateOMes={hoje.slice(0, 7)} cheio={celular}
          aoEscolher={(e) => router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco(comOPeriodoDoExtrato(filtros, e))))} />
      </View>
      <Texto variante="suave">{AVISO_DO_REPASSE}</Texto>
      {leitura.erro ? <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && leitura.carregando ? <Esqueleto /> : null}
      {dados ? <View style={esmaecido}><Membros dados={dados} podeAlterar={podeAlterar && administrador && !leitura.dadosDeOutraChave} aoEditar={setEditando} /></View> : null}
      {editando && dados ? (
        // Ao fechar, sempre relê: depois de uma recusa (porcentagem definida em outro lugar) a linha na tela está velha.
        <FolhaDaPorcentagem linha={editando} mes={dados.mes} aoFechar={() => { setEditando(null); recarregar(); }} />
      ) : null}
    </View>
  );
}

function Membros({ dados, podeAlterar, aoEditar }: { dados: RepasseResponse; podeAlterar: boolean; aoEditar: (l: LinhaDoRepasse) => void }) {
  if (dados.linhas.length === 0) return <Vazio titulo="Ninguém na equipe" texto="Os membros da equipe aparecem aqui." />;
  return (
    <Cartao titulo={`Repasse de ${mesDoResultadoPorExtenso(dados.mes)}`} resumo={dados.parcial ? 'Mês em andamento: conta até hoje.' : 'Mês fechado: a porcentagem só muda do mês atual em diante.'}>
      <View role="list" aria-label="Repasse por membro" style={estilos.lista}>
        {repasseParaTela(dados).map((l, i) => (
          <View key={l.chave} role="listitem" aria-label={`${l.nome}. Recebido ${l.recebido}, porcentagem ${l.percentual}, repasse ${l.repasse}`} style={estilos.membro}>
            <View style={estilos.nome}>
              <Texto variante="rotulo">{l.nome}</Texto>
              <Texto variante="pequeno">{l.detalhe}</Texto>
            </View>
            <CamposEmLinha>
              <CampoLeitura rotulo="Recebido" valor={l.recebido} numerico />
              <CampoLeitura rotulo="Porcentagem" valor={l.percentual} numerico />
              <CampoLeitura rotulo="Repasse" valor={l.repasse} numerico />
            </CamposEmLinha>
            {podeAlterar && dados.parcial && l.usuarioId ? (
              <View style={estilos.acao}>
                <Botao rotulo="Porcentagem" rotuloAcessivel={`Porcentagem de ${l.nome}`} tipo="secundario" Icone={Percent} aoTocar={() => aoEditar(dados.linhas[i])} />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </Cartao>
  );
}

/**
 * Muda a porcentagem de um membro: o antes é a linha na tela, o depois vem da API, e só o botão grava. Na primeira definição a
 * API manda também os meses de onde ela pode valer, e a tela pergunta, com o atual marcado.
 */
function FolhaDaPorcentagem({ linha, mes, aoFechar }: { linha: LinhaDoRepasse; mes: string; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const usuarioId = linha.usuarioId!;
  const [texto, setTexto] = useState(linha.percentual === null ? '' : String(linha.percentual).replace('.', ','));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const { valor, erro: erroDoCampo } = percentualDigitado(texto);
  const mudou = !erroDoCampo && valor !== linha.percentual;
  const chavePedida = mudou ? String(valor) : null;
  const chave = useAtrasado(chavePedida, 400);
  const previa = useCarregar(chave, (c) => previaDoRepasse(usuarioId, mes, c === 'null' ? null : Number(c)));
  // Enquanto a resposta é de outra porcentagem, nunca o número velho.
  const depois = chavePedida !== null && chave === chavePedida && !previa.carregando ? previa.dados : undefined;
  // Os meses não mudam com a porcentagem: ficam na tela enquanto recalcula (os valores, não).
  const meses = mudou ? previa.dados?.meses ?? [] : [];
  const aPartirDe = (meses.find((m) => m.mes === escolhido) ?? meses[0])?.mes;

  // Gravar o mesmo valor de novo (e o mesmo mês) não muda nada na API, então o segundo toque e o tentar de novo são seguros.
  const salvar = () => {
    setEnviando(true);
    setErro(null);
    definirRepasse(usuarioId, valor, aPartirDe).then(() => { avisar('Porcentagem salva.', 'sucesso'); aoFechar(); }, (e: unknown) => { setEnviando(false); setErro(textoDoErro(e)); });
  };

  return (
    <Folha visivel titulo={`Porcentagem de ${linha.nome}`} aoFechar={() => { if (!enviando) aoFechar(); }} largura={480}
      statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
          <Botao rotulo="Salvar porcentagem" carregando={enviando} desabilitado={!depois}
            motivo={erroDoCampo ? 'Corrija a porcentagem.' : !mudou ? 'Mude a porcentagem para ver o antes e o depois.' : previa.erro ? 'Veja o aviso acima.' : 'Calculando o antes e o depois…'}
            aoTocar={salvar} />
        </>
      )}>
      <View style={estilos.coluna}>
        <Campo numerico rotulo="Porcentagem do recebido" valor={texto} aoMudar={(t) => { if (!enviando) setTexto(mascaraDeNumero(t, 2)); }} sufixo="%" placeholder="0,00"
          keyboardType="decimal-pad" inputMode="decimal" maxLength={6} erro={erroDoCampo}
          ajuda={aPartirDe ? 'De 0 a 100. Em branco, tira a porcentagem.' : 'De 0 a 100, do mês atual em diante. Em branco, tira a porcentagem.'} />
        <CampoLeitura rotulo={`Recebido em ${mesDoResultadoPorExtenso(mes)}`} valor={centavosParaTela(linha.recebidoCentavos)} numerico />
        <CamposEmLinha>
          <CampoLeitura rotulo="Antes" valor={`${textoDoPercentual(linha.percentual)} · ${textoDoRepasse(linha.repasseCentavos)}`} numerico />
          <CampoLeitura rotulo="Depois" valor={depois ? `${textoDoPercentual(depois.percentual)} · ${textoDoRepasse(depois.repasseCentavos)}` : '—'} numerico />
        </CamposEmLinha>
        {previa.erro && !previa.carregando && mudou ? <MensagemErro texto={textoDoErro(previa.erro)} erro={previa.erro} tentarDeNovo={previa.recarregar} /> : null}
        {aPartirDe ? (
          <View style={estilos.meses}>
            <EscolhaEmCartoes rotulo="A partir de qual mês?" opcoes={mesesDoRepasseParaTela(meses, !!depois)} valor={aPartirDe}
              aoMudar={(m) => { if (!enviando) setEscolhido(m); }} />
            <Texto variante="suave">{AJUDA_DOS_MESES}</Texto>
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  esmaecido: { opacity: 0.6 },
  lista: { gap: espaco(3) },
  membro: { gap: espaco(1) },
  nome: { gap: espaco(0.25) },
  acao: { flexDirection: 'row' },
  meses: { gap: espaco(1) },
});
