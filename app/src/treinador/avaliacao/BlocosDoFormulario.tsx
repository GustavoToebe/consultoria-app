import { useRouter } from 'expo-router';
import { CalendarPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeIso } from '../../aluno/useDiaDeHoje';
import type { BlocosDoFormulario, ConfiguracaoDaAvaliacao } from '../../api/avaliacaoFisicaTipos';
import { opcoesDeQuestionario, pedirColetaDeAvaliacao, salvarConfiguracaoDaAvaliacao } from '../../api/rotas';
import { OPCOES_DE_UNIDADE, rotuloDaMedida, VISTAS } from '../../dominio/avaliacaoFisica';
import { GRUPOS_DE_MEDIDAS } from '../../dominio/comparacaoDeAvaliacoes';
import { dataDaTela, dataParaTela, hojeIso } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { CampoData } from '../../ui/Campos';
import { ChipsDeUmaOpcao, ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const INSTRUCOES_MAXIMO = 1000;

/** Perímetros por grupo, vistas, unidade, vídeo e instruções: o mesmo bloco na configuração e no pedido de coleta. */
function EscolhaDeBlocos({ valor, aoMudar, comFotos, erros }: {
  valor: BlocosDoFormulario; aoMudar: (v: BlocosDoFormulario) => void; comFotos: boolean; erros: Record<string, string>;
}) {
  return (
    <View style={estilos.bloco}>
      {GRUPOS_DE_MEDIDAS.map((g) => (
        <ChipsMultiplos key={g.id} rotulo={g.titulo} opcoes={g.campos.map((c) => ({ valor: c, rotulo: rotuloDaMedida(c) }))}
          marcados={valor.medidas.filter((m) => g.campos.includes(m))}
          aoMudar={(doGrupo) => aoMudar({ ...valor, medidas: [...valor.medidas.filter((m) => !g.campos.includes(m)), ...doGrupo] })} />
      ))}
      {erros.medidas ? <MensagemErro texto={erros.medidas} /> : null}
      {comFotos ? (
        <ChipsMultiplos rotulo="Fotos por vista" opcoes={VISTAS.map((v) => ({ valor: v.vista, rotulo: v.rotulo }))}
          marcados={valor.vistas} aoMudar={(vistas) => aoMudar({ ...valor, vistas })} />
      ) : null}
      <ChipsDeUmaOpcao rotulo="Unidade" opcoes={OPCOES_DE_UNIDADE} valor={valor.unidade} aoMudar={(unidade) => aoMudar({ ...valor, unidade })} />
      <Campo rotulo="Link do vídeo de instrução (opcional)" valor={valor.videoUrl ?? ''} aoMudar={(t) => aoMudar({ ...valor, videoUrl: t })}
        placeholder="https://" autoCapitalize="none" autoCorrect={false} inputMode="url" erro={erros.videoUrl}
        ajuda="Um vídeo seu explicando como medir e fotografar. Abre fora do app." />
      <CampoQueCresce rotulo="Instruções (opcional)" valor={valor.instrucoes ?? ''} aoMudar={(t) => aoMudar({ ...valor, instrucoes: t })}
        maxLength={INSTRUCOES_MAXIMO} linhas={2} maximoDeLinhas={8} erro={erros.instrucoes} />
    </View>
  );
}

const limpos = (b: BlocosDoFormulario): BlocosDoFormulario => ({
  medidas: b.medidas, vistas: b.vistas, unidade: b.unidade, videoUrl: b.videoUrl?.trim() || null, instrucoes: b.instrucoes?.trim() || null,
});

/** O padrão da consultoria para o formulário e para os pedidos de coleta. */
export function FolhaBlocos({ config, aoFechar, aoSalvar }: {
  config: ConfiguracaoDaAvaliacao; aoFechar: () => void; aoSalvar: (c: ConfiguracaoDaAvaliacao) => void;
}) {
  const [valor, setValor] = useState<BlocosDoFormulario>(config);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const erros = errosPorCampo(erro);
  const salvar = () => {
    setSalvando(true);
    setErro(null);
    salvarConfiguracaoDaAvaliacao({ ...limpos(valor), versao: config.versao, fotosHabilitadas: config.fotosHabilitadas })
      .then(aoSalvar, (e: unknown) => {
        setSalvando(false);
        setErro(e);
      });
  };
  return (
    <Folha visivel largura={LARGURA_FOLHA_LARGA} titulo="Blocos do formulário" aoFechar={aoFechar}
      rodape={<><Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} /><Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} /></>}>
      <Texto variante="suave">O que aparece na nova avaliação e vem marcado ao pedir uma coleta. Vale para a consultoria toda.</Texto>
      <EscolhaDeBlocos valor={valor} aoMudar={setValor} comFotos={config.fotosHabilitadas} erros={erros} />
      {erro && !Object.keys(erros).length ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

const SEM_QUESTIONARIO = '';

/** Pede ao aluno uma nova coleta: agora ou programada (reavaliação), com vídeo, instruções e um questionário opcional. */
export function FolhaPedirColeta({ alunoId, config, aoFechar, aoPedido }: {
  alunoId: string; config: ConfiguracaoDaAvaliacao; aoFechar: () => void; aoPedido: (programada: boolean) => void;
}) {
  const hoje = useHojeIso();
  const { pode } = useSessao();
  const router = useRouter();
  const [valor, setValor] = useState<BlocosDoFormulario>(config);
  const [quando, setQuando] = useState(dataParaTela(hojeIso()));
  const [questionario, setQuestionario] = useState(SEM_QUESTIONARIO);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const podeQuestionario = pode('ANAMNESE_ALTERAR');
  const questionarios = useCarregar(podeQuestionario ? 'questionarios-da-coleta' : null, () => opcoesDeQuestionario('ANAMNESE'));
  const dataIso = dataDaTela(quando);
  const erros = errosPorCampo(erro);
  // A anamnese sai na hora, então não acompanha um pedido programado.
  const programada = (dataIso ?? '') > hoje;
  const pedir = () => {
    setEnviando(true);
    setErro(null);
    pedirColetaDeAvaliacao(alunoId, { ...limpos(valor), disponivelEm: dataIso ?? null, questionarioId: programada ? null : questionario || null })
      .then(() => aoPedido(programada), (e: unknown) => {
        setEnviando(false);
        setErro(e);
      });
  };
  return (
    <Folha visivel largura={LARGURA_FOLHA_LARGA} titulo="Pedir nova coleta" aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Pedir ao aluno" aoTocar={pedir} carregando={enviando} desabilitado={dataIso === undefined} />
      </>}>
      <Texto variante="suave">O aluno preenche no app (ou por um convite) e você revisa antes de entrar no histórico.</Texto>
      <View style={estilos.quando}>
        <View style={estilos.data}>
          <CampoData rotulo="A partir de" nome="Disponível a partir de" valor={quando} aoMudar={setQuando} erro={erros.disponivelEm} />
        </View>
        <Texto variante="pequeno" style={estilos.ajuda}>Hoje pede agora. Uma data futura programa a reavaliação: o aluno vê a partir do dia.</Texto>
      </View>
      <EscolhaDeBlocos valor={valor} aoMudar={setValor} comFotos={config.fotosHabilitadas} erros={erros} />
      {podeQuestionario && questionarios.dados?.length ? programada ? (
        <Texto variante="pequeno">O questionário só vai junto em um pedido para hoje. Numa data futura, envie-o no dia.</Texto>
      ) : (
        <EscolhaSuspensa rotulo="Questionário junto (opcional)" valor={questionario} aoMudar={setQuestionario} titulo="Escolher o questionário"
          opcoes={[{ valor: SEM_QUESTIONARIO, rotulo: 'Nenhum' }, ...questionarios.dados.map((q) => ({ valor: q.id, rotulo: q.nome }))]}
          rotuloDaBusca="Buscar questionário" textoVazio="Nenhum questionário encontrado." />
      ) : null}
      {pode('AGENDA_ALTERAR') ? (
        <Botao rotulo="Marcar avaliação presencial na agenda" tipo="fantasma" Icone={CalendarPlus} style={estilos.aoComeco}
          aoTocar={() => { aoFechar(); router.push('/treinador/agenda?novo=1'); }} />
      ) : null}
      {erro && !Object.keys(erros).length ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  quando: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  data: { width: 200, maxWidth: '100%' },
  ajuda: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  aoComeco: { alignSelf: 'flex-start' },
});
