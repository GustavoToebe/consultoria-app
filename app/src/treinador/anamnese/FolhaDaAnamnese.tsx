import { Ban, CheckCheck, ChevronDown, ChevronUp, ClipboardCheck, Clock, Link2, RefreshCw, Send, Smartphone, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { aplicarAlteracaoDaAnamnese, baixarFotoDaAnamnese, descartarAlteracaoDaAnamnese, detalheAnamnese, revisarAnamnese } from '../../api/rotas';
import type { AlteracaoDoCadastro, AnamneseDetalhe, ConteudoQuestionario } from '../../api/tipos';
import { QuestionarioAtualizacao } from '../../aluno/atualizacao/QuestionarioAtualizacao';
import {
  cadastroMudou, permissaoDeLeituraDoDestino, permissaoDoDestino, ROTULO_DO_DESTINO, seloDaAlteracao, seloDaAnamnese, textoDoAplicarTodas, textoDoValor,
} from '../../dominio/anamnese';
import { dataHoraParaTela } from '../../dominio/formatos';
import { COMO_O_ALUNO_RESPONDE, linhaDoEnvioNoModal, marcosDaAnamnese, resumoDoQueFoiEnviado, type MarcoDaAnamnese } from '../../dominio/modalDaAnamnese';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_EDITOR, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { PainelDispensarAnamnese } from './DispensarAnamnese';

/**
 * Modal de uma anamnese da ficha (15/12, pedido do Gustavo). Na faixa do título, os selos da situação e da versão e, embaixo,
 * quem enviou e quando. Aguardando o aluno: "Como o aluno responde" (lista com ícones, só o que o app faz), "Copiar link" e
 * "Enviar no WhatsApp" lado a lado, "O que foi enviado" (a versão enviada, que não muda; recolhido, "Ver perguntas" abre) e
 * a linha do tempo; no rodapé "Dispensar anamnese" à esquerda e "Fechar" à direita. Respondida: a linha do tempo, o que mudou
 * no cadastro e as respostas, com "Marcar como revisada". Tela cheia no celular. Respostas são dado sensível: nada vai para log.
 */
export function FolhaDaAnamnese({ id, podeAlterar, aoFechar, aoMudar, aoMudarCadastro, acoesDoLink }: {
  id: string; podeAlterar: boolean; aoFechar: () => void; aoMudar: () => void; aoMudarCadastro?: () => void;
  /** "Copiar link" e "Enviar no WhatsApp" da aguardando (a folha do link, quando precisa abrir, fica por cima desta); sem permissão, nada. */
  acoesDoLink?: ReactNode;
}) {
  const { avisar } = useAviso();
  const detalhe = useCarregar(`anamnese:${id}`, () => detalheAnamnese(id));
  const [dispensar, setDispensar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const a = detalhe.dados;
  const aguardando = a?.situacao === 'PENDENTE';
  const revisar = () => {
    if (!a) return;
    setOcupado(true);
    revisarAnamnese(a.id, a.versao).then((novo) => { detalhe.definir(novo); aoMudar(); avisar('Anamnese marcada como revisada.', 'sucesso'); },
      (e: unknown) => { avisar(textoDoErro(e), 'perigo'); if (e instanceof ErroApi && e.status === 409) detalhe.recarregar(); })
      .finally(() => setOcupado(false));
  };
  // Rodapé dos diálogos: a destrutiva discreta à esquerda (o status do rodapé) e a principal à direita.
  const rodape = a && podeAlterar && a.situacao === 'ENVIADA'
    ? <Botao rotulo="Marcar como revisada" carregando={ocupado} aoTocar={revisar} />
    : aguardando ? <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} /> : undefined;
  const dispensarNoRodape = aguardando && podeAlterar ? <Botao rotulo="Dispensar anamnese" tipo="perigo" tamanho="pequeno" aoTocar={() => setDispensar(true)} /> : undefined;
  return <Folha visivel titulo={a?.questionarioNome ?? 'Anamnese'} subtitulo={a ? linhaDoEnvioNoModal(a) : undefined} largura={LARGURA_EDITOR} telaCheiaNoCelular
    acaoNoTopo={a ? <View style={estilos.selos} testID="selos-da-anamnese">
      <Selo {...seloDaAnamnese(a.situacao)} />
      <Selo texto={`v${a.questionarioVersaoNumero}`} tipo="neutro" />
    </View> : undefined}
    aoFechar={aoFechar} rodape={rodape} statusDoRodape={dispensarNoRodape}>
    {detalhe.erro ? <MensagemErro texto={textoDoErro(detalhe.erro)} tentarDeNovo={detalhe.recarregar} /> : null}
    {!a && detalhe.carregando ? <Esqueleto /> : null}
    {a ? <>
      {aguardando ? <View style={estilos.bloco}>
        <ListaComIcones titulo="Como o aluno responde" itens={comIcones(COMO_O_ALUNO_RESPONDE, [Smartphone, Link2, RefreshCw])} />
        {acoesDoLink}
      </View> : null}
      {aguardando ? <OQueFoiEnviado modelo={a.modelo} /> : null}
      <LinhaDoTempo marcos={marcosDaAnamnese(a)} />
      {a.alteracoes?.length ? <AlteracoesDoCadastro anamnese={a} podeAlterar={podeAlterar} aoMudar={(novo) => { detalhe.definir(novo); aoMudar(); aoMudarCadastro?.(); }}
        aoConflito={detalhe.recarregar} /> : null}
      {aguardando || (a.situacao === 'DISPENSADA' && !a.enviadaEm) ? null
        : <QuestionarioAtualizacao modelo={a.modelo} respostas={a.respostas ?? {}} carregarFotoDaEquipe={(foto) => baixarFotoDaAnamnese(a.id, foto)} />}
      <PainelDispensarAnamnese anamnese={dispensar ? a : null} aoCancelar={() => setDispensar(false)}
        aoDispensar={(novo) => { setDispensar(false); detalhe.definir(novo); aoMudar(); }} aoConflito={() => { setDispensar(false); detalhe.recarregar(); }} />
    </> : null}
  </Folha>;
}

/** O que foi enviado (só leitura): o total numa linha e, com "Ver perguntas", cada seção com as contagens e as perguntas. */
function OQueFoiEnviado({ modelo }: { modelo: ConteudoQuestionario }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const resumo = resumoDoQueFoiEnviado(modelo);
  const Seta = aberto ? ChevronUp : ChevronDown;
  return <View style={[estilos.caixa, { borderColor: cores.divisor }]} testID="o-que-foi-enviado">
    <View style={estilos.cabecalhoDaCaixa}>
      <View style={estilos.textos}>
        <Texto variante="rotulo" nivel={3}>O que foi enviado</Texto>
        <Texto variante="suave" numerico>{resumo.total}</Texto>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} onPress={() => setAberto((x) => !x)}
        style={(estado) => [estilos.verPerguntas, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
        <Texto style={{ color: cores.texto }}>{aberto ? 'Ocultar perguntas' : 'Ver perguntas'}</Texto>
        <Seta size={18} color={cores.textoSuave} />
      </Pressable>
    </View>
    {aberto ? <View role="list" style={estilos.secoes}>
      {resumo.secoes.map((s, i) => <View key={i} role="listitem" style={estilos.secao} testID="secao-enviada">
        <View style={estilos.linhaDaSecao}>
          <Texto style={estilos.numero} numerico>{`${i + 1}.`}</Texto>
          <Texto variante="rotulo" style={estilos.textos}>{s.titulo}</Texto>
          <Texto variante="pequeno" numerico>{s.meta}</Texto>
        </View>
        {s.perguntas.map((p, j) => <Texto key={j} variante="suave" style={estilos.pergunta}>{p}</Texto>)}
      </View>)}
    </View> : null}
  </View>;
}

const ICONE_DO_MARCO: Record<MarcoDaAnamnese['chave'], LucideIcon> = { enviada: Send, respondida: ClipboardCheck, revisada: CheckCheck, dispensada: Ban };

/** Enviada → Respondida (→ Revisada ou Dispensada): feito em `texto`, o que falta em `textoSuave` com o relógio. */
function LinhaDoTempo({ marcos }: { marcos: MarcoDaAnamnese[] }) {
  const { cores } = useTema();
  return <View role="group" aria-label="Linha do tempo" style={estilos.bloco}>
    <Texto variante="rotulo" nivel={3}>Linha do tempo</Texto>
    <View role="list" style={estilos.marcos}>
      {marcos.map((m, i) => {
        const Icone = m.feito ? ICONE_DO_MARCO[m.chave] : Clock;
        const cor = m.feito ? cores.texto : cores.textoSuave;
        return <View key={m.chave} role="listitem" style={estilos.marco} testID={`marco-${m.chave}`}>
          <View style={estilos.trilho}>
            <View style={[estilos.bola, { borderColor: m.feito ? cores.bordaCampo : cores.divisor, backgroundColor: m.feito ? cores.superficie2 : 'transparent', borderStyle: m.feito ? 'solid' : 'dashed' }]}>
              <Icone size={16} color={cor} aria-hidden />
            </View>
            {i < marcos.length - 1 ? <View style={[estilos.traco, { backgroundColor: cores.divisor }]} /> : null}
          </View>
          <View style={[estilos.textos, estilos.textoDoMarco]}>
            <Texto variante="rotulo" style={{ color: cor }}>{m.titulo}</Texto>
            <Texto variante={m.feito ? 'pequeno' : 'suave'} numerico>{m.texto}</Texto>
          </View>
        </View>;
      })}
    </View>
  </View>;
}

/**
 * O que a anamnese fez no cadastro: preenchido no envio (campo vazio), aplicado, descartado ou, quando o cadastro já
 * tinha outro valor, "Para revisar" com o atual ao lado do proposto. Aplicar e descartar pedem confirmação no painel e
 * exigem também a permissão do campo (sem ela, só a leitura). A resposta original continua logo abaixo, nas respostas.
 * "Aplicar todas ao cadastro" (01/01/2027) aparece com duas ou mais que a pessoa pode alterar: uma confirmação só, com o antes e o
 * depois de cada uma. Antes de aplicar, relê a anamnese: se o cadastro mudou desde a confirmação, nada é aplicado e ela é pedida de novo.
 */
function AlteracoesDoCadastro({ anamnese: a, podeAlterar, aoMudar, aoConflito }: {
  anamnese: AnamneseDetalhe; podeAlterar: boolean; aoMudar: (novo: AnamneseDetalhe) => void; aoConflito: () => void;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [confirmar, setConfirmar] = useState<{ alteracao: AlteracaoDoCadastro; acao: 'aplicar' | 'descartar' } | null>(null);
  const [confirmarTodas, setConfirmarTodas] = useState(false);
  /** O segundo toque chega antes de o botão redesenhar. */
  const enviando = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  // CPF e endereço são dado sensível mesmo só para ler (a API já limita a lista a quem lê a anamnese, que depende dessa permissão).
  const alteracoes = (a.alteracoes ?? []).filter((x) => pode(permissaoDeLeituraDoDestino(x.destino)));
  const podeAgirEm = (x: AlteracaoDoCadastro) => podeAlterar && pode(permissaoDoDestino(x.destino));
  const pendentes = alteracoes.filter((x) => x.situacao === 'PENDENTE').length;
  const aplicaveis = alteracoes.filter((x) => x.situacao === 'PENDENTE' && podeAgirEm(x));
  const deFora = alteracoes.filter((x) => x.situacao === 'PENDENTE' && !podeAgirEm(x));
  // shortcut: uma chamada por alteração (a API só aplica uma de cada vez; são no máximo os campos do cadastro); trocar por uma rota de lote se a API ganhar uma.
  const aplicarTodas = async () => {
    let agora: AnamneseDetalhe;
    try {
      agora = await detalheAnamnese(a.id);
    } catch (e) {
      // Nada saiu daqui: não há o que reler.
      avisar(`${textoDoAplicarTodas(0, [])} ${textoDoErro(e)}`, 'perigo');
      return;
    }
    if (cadastroMudou(aplicaveis, agora.alteracoes)) {
      // A confirmação fecha em vez de trocar os valores embaixo do dedo: um segundo toque confirmaria o que ninguém leu.
      aoMudar(agora);
      avisar('O cadastro mudou enquanto você conferia. Nada foi aplicado: confira os valores e confirme de novo.', 'atencao');
      return;
    }
    let novo: AnamneseDetalhe | null = null;
    let erro: unknown = null;
    const faltaram: AlteracaoDoCadastro[] = [];
    for (const [i, x] of aplicaveis.entries()) {
      try {
        novo = await aplicarAlteracaoDaAnamnese(a.id, x.id);
      } catch (e) {
        erro ??= e;
        // 409 é só daquele campo (o CPF de outra conta, a alteração que outra pessoa resolveu): as outras seguem. O resto (sem conexão, sem permissão) para aqui.
        if (!(e instanceof ErroApi && e.status === 409)) { faltaram.push(...aplicaveis.slice(i)); break; }
        faltaram.push(x);
      }
    }
    // Relê a ficha; com erro, a anamnese também: a alteração pode ter entrado e só a resposta ter caído.
    aoMudar(novo ?? agora);
    const texto = textoDoAplicarTodas(aplicaveis.length - faltaram.length, faltaram.map((x) => x.destino));
    if (!erro) return avisar(texto, 'sucesso');
    avisar(`${texto} ${textoDoErro(erro)}`, 'perigo');
    aoConflito();
  };
  const confirmarTodasElas = () => {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    void aplicarTodas().finally(() => { enviando.current = false; setOcupado(false); setConfirmarTodas(false); });
  };
  const agir = () => {
    if (!confirmar) return;
    const { alteracao, acao } = confirmar;
    setOcupado(true);
    (acao === 'aplicar' ? aplicarAlteracaoDaAnamnese(a.id, alteracao.id) : descartarAlteracaoDaAnamnese(a.id, alteracao.id)).then((novo) => {
      setConfirmar(null);
      aoMudar(novo);
      avisar(acao === 'aplicar' ? 'Cadastro atualizado.' : 'Alteração descartada. O cadastro ficou como estava.', 'sucesso');
    }, (e: unknown) => {
      setConfirmar(null);
      avisar(textoDoErro(e), 'perigo');
      if (e instanceof ErroApi && e.status === 409) aoConflito();
    }).finally(() => setOcupado(false));
  };
  return <View style={estilos.bloco}>
    <Texto variante="secao">Cadastro do aluno</Texto>
    <Texto variante="suave">{pendentes
      ? `A anamnese trouxe valores diferentes dos que já estão no cadastro. Nada muda sem você: ${aplicaveis.length > 1 ? 'aplique todos de uma vez ou decida um por um' : 'aplique ou descarte cada um'}.`
      : 'Respostas que alimentam o cadastro. Campo vazio é preenchido no envio; nada é trocado sem você aplicar.'}</Texto>
    {aplicaveis.length > 1 ? <LinhaDeAcoes><Botao rotulo="Aplicar todas ao cadastro" tipo="acao" aoTocar={() => setConfirmarTodas(true)} /></LinhaDeAcoes> : null}
    {alteracoes.map((x) => <View key={x.id} style={estilos.alteracao}>
      <View style={estilos.selos}>
        <Texto variante="rotulo">{ROTULO_DO_DESTINO[x.destino]}</Texto>
        <Selo {...seloDaAlteracao(x)} />
      </View>
      {x.situacao === 'PENDENTE' ? <>
        <Texto>{`No cadastro: ${textoDoValor(x.destino, x.valorAtual)}`}</Texto>
        <Texto>{`Na anamnese: ${textoDoValor(x.destino, x.valor)}`}</Texto>
        {podeAgirEm(x) ? <LinhaDeAcoes>
          <Botao rotulo="Aplicar ao cadastro" tipo="secundario" aoTocar={() => setConfirmar({ alteracao: x, acao: 'aplicar' })} />
          <Botao rotulo="Descartar" tipo="perigoTexto" aoTocar={() => setConfirmar({ alteracao: x, acao: 'descartar' })} />
        </LinhaDeAcoes> : <Texto variante="pequeno">{x.destino === 'TELEFONE' || x.destino === 'SEXO' ? 'Seu perfil não permite alterar os dados do aluno.' : 'Seu perfil não permite alterar dados sensíveis do aluno.'}</Texto>}
      </> : <>
        <Texto>{textoDoValor(x.destino, x.valor)}</Texto>
        {x.resolvidaEm && !x.automatica ? <Texto variante="pequeno">{`${x.situacao === 'APLICADA' ? 'Aplicada' : 'Descartada'} em ${dataHoraParaTela(x.resolvidaEm)}${x.resolvidaPorNome ? ` por ${x.resolvidaPorNome}` : ''}.`}</Texto> : null}
      </>}
    </View>)}
    <PainelConfirmacao visivel={!!confirmar} titulo={confirmar?.acao === 'aplicar' ? 'Aplicar ao cadastro?' : 'Descartar esta alteração?'}
      mensagem={confirmar ? (confirmar.acao === 'aplicar'
        ? `${ROTULO_DO_DESTINO[confirmar.alteracao.destino]}: “${textoDoValor(confirmar.alteracao.destino, confirmar.alteracao.valorAtual)}” passa a ser “${textoDoValor(confirmar.alteracao.destino, confirmar.alteracao.valor)}”.`
        : 'O cadastro fica como está. A resposta continua guardada na anamnese.') : ''}
      rotuloConfirmar={confirmar?.acao === 'aplicar' ? 'Aplicar' : 'Descartar'} perigo={confirmar?.acao === 'descartar'} carregando={ocupado}
      aoCancelar={() => setConfirmar(null)} aoConfirmar={agir} />
    <PainelConfirmacao visivel={confirmarTodas} titulo={`Aplicar ${aplicaveis.length} alterações ao cadastro?`} rotuloConfirmar="Aplicar todas" carregando={ocupado}
      aoCancelar={() => { if (!ocupado) setConfirmarTodas(false); }} aoConfirmar={confirmarTodasElas}>
      <ScrollView style={estilos.listaDaConfirmacao}>
        <View role="list" style={estilos.bloco} testID="alteracoes-a-aplicar">
          {aplicaveis.map((x) => <View key={x.id} role="listitem" style={estilos.alteracao}>
            <Texto variante="rotulo">{ROTULO_DO_DESTINO[x.destino]}</Texto>
            <Texto>{`“${textoDoValor(x.destino, x.valorAtual)}” passa a ser “${textoDoValor(x.destino, x.valor)}”.`}</Texto>
          </View>)}
        </View>
      </ScrollView>
      {deFora.length ? <Texto variante="suave">{`Fica de fora, porque seu perfil não permite alterar: ${deFora.map((x) => ROTULO_DO_DESTINO[x.destino]).join(', ')}.`}</Texto> : null}
    </PainelConfirmacao>
  </View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  alteracao: { gap: espaco(0.5) },
  // Muitos campos num celular baixo: rola a lista, os botões ficam à vista.
  listaDaConfirmacao: { maxHeight: 320 },
  caixa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.5) },
  cabecalhoDaCaixa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexWrap: 'wrap' },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  verPerguntas: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: RAIO },
  secoes: { gap: espaco(1.5) },
  secao: { gap: espaco(0.5) },
  linhaDaSecao: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1), flexWrap: 'wrap' },
  numero: { minWidth: 20 },
  pergunta: { paddingLeft: 20 + espaco(1) },
  marcos: { gap: 0 },
  marco: { flexDirection: 'row', gap: espaco(1.5) },
  trilho: { alignItems: 'center', width: 32 },
  bola: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  traco: { width: 1, flexGrow: 1, minHeight: espaco(1.5) },
  textoDoMarco: { paddingBottom: espaco(1.5), paddingTop: 4 },
});
