import { Info, ShieldCheck } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CicloDaAluna, TextosDasFases } from '../../api/tipos';
import {
  anelDoCiclo, momentoNaData, PERGUNTA_DO_PRIMEIRO_INICIO, previsaoDaAluna, ROTULO_DA_FASE, ROTULO_DO_MOMENTO, type ConfigDoCiclo, type FaseDoCiclo,
} from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { botaoDoCiclo, motivoParaNaoSalvarPeriodo } from '../../dominio/registroDoDiaDoCiclo';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { AnelDoCiclo } from '../../ui/AnelDoCiclo';
import { Botao } from '../../ui/Botao';
import { CampoData } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';

const CHAVE: Record<FaseDoCiclo, keyof TextosDasFases> = {
  MENSTRUAL: 'menstrual', FOLICULAR: 'folicular', OVULATORIA: 'ovulatoria', LUTEA: 'lutea',
};
const TAMANHO = 200;
/** O anel ao lado da previsão a partir daqui (cartão do computador); abaixo, um embaixo do outro. */
const LADO_A_LADO = TAMANHO + espaco(3) + 176;

interface Acoes {
  ocupado: boolean;
  aoComecar: (data: string) => void;
  /** Termina hoje, ou abre a edição do período para ela informar o fim. */
  aoTerminar: () => void;
  aoOutraData: () => void;
  aoMudarMomento: () => void;
}

/** O topo da tela: em que dia ela está e quando deve vir a próxima, ou o momento dela fora do Ciclo natural. */
export function CartaoDoAnel({ dados, config, ...acoes }: { dados: CicloDaAluna; config: ConfigDoCiclo } & Acoes) {
  const registros = dados.registros ?? [];
  const anel = anelDoCiclo(registros, config);
  if (!anel) return <CartaoDoMomento dados={dados} config={config} {...acoes} />;
  if (anel.motivo === PERGUNTA_DO_PRIMEIRO_INICIO) return <PrimeiroRegistro config={config} registros={registros} {...acoes} />;
  return <Anel dados={dados} config={config} anel={anel} {...acoes} />;
}

function Anel({ dados, config, anel, ocupado, aoComecar, aoTerminar, aoOutraData }: {
  dados: CicloDaAluna; config: ConfigDoCiclo; anel: NonNullable<ReturnType<typeof anelDoCiclo>>;
} & Acoes) {
  const [largura, setLargura] = useState(0);
  const registros = dados.registros ?? [];
  const { fase, diaDoCiclo, estimada } = anel.leitura;
  const previsao = previsaoDaAluna(registros, config, anel.motivo);
  const botao = botaoDoCiclo(registros, config);
  const textoDaFase = fase ? dados.textosDasFases?.[CHAVE[fase]]?.trim() : '';
  const lado = largura >= LADO_A_LADO;
  const alinhar = lado ? null : estilos.centro;
  return (
    <Cartao>
      <View style={lado ? estilos.lado : estilos.empilhado} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <AnelDoCiclo arcos={anel.arcos} diaDoCiclo={diaDoCiclo} tamanho={TAMANHO} espessura={12}>
          <Texto numerico style={estilos.dia}>{diaDoCiclo === null ? '—' : `Dia ${diaDoCiclo}`}</Texto>
          {fase ? <Texto style={estilos.fase}>{ROTULO_DA_FASE[fase]}</Texto> : null}
          {fase && !estimada ? null : <Texto variante="pequeno">{fase ? 'estimativa' : 'sem fase'}</Texto>}
        </AnelDoCiclo>
        <View style={[estilos.apoio, lado ? estilos.aoLado : null]}>
          <View style={estilos.previsao}>
            {previsao.rotulo ? <Texto variante="suave" style={alinhar}>{previsao.rotulo}</Texto> : null}
            <Texto variante="bloco" numerico style={alinhar}>{previsao.destaque}</Texto>
            {previsao.detalhe ? <Texto variante="pequeno" numerico style={alinhar}>{previsao.detalhe}</Texto> : null}
            {botao?.acao === 'INFORMAR_FIM' ? <Texto variante="pequeno" style={alinhar}>Esta menstruação ainda está sem data de fim.</Texto> : null}
          </View>
          <View style={lado ? estilos.emPilha : estilos.emLinha}>
            {botao ? (
              <Botao rotulo={botao.acao === 'COMECOU' ? 'Começou hoje' : botao.acao === 'TERMINOU' ? 'Terminou hoje' : 'Informar quando terminou'}
                rotuloAcessivel={botao.acao === 'COMECOU' ? 'Começou hoje: registrar o início da menstruação' : botao.acao === 'TERMINOU' ? 'Terminou hoje: registrar o fim da menstruação' : undefined}
                carregando={ocupado} aoTocar={() => (botao.acao === 'COMECOU' ? aoComecar(config.hoje) : aoTerminar())} style={lado ? estilos.cheio : estilos.cresce} />
            ) : null}
            <Botao rotulo="Outra data" rotuloAcessivel="Outra data: registrar uma menstruação em outra data" tipo="secundario" aoTocar={aoOutraData}
              style={lado ? estilos.cheio : botao ? null : estilos.cresce} />
          </View>
        </View>
      </View>
      {textoDaFase ? <TextoFormatado texto={textoDaFase} /> : null}
    </Cartao>
  );
}

/** Ligou e ainda não registrou: a primeira data é tudo o que falta para a tela servir. */
function PrimeiroRegistro({ config, registros, ocupado, aoComecar }: { config: ConfigDoCiclo; registros: readonly { inicio: string; fim: string | null }[] } & Acoes) {
  const [valor, setValor] = useState('');
  const inicio = dataDaTela(valor);
  const erro = inicio ? motivoParaNaoSalvarPeriodo({ inicio, fim: inicio }, registros, config) : null;
  return (
    <Cartao>
      <Texto variante="bloco" nivel={2}>{PERGUNTA_DO_PRIMEIRO_INICIO}</Texto>
      <CampoData rotulo="Data do início" valor={valor} aoMudar={setValor} erro={erro} />
      <View style={estilos.emLinha}>
        <Botao rotulo="Salvar data" desabilitado={!inicio || !!erro} motivo={inicio ? undefined : 'Informe a data do início.'} carregando={ocupado}
          aoTocar={() => { if (inicio) aoComecar(inicio); }} />
        <Botao rotulo="Começou hoje" tipo="secundario" desabilitado={ocupado} aoTocar={() => aoComecar(config.hoje)} />
      </View>
    </Cartao>
  );
}

function CartaoDoMomento({ dados, config, ocupado, aoTerminar, aoMudarMomento }: { dados: CicloDaAluna; config: ConfigDoCiclo } & Acoes) {
  const { cores } = useTema();
  const momento = momentoNaData(config.momentos, config.hoje);
  const botao = botaoDoCiclo(dados.registros ?? [], config);
  if (!momento) return null;
  return (
    <Cartao>
      <View style={estilos.momento}>
        <View aria-hidden style={[estilos.icone, { backgroundColor: cores.superficie3 }]}><ShieldCheck size={20} color={cores.texto} /></View>
        <View style={estilos.textos}>
          <Texto variante="suave">Meu momento</Texto>
          <Texto variante="bloco" nivel={2}>{ROTULO_DO_MOMENTO[momento.tipo]}</Texto>
          <Texto variante="suave" numerico>desde {dataParaTela(momento.inicio)}</Texto>
        </View>
        <Botao rotulo="Mudar" rotuloAcessivel="Mudar o meu momento" tipo="secundario" aoTocar={aoMudarMomento} />
      </View>
      <Nota>Sem fase nem previsão neste momento. O registro do dia continua.</Nota>
      {botao ? <Botao rotulo={botao.acao === 'TERMINOU' ? 'Terminou hoje' : 'Informar quando terminou'} tipo="secundario" carregando={ocupado} aoTocar={aoTerminar} /> : null}
    </Cartao>
  );
}

/** Frase de apoio com o ⓘ: a mesma do momento e do aviso da estimativa. */
export function Nota({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.nota}>
      <View aria-hidden style={estilos.iconeDaNota}><Info size={16} color={cores.textoSuave} /></View>
      <Texto variante="pequeno" style={estilos.textoDaNota}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  lado: { flexDirection: 'row', alignItems: 'center', gap: espaco(3) },
  empilhado: { alignItems: 'center', gap: espaco(2) },
  dia: { fontFamily: fontes.semi, fontSize: 30, lineHeight: 36 },
  fase: { fontFamily: fontes.semi },
  apoio: { alignSelf: 'stretch', gap: espaco(2) },
  aoLado: { flex: 1, minWidth: 0, alignSelf: 'center' },
  previsao: { gap: 2 },
  centro: { textAlign: 'center' },
  emLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  emPilha: { gap: espaco(1) },
  cresce: { flexGrow: 1 },
  cheio: { alignSelf: 'stretch' },
  momento: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
  icone: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  nota: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  iconeDaNota: { paddingTop: 1 },
  textoDaNota: { flex: 1 },
});
