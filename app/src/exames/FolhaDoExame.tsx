import { CircleAlert, Eye, FileText, ScanText, ServerCog, ShieldCheck, UserRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { doMesmoDono } from '../api/dono';
import type { ColetaLida, Exame, FonteDeExames, PropostaDoExame, SerieDoMarcador } from '../api/exames';
import {
  analisarRascunho, avisoDeArquivosDemais, avisoDeExameRepetido, AVISO_DOS_VALORES, AVISOS_DA_LEITURA_POR_IA, AVISOS_DA_PROPOSTA, DICA_DA_DATA_DA_COLETA,
  erroDoTamanhoDaLeitura, exameRepetido, laboratoriosConhecidos, LIMITES_DO_EXAME, marcadoresConhecidos, NADA_LIDO_NO_LAUDO, outraDataNoLaudo, PRIVACIDADE_DO_EXAME, rascunhoAlterado,
  rascunhoDaProposta, rascunhoDoExame, rascunhoVazio, rotuloDaColeta, SELO_DE_PRIVACIDADE, ultimoComMarcadores, type RascunhoDoExame,
} from '../dominio/exames';
import { dataDaTela, dataParaTela, plural, somarDias } from '../dominio/formatos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { acompanharLeitura, esquecerLeitura } from '../servicos/leitura';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, RAIO_CONTROLE } from '../tema/tokens';
import { AtalhoDeData } from '../ui/AtalhoDeData';
import { Botao } from '../ui/Botao';
import { CampoLeitura } from '../ui/CampoLeitura';
import { CampoData } from '../ui/Campos';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { AvisoSairSemSalvar } from '../ui/GuardaDeSaida';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { CampoComSugestoes } from './CampoComSugestoes';
import { prepararArquivo, type ArquivoEscolhido, type Candidato } from './escolherArquivoDoExame';
import { AnexarLaudo, ArquivosDoLaudo, mensagemDoArquivo } from './LaudoDoExame';
import { TabelaDeMarcadores } from './TabelaDeMarcadores';
import { ValoresDoExame } from './ValoresDoExame';

interface Props {
  fonte: FonteDeExames;
  /** `null` = exame novo. */
  exame: Exame | null;
  /** Quem não altera (só leitura da equipe, ou o aluno depois de conferido) e quem só abriu para ver o laudo. */
  somenteLeitura?: boolean;
  /** A leitura de um exame salvo, para conferir já ao abrir. */
  proposta?: PropostaDoExame;
  /** A leitura do laudo pode ir ao provedor de IA (sem isso, só o PDF com texto é lido). */
  leituraPorIa: boolean;
  /** Os exames e o histórico do aluno: o repetido, o "último exame" e o resultado anterior saem daqui. */
  exames: readonly Exame[];
  series: readonly SerieDoMarcador[];
  arquivoHabilitado: boolean;
  /** "Já existe um exame em 10/12. Abrir aquele?" */
  aoAbrir: (exame: Exame) => void;
  /** `mudou`: algo já foi gravado (o exame entrou, mas um arquivo falhou); a lista recarrega. */
  aoFechar: (mudou: boolean) => void;
  aoSalvar: (mensagem: string) => void;
}

/**
 * A folha do exame de sangue: cadastrar, corrigir, conferir a leitura por IA e, com `somenteLeitura`, só ver. Uma folha só, com o
 * título, a privacidade e o rodapé fixos. O texto dos valores vai como o laudo traz (vírgula, "<", "não reagente"): quem lê o
 * número é a API. Nada daqui vai a log: é dado de saúde.
 */
export function FolhaDoExame(props: Props) {
  return props.somenteLeitura && props.exame ? <LeituraDoExame {...props} exame={props.exame} /> : <EdicaoDoExame {...props} />;
}

function PrivacidadeDoExame({ daEquipe }: { daEquipe: boolean }) {
  const textos = PRIVACIDADE_DO_EXAME[daEquipe ? 'equipe' : 'aluno'];
  return <SeloDePrivacidade texto={SELO_DE_PRIVACIDADE} dica={textos.join(' ')} itens={comIcones(textos, [Eye, ServerCog, UserRound])} />;
}

function LeituraDoExame({ fonte, exame, aoFechar }: Props & { exame: Exame }) {
  const fechar = () => aoFechar(false);
  return (
    <Folha visivel titulo="Exame de sangue" aoFechar={fechar} largura={LARGURA_EDITOR} telaCheiaNoCelular acaoNoTopo={<PrivacidadeDoExame daEquipe={fonte.daEquipe} />}
      rodape={<Botao rotulo="Fechar" tipo="secundario" aoTocar={fechar} />}>
      <View style={estilos.duas}>
        <View style={estilos.metade}><CampoLeitura rotulo="Data da coleta" valor={dataParaTela(exame.dataColeta)} numerico /></View>
        <View style={estilos.metade}><CampoLeitura rotulo="Laboratório" valor={exame.laboratorio} /></View>
      </View>
      <View style={estilos.secao}>
        <Texto variante="subtitulo" nivel={3}>Laudo</Texto>
        {exame.arquivos.length > 0 ? <ArquivosDoLaudo gravados={exame.arquivos} baixar={(id) => fonte.baixar(exame.id, id)} /> : <Texto variante="suave">Nenhum arquivo anexado.</Texto>}
      </View>
      <View style={estilos.secao}>
        <Texto variante="subtitulo" nivel={3}>Valores do laudo</Texto>
        {exame.marcadores.length > 0 ? <ValoresDoExame exame={exame} /> : <Texto variante="suave">Nenhum valor digitado.</Texto>}
      </View>
    </Folha>
  );
}

function EdicaoDoExame({ fonte, exame, proposta, leituraPorIa, exames, series, arquivoHabilitado, aoAbrir, aoFechar, aoSalvar }: Props) {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  const [aberto] = useState(() => (exame ? rascunhoDoExame(exame) : rascunhoVazio()));
  // A leitura em conferência: a proposta, o formulário de antes dela (trocar de coleta refaz as linhas) e a coleta escolhida.
  const [leitura, setLeitura] = useState(() => (proposta ? { proposta, base: aberto, escolhida: proposta.coletas.length === 1 ? proposta.coletas[0] : null } : null));
  const [form, setForm] = useState<RascunhoDoExame>(() => (leitura?.escolhida ? rascunhoDaProposta(aberto, leitura.escolhida) : aberto));
  const [perguntandoLer, setPerguntandoLer] = useState(false);
  const [aguardando, setAguardando] = useState(false);
  const { emTeste } = useSessao();
  const [marcadasNoLaudo] = useState<ReadonlySet<string>>(() => new Set(form.linhas.filter((l) => l.foraDaFaixa).map((l) => l.chave)));
  // O exame como está na API agora: muda a cada resposta, então tentar de novo só refaz o que faltou (nunca cria um segundo exame).
  const [gravado, setGravado] = useState(exame);
  const [novos, setNovos] = useState<ArquivoEscolhido[]>([]);
  const [removidos, setRemovidos] = useState<string[]>([]);
  const [lendo, setLendo] = useState(false);
  const [errosDoArquivo, setErrosDoArquivo] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [perguntandoAbrir, setPerguntandoAbrir] = useState(false);
  const sugestoes = useCarregar(fonte.sugestoes ? `${fonte.chave}:sugestoes` : null, async () => fonte.sugestoes?.());
  // O arquivo que estava subindo quando o envio falhou: a API pode tê-lo guardado e só a resposta se perdeu.
  const semResposta = useRef<ArquivoEscolhido | null>(null);
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => { naTela.current = false; };
  }, []);

  const abertoId = gravado?.id ?? null;
  const guardados = (gravado?.arquivos ?? []).filter((a) => !removidos.includes(a.id));
  const vagas = Math.max(0, LIMITES_DO_EXAME.arquivos - guardados.length - novos.length);
  const analise = analisarRascunho(form, hoje, { arquivos: guardados.length + novos.length, arquivoHabilitado });
  const motivo = lendo ? 'Aguarde a preparação dos arquivos' : analise.motivo;
  const leituraGrande = erroDoTamanhoDaLeitura(novos);
  // Só no exame novo: na edição, abrir o outro perderia o que está aberto sem motivo.
  const repetido = gravado ? undefined : exameRepetido(exames, form.data, form.laboratorio, null);
  const mudou = gravado !== exame;
  const alterado = rascunhoAlterado(aberto, form) || novos.length > 0 || removidos.length > 0 || leitura !== null;
  const podeLer = !emTeste && novos.length > 0 && (leituraPorIa || novos.some((n) => n.tipo === 'PDF'));
  const outraData = leitura?.escolhida ? outraDataNoLaudo(form, leitura.escolhida) : null;
  const mudar = (parte: Partial<RascunhoDoExame>) => setForm((f) => ({ ...f, ...parte }));

  const escolherColeta = (coleta: ColetaLida) => {
    if (!leitura) return;
    setLeitura({ ...leitura, escolhida: coleta });
    setForm((f) => rascunhoDaProposta({ ...leitura.base, data: f.data, laboratorio: f.laboratorio }, coleta));
  };
  const ler = async () => {
    setPerguntandoLer(false);
    setErro(null);
    setAguardando(true);
    const chave = `exame:${fonte.chave}:novo`;
    let id: string | null = null;
    try {
      const inicial = await fonte.lerArquivos(novos.map((n) => n.arquivo));
      id = inicial.id;
      const lida = await acompanharLeitura(chave, inicial, fonte.leituras, { parou: () => !naTela.current });
      if (lida) {
        const escolhida = lida.coletas.length === 1 ? lida.coletas[0] : null;
        setLeitura({ proposta: lida, base: form, escolhida });
        if (escolhida) setForm((f) => rascunhoDaProposta(f, escolhida));
      }
    } catch (e) {
      setErro(e);
    }
    // Aplicada, recusada ou sem como retomar (os anexos saem com a folha): o servidor não precisa guardar.
    if (id) void fonte.leituras.cancelar(id).catch(() => undefined);
    esquecerLeitura(chave);
    setAguardando(false);
  };

  const sair = async () => {
    for (const n of novos) void n.descartar();
    // Criado aqui, mas nenhum arquivo subiu e não há valor: não deixa um exame vazio para trás.
    if (!exame && gravado && gravado.arquivos.length === 0 && gravado.marcadores.length === 0) await fonte.remover(gravado.id).catch(() => undefined);
    aoFechar(mudou);
  };
  const { fechar, aviso } = useFecharComAviso(true, alterado, () => void sair());
  // Enquanto salva, nada fecha: o laudo pela metade só apareceria depois.
  const pedirParaFechar = () => { if (!salvando) fechar(); };

  const receber = async (obter: () => Promise<Candidato[]>) => {
    setErrosDoArquivo([]);
    try {
      const candidatos = await obter();
      if (candidatos.length === 0) return;
      setLendo(true);
      const erros = candidatos.length > vagas ? [avisoDeArquivosDemais(candidatos.length - vagas)] : [];
      const prontos: ArquivoEscolhido[] = [];
      for (const c of candidatos.slice(0, vagas)) {
        const r = await prepararArquivo(c);
        if ('erro' in r) erros.push(r.erro);
        else prontos.push(r);
      }
      // A folha fechou enquanto preparava: as cópias temporárias não ficam no aparelho.
      if (!naTela.current) prontos.forEach((p) => void p.descartar());
      setNovos((ns) => [...ns, ...prontos]);
      setErrosDoArquivo(erros);
    } catch (e) {
      setErrosDoArquivo([mensagemDoArquivo(e)]);
    }
    setLendo(false);
  };
  const tirarNovo = (chave: string) => {
    void novos.find((n) => n.chave === chave)?.descartar();
    setNovos((ns) => ns.filter((n) => n.chave !== chave));
  };

  const abrirRepetido = () => {
    if (!repetido) return;
    if (form.linhas.some((l) => l.nome.trim() || l.valor.trim()) || novos.length > 0) setPerguntandoAbrir(true);
    else aoAbrir(repetido);
  };

  const salvar = async () => {
    if (!analise.corpo) return;
    setSalvando(true);
    setErro(null);
    const meu = doMesmoDono();
    const corpo = analise.corpo;
    try {
      let atual = gravado ? await meu(() => fonte.alterar(gravado.id, corpo)) : await meu(() => fonte.criar(corpo));
      const incerto = semResposta.current;
      const recebido = incerto ? atual.arquivos.find((a) => a.tipo === incerto.tipo && !gravado?.arquivos.some((g) => g.id === a.id)) : undefined;
      // Chegou e a pessoa já o tirou da lista: sai de lá também.
      const aRemover = incerto && recebido && !novos.includes(incerto) ? [...removidos, recebido.id] : removidos;
      if (incerto && recebido) tirarNovo(incerto.chave);
      semResposta.current = null;
      setGravado(atual);
      for (const id of aRemover) {
        if (!atual.arquivos.some((a) => a.id === id)) continue;
        const exameId = atual.id;
        atual = await meu(() => fonte.removerArquivo(exameId, id));
        setGravado(atual);
      }
      for (const novo of novos) {
        if (recebido && novo === incerto) continue;
        semResposta.current = novo;
        const exameId = atual.id;
        atual = await meu(() => fonte.anexar(exameId, novo.arquivo));
        semResposta.current = null;
        setGravado(atual);
        setNovos((ns) => ns.filter((n) => n.chave !== novo.chave));
        void novo.descartar();
      }
      aoSalvar(exame ? 'Exame salvo.' : 'Exame cadastrado.');
    } catch (e) {
      setErro(e);
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo={exame ? 'Editar exame' : 'Novo exame'} aoFechar={pedirParaFechar} largura={LARGURA_EDITOR} telaCheiaNoCelular
      acaoNoTopo={<PrivacidadeDoExame daEquipe={fonte.daEquipe} />}
      statusDoRodape={erro ? (
        <>
          {mudou ? <Texto variante="pequeno">Os dados do exame foram salvos, mas o laudo não. Toque em Salvar para tentar de novo.</Texto> : null}
          <MensagemErro texto={textoDoErro(erro)} erro={erro} />
        </>
      ) : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={pedirParaFechar} desabilitado={salvando} />
          <Botao rotulo="Salvar" aoTocar={() => void salvar()} carregando={salvando} desabilitado={!analise.corpo || lendo} motivo={motivo ?? undefined} />
        </>
      )}>
      {leitura ? (
        <View role="status" aria-live="polite" style={estilos.titulo}>
          <Texto variante="pequeno">
            {leitura.proposta.coletas.length === 0 ? NADA_LIDO_NO_LAUDO
              : `${leitura.proposta.lidoComIa ? 'Leitura com IA' : 'Leitura do laudo'}: confira cada linha, corrija o que estiver errado e adicione o que faltar antes de salvar. Nada foi salvo ainda.`}
          </Texto>
          {leitura.proposta.aviso ? <Texto variante="pequeno">{AVISOS_DA_PROPOSTA[leitura.proposta.aviso]}</Texto> : null}
        </View>
      ) : null}
      {leitura && leitura.proposta.coletas.length > 1 ? (
        <View style={estilos.titulo}>
          <Texto variante="rotulo">O laudo tem mais de uma coleta. Qual entra neste exame?</Texto>
          <View style={estilos.coletas}>
            {leitura.proposta.coletas.map((c, i) => (
              <Botao key={i} rotulo={rotuloDaColeta(c)} tipo={c === leitura.escolhida ? 'acao' : 'secundario'} tamanho="pequeno" aoTocar={() => escolherColeta(c)} desabilitado={salvando} />
            ))}
          </View>
        </View>
      ) : null}
      {outraData ? (
        <View role="status" aria-live="polite" style={[estilos.repetido, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
          <CircleAlert size={18} color={cores.atencao} strokeWidth={2} aria-hidden />
          <Texto style={estilos.textoDoRepetido}>{`O laudo traz a data ${outraData}. A sua continua valendo.`}</Texto>
          <Botao rotulo="Usar a do laudo" tipo="secundario" tamanho="pequeno" aoTocar={() => mudar({ data: outraData })} />
        </View>
      ) : null}
      <View style={estilos.duas}>
        <View style={estilos.metade}>
          <CampoData rotulo="Data da coleta" regra="REGISTRO" valor={form.data} aoMudar={(data) => mudar({ data })} erro={analise.erroDaData}
            acaoExtra={(
              <View style={estilos.atalhos}>
                <AtalhoDeData rotulo="Hoje" rotuloAcessivel="Hoje na data da coleta" aoTocar={() => mudar({ data: dataParaTela(hoje) })} />
                <AtalhoDeData rotulo="Ontem" rotuloAcessivel="Ontem na data da coleta" aoTocar={() => mudar({ data: dataParaTela(somarDias(hoje, -1)) })} />
              </View>
            )} />
          <Texto variante="pequeno">{DICA_DA_DATA_DA_COLETA}</Texto>
        </View>
        <View style={estilos.metade}>
          <CampoComSugestoes rotulo="Laboratório (opcional)" valor={form.laboratorio} aoMudar={(laboratorio) => mudar({ laboratorio })} aoConfirmar={(laboratorio) => mudar({ laboratorio })}
            nomes={laboratoriosConhecidos(exames, sugestoes.dados)} maxLength={LIMITES_DO_EXAME.laboratorio} />
        </View>
      </View>
      {repetido ? (
        <View role="status" aria-live="polite" style={[estilos.repetido, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
          <CircleAlert size={18} color={cores.atencao} strokeWidth={2} aria-hidden />
          <Texto style={estilos.textoDoRepetido}>{avisoDeExameRepetido(repetido, hoje)}</Texto>
          <Botao rotulo="Abrir" rotuloAcessivel={`Abrir o exame de ${dataParaTela(repetido.dataColeta)}`} tipo="secundario" tamanho="pequeno" aoTocar={abrirRepetido} />
        </View>
      ) : null}

      <View style={estilos.secao}>
        <Texto variante="subtitulo" nivel={3}>Laudo</Texto>
        <ArquivosDoLaudo gravados={guardados} novos={novos} baixar={(id) => fonte.baixar(abertoId ?? '', id)} desabilitado={salvando}
          aoRemoverGravado={(id) => setRemovidos((r) => [...r, id])} aoRemoverNovo={tirarNovo} />
        {arquivoHabilitado ? <AnexarLaudo vagas={vagas} lendo={lendo} desabilitado={salvando} erros={errosDoArquivo.map((motivo) => ({ motivo }))} aoReceber={(obter) => void receber(obter)} />
          : <Texto variante="pequeno">O envio de arquivos não está disponível agora. Você ainda pode digitar os valores do laudo.</Texto>}
        {podeLer ? (
          <Botao rotulo="Ler laudo" tipo="secundario" Icone={ScanText} carregando={aguardando} desabilitado={salvando || lendo || leituraGrande !== null} motivo={leituraGrande ?? undefined}
            aoTocar={() => (leituraPorIa ? setPerguntandoLer(true) : void ler())} />
        ) : null}
        {aguardando ? <Texto variante="pequeno" aria-live="polite">Lendo o laudo. Pode levar alguns minutos.</Texto> : null}
        <PainelConfirmacao visivel={perguntandoLer} titulo="Ler o laudo?" rotuloConfirmar="Ler laudo" rotuloCancelar="Cancelar"
          aoConfirmar={() => void ler()} aoCancelar={() => setPerguntandoLer(false)}>
          <ListaComIcones itens={comIcones(AVISOS_DA_LEITURA_POR_IA, [FileText, ShieldCheck, CircleAlert])} colunas={1} compacta />
        </PainelConfirmacao>
      </View>

      <View style={estilos.secao}>
        <View style={estilos.titulo}>
          <Texto variante="subtitulo" nivel={3}>Valores do laudo</Texto>
          <Texto variante="pequeno">{AVISO_DOS_VALORES}</Texto>
        </View>
        <TabelaDeMarcadores linhas={form.linhas} aoMudar={(mudanca) => setForm((f) => ({ ...f, linhas: mudanca(f.linhas) }))} erros={analise.erroDasLinhas}
          conhecidos={marcadoresConhecidos(series, sugestoes.dados)} series={series} ultimo={ultimoComMarcadores(exames, abertoId)} dataDaColeta={dataDaTela(form.data) ?? null}
          abertoId={abertoId} hoje={hoje} marcadasNoLaudo={marcadasNoLaudo} desabilitado={salvando} />
        {analise.semValor > 0 ? (
          <Texto variante="pequeno" aria-live="polite">{`${plural(analise.semValor, 'marcador sem valor não será salvo', 'marcadores sem valor não serão salvos')}.`}</Texto>
        ) : null}
      </View>
      {aviso}
      <AvisoSairSemSalvar visivel={perguntandoAbrir} aoContinuar={() => setPerguntandoAbrir(false)}
        aoSair={() => { for (const n of novos) void n.descartar(); if (repetido) aoAbrir(repetido); }} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  duas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 260, minWidth: 0, gap: espaco(0.5) },
  coletas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  atalhos: { flexDirection: 'row', alignSelf: 'stretch' },
  secao: { gap: espaco(1.5), marginTop: espaco(1.5) },
  titulo: { gap: espaco(0.25) },
  repetido: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textoDoRepetido: { flexShrink: 1 },
});
