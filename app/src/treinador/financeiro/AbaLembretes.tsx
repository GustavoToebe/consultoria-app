import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch } from '../../components/ui/switch';
import type { Lembretes } from '../../api/financeiroTipos';
import { buscarLembretes, salvarLembretes } from '../../api/rotas';
import { VAO_DAS_COLUNAS } from '../../dominio/colunasDosLembretes';
import {
  atrasoParaTela, corpoDoAtraso, FAIXA_DA_PAUSA_AUTOMATICA, FAIXA_DO_AVISO_DE_ATRASO, lerDiasDoAtraso, statusDosLembretes, textoDaLinhaDoTempo,
  type AtrasoNaTela, type FaixaDeDias,
} from '../../dominio/lembretesDeCobranca';
import { alternarMomento, diasLembrados, type DiasDosLembretes } from '../../dominio/telaDosLembretes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { avisoDeConflito, ehConflito } from './comum';
import { CartoesDoAtraso } from './lembretes/CartaoDoAtraso';
import { MomentosDosLembretes } from './lembretes/MomentosDosLembretes';
import { useRemetenteDoEmail } from './lembretes/PreviaDoEmail';
import { QuemRecebe } from './lembretes/QuemRecebe';

const TITULO = 'Lembretes por e-mail';
const ROTULO_PRINCIPAL = 'Mandar lembretes por e-mail';
const MOTIVO_DESLIGADOS = 'Ligue os lembretes para escolher quando mandar.';
const MOTIVO_SEM_PERMISSAO = 'Para mudar os lembretes, peça a quem administra o financeiro.';
const MOTIVO_SEM_PERMISSAO_DO_AVISO = 'Para mudar este aviso, peça também a permissão Regras de atenção.';
const MOTIVO_DIAS_DO_ATRASO = 'Confira os dias de atraso.';

/**
 * Lembretes de cobrança por e-mail (28/11; reorganizada em 11/12, pedido do Gustavo, só visual e organização: as regras de
 * envio, de atraso e de pausa, o texto dos e-mails e os valores gravados não mudaram). Uma pilha de linhas na largura da área:
 * 1. "Lembretes por e-mail": o selo e o interruptor geral no cabeçalho e, no corpo, os três momentos em colunas
 *    (`lembretes/MomentosDosLembretes`: interruptor, dias e a prévia do e-mail de cada um; cada ajuste num lugar só). Com o
 *    geral desligado, as colunas ficam apagadas e o momento ligado diz "Ligado quando ativar";
 * 2. "Atraso": o aviso ao treinador e a pausa automática, dois cartões lado a lado (`lembretes/CartaoDoAtraso`);
 * 3. "Quem recebe e por onde".
 * Salvar pelo rodapé fixo das telas da consultoria (`RodapeDeSalvar`), só com alteração; Cancelar volta ao salvo. Tudo num
 * `PUT`; o aviso de atraso só vai quando mudou aqui, porque é a mesma regra das Regras de atenção.
 * Ler com `FINANCEIRO_LER`, mudar com `FINANCEIRO_ALTERAR`; o aviso de atraso pede também `REGRA_ATENCAO_ALTERAR`. Nada é
 * enviado por esta tela. A mesma peça na tela Financeiro e em Configurações.
 */
export function AbaLembretes({ podeAlterar }: { podeAlterar: boolean }) {
  const { dados, erro, carregando, recarregar, definir } = useCarregar('lembretes-de-cobranca', () => buscarLembretes());
  return (
    <View style={estilos.coluna}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {/* A chave é a versão e o aviso de atraso (a regra muda sem mexer na versão): o formulário nasce de novo, sem resto de alteração. */}
      {dados ? <Formulario key={`${dados.versao ?? 'novo'}|${dados.atrasoAvisoLigado}|${dados.atrasoAvisoDias}`} dados={dados} podeAlterar={podeAlterar} aoMudar={definir} aoRecarregar={recarregar} /> : null}
    </View>
  );
}

function Formulario({ dados, podeAlterar, aoMudar, aoRecarregar }: {
  dados: Lembretes;
  podeAlterar: boolean;
  aoMudar: (novo: Lembretes) => void;
  aoRecarregar: () => void;
}) {
  const { avisar } = useAviso();
  const podeRegra = useSessao().pode('REGRA_ATENCAO_ALTERAR');
  const { cores } = useTema();
  const remetente = useRemetenteDoEmail();
  const area = useAreaDaTela();
  const salvos: DiasDosLembretes = { diasAntes: dados.diasAntes, noDia: dados.noDia, diasDepois: dados.diasDepois };
  const [ligado, setLigado] = useState(dados.ligado);
  const [dias, setDias] = useState<DiasDosLembretes>(salvos);
  const [lembrados, setLembrados] = useState(() => diasLembrados(salvos));
  const [atraso, setAtraso] = useState<AtrasoNaTela>(() => atrasoParaTela(dados));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const inicio = useRef<View>(null);

  const doServidor = errosPorCampo(erro);
  const doAtraso = corpoDoAtraso(atraso, dados);
  const atrasoComErro = Object.keys(doAtraso.erros).length > 0;
  const atrasoMudou = atrasoComErro || doAtraso.corpo.atrasoAvisoLigado !== dados.atrasoAvisoLigado || doAtraso.corpo.atrasoAvisoDias !== dados.atrasoAvisoDias
    || doAtraso.corpo.pausaAutomaticaLigada !== dados.pausaAutomaticaLigada || doAtraso.corpo.pausaAutomaticaDias !== dados.pausaAutomaticaDias;
  // Sem linha gravada (`versao` nula) vale o padrão do servidor, que é o que a tela mostra: sem mudança, sem rodapé.
  const mudou = podeAlterar && (atrasoMudou || ligado !== dados.ligado || dias.noDia !== dados.noDia || dias.diasAntes !== dados.diasAntes || dias.diasDepois !== dados.diasDepois);
  const naTela: DiasDosLembretes = podeAlterar ? dias : salvos;
  const ligadoNaTela = podeAlterar ? ligado : dados.ligado;
  const bloqueado = !podeAlterar || !ligado;
  const motivo = !podeAlterar ? MOTIVO_SEM_PERMISSAO : !ligado ? MOTIVO_DESLIGADOS : undefined;

  const mudarDias = (novo: DiasDosLembretes) => {
    setDias(novo);
    setLembrados((l) => diasLembrados(novo, l));
  };

  const cancelar = () => {
    setLigado(dados.ligado);
    setDias(salvos);
    setLembrados(diasLembrados(salvos));
    setAtraso(atrasoParaTela(dados));
    setErro(null);
    // O rodapé some com os botões: o foco vai ao começo da configuração.
    requestAnimationFrame(() => inicio.current?.focus());
  };

  const salvar = () => {
    if (enviando || atrasoComErro) return;
    setEnviando(true);
    setErro(null);
    const { atrasoAvisoLigado, atrasoAvisoDias, ...pausa } = doAtraso.corpo;
    const aviso = atrasoAvisoLigado !== dados.atrasoAvisoLigado || atrasoAvisoDias !== dados.atrasoAvisoDias
      ? { atrasoAvisoLigado, atrasoAvisoDias } : {};
    salvarLembretes({ ligado, ...dias, ...pausa, ...aviso, versao: dados.versao }).then(
      (novo) => {
        setEnviando(false);
        avisar('Lembretes salvos.', 'sucesso');
        aoMudar(novo);
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          avisar(avisoDeConflito('Os lembretes foram alterados'), 'neutro');
          aoRecarregar();
          return;
        }
        setErro(e);
      },
    );
  };

  const erroGeral = erro && Object.keys(doServidor).length === 0 ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null;

  // Cabeçalho: o estado em selo (verde só ligado; desligado é neutro) e o interruptor geral à direita.
  const selos = (
    <View style={estilos.selos}>
      <Selo texto={ligadoNaTela ? 'Ligados' : 'Desligados'} tipo={ligadoNaTela ? 'sucesso' : 'neutro'} pilula />
      {!dados.emailDisponivel ? <Selo texto="E-mail do app desligado" tipo="atencao" /> : null}
    </View>
  );
  const interruptor = podeAlterar ? <Switch checked={ligado} onCheckedChange={setLigado} accessibilityLabel={ROTULO_PRINCIPAL} /> : undefined;
  // Uma linha só sobre as colunas: o resumo com os lembretes ligados (região viva), senão o porquê de tudo estar apagado.
  const linhaDeEstado = !podeAlterar ? MOTIVO_SEM_PERMISSAO : !ligado ? MOTIVO_DESLIGADOS : textoDaLinhaDoTempo(naTela);

  const mudarAtraso = (novo: AtrasoNaTela) => {
    // Desligar com um número que não se lê volta o campo ao salvo: o campo apagado nunca guarda um valor inválido.
    const salvo = atrasoParaTela(dados);
    const vale = (texto: string, faixa: FaixaDeDias) => 'dias' in lerDiasDoAtraso(texto, faixa);
    setAtraso({
      ...novo,
      avisoDias: novo.avisoLigado || vale(novo.avisoDias, FAIXA_DO_AVISO_DE_ATRASO) ? novo.avisoDias : salvo.avisoDias,
      pausaDias: novo.pausaLigada || vale(novo.pausaDias, FAIXA_DA_PAUSA_AUTOMATICA) ? novo.pausaDias : salvo.pausaDias,
    });
  };

  return (
    // As colunas saem da área da `Tela`: invisível até a primeira medida dela, para não saltar de uma coluna para várias.
    <View style={[estilos.linhas, area.largura === 0 ? estilos.semMedida : null]}>
      <Cartao titulo={TITULO} aoLadoDoTitulo={selos} descricao={statusDosLembretes(ligadoNaTela, dados.emailDisponivel)} acoes={interruptor}>
        <View ref={inicio} tabIndex={-1} style={estilos.topoDoCorpo}>
          <View aria-live="polite"><Texto variante="suave" cor={cores.texto}>{linhaDeEstado}</Texto></View>
          <Texto variante="pequeno">Exemplo com dados fictícios. Nada é enviado daqui.</Texto>
        </View>
        <MomentosDosLembretes geralLigado={ligadoNaTela} dias={naTela} lembrados={lembrados} remetente={remetente}
          desabilitado={bloqueado} motivo={motivo} aoAlternar={(tipo) => mudarDias(alternarMomento(dias, tipo, lembrados))}
          aoMudarDias={(chave, n) => mudarDias({ ...dias, [chave]: n })} erros={{ diasAntes: doServidor.diasAntes, diasDepois: doServidor.diasDepois }} />
        {erroGeral}
      </Cartao>
      <CartoesDoAtraso tela={podeAlterar ? atraso : atrasoParaTela(dados)} aoMudar={mudarAtraso} podeAlterar={podeAlterar} motivo={podeAlterar ? undefined : MOTIVO_SEM_PERMISSAO}
        semPermissaoDoAviso={podeAlterar && !podeRegra ? MOTIVO_SEM_PERMISSAO_DO_AVISO : undefined}
        erros={{
          atrasoAvisoDias: doAtraso.erros.atrasoAvisoDias ?? doServidor.atrasoAvisoDias ?? null,
          pausaAutomaticaDias: doAtraso.erros.pausaAutomaticaDias ?? doServidor.pausaAutomaticaDias ?? null,
        }} />
      <QuemRecebe />
      {podeAlterar ? <RodapeDeSalvar alterado={mudou} rotulo="Salvar" aoSalvar={salvar} salvando={enviando} motivo={atrasoComErro ? MOTIVO_DIAS_DO_ATRASO : null} aoCancelar={cancelar} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2), width: '100%' },
  // As linhas da tela com o vão das outras telas de Configurações (24).
  linhas: { gap: VAO_DAS_COLUNAS },
  semMedida: { opacity: 0 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  topoDoCorpo: { gap: espaco(0.5) },
});
