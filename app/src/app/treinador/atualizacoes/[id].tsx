import { Permitido } from '../../../ui/Permitido';
import { useSessao } from '../../../sessao/SessaoProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { FeedbackAtualizacao } from '../../../aluno/atualizacao/FeedbackAtualizacao';
import { ErroApi } from '../../../api/cliente';
import { atualizacaoDoAluno, detalheAtualizacao, feedbackEmPostDaAtualizacao, listarAtualizacoesPagina, marcarAtualizacaoRevisada, responderAtualizacao } from '../../../api/rotas';
import type { Atualizacao } from '../../../api/tipos';
import { apoioGruda, arranjoPrincipalComApoio, TOPO_DO_APOIO, VAO_DA_PRINCIPAL } from '../../../dominio/arranjoPrincipalComApoio';
import { ordemDaLista } from '../../../dominio/filtrosDeAtualizacoes';
import { caminhoAtualizacaoTreinador, caminhoListaAtualizacoes, explicacaoDaRevisao, filaDosParametros, filtroDaFila, type FilaDeAtualizacoes, pontosDeAtencaoVisiveis, proximaDaFila, seguinteDaFila, statusAtualizacaoTreinador } from '../../../dominio/atualizacao';
import { dataSemAnoCorrente } from '../../../dominio/datasRelativas';
import { dataParaTela } from '../../../dominio/formatos';
import { abaDaRevisao, alturaMinimaDoFeedback, apoioDaRevisao, verAoLadoDisponivel, type AbaDaRevisao } from '../../../dominio/revisaoDaAtualizacao';
import { abasDoPrescrito, tituloDoPrescrito } from '../../../dominio/prescritoDaAtualizacao';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL, RAIO } from '../../../tema/tokens';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { ICONE_DO_SELO } from '../../../treinador/iconesDosSelos';
import { ResumoDaAtualizacao } from '../../../treinador/ResumoDaAtualizacao';
import { ContadorDeCaracteres } from '../../../ui/ContadorDeCaracteres';
import { usePainelRecolhivel } from '../../../treinador/plano/PainelRecolhivel';
import { blocosDaEvolucaoDaRevisao, EvolucaoDaRevisao } from '../../../treinador/revisao/EvolucaoDaRevisao';
import { MudancasDaAtualizacao } from '../../../treinador/revisao/MudancasDaAtualizacao';
import { ACAO_DO_TOPO, PrescritoDaAtualizacao } from '../../../treinador/revisao/PrescritoDaAtualizacao';
import { FEEDBACK_EM_POST_LIGADO, type RespostaParaOPost } from '../../../dominio/feedbackEmPost';
import { FolhaFeedbackEmPost } from '../../../treinador/posts/FolhaFeedbackEmPost';
import { RespostasDaRevisao } from '../../../treinador/revisao/RespostasDaRevisao';
import { Abas } from '../../../ui/Abas';
import { useAteABaseDaJanela } from '../../../ui/ateABaseDaJanela';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { CampoQueCresce } from '../../../ui/CampoQueCresce';
import { Cartao } from '../../../ui/Cartao';
import { DicaDeTexto } from '../../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../../ui/DicaDoBotao';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { LinkTexto } from '../../../ui/LinkTexto';
import { Selo } from '../../../ui/Selo';
import { Tela, useFaixaDaTela } from '../../../ui/Tela';
import { atualizarContadoresDoMenu } from '../../../treinador/contadoresDoMenu';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { useFaixaDeLargura } from '../../../ui/useFaixaDeLargura';

type Params = { id: string; alunoId?: string; situacao?: string; meus?: string; responsavel?: string; de?: string; ate?: string; busca?: string; comAtencao?: string; ordem?: string; aba?: string };

/** "Ver ao lado" lembrado neste aparelho, na lista de painéis da preferência local (`paineisRecolhidos`): presente = ao lado. */
const PRESCRICAO_AO_LADO = 'revisao:prescricao-ao-lado';
const FEEDBACK_MAXIMO = 4000;
const SOBRE_O_FEEDBACK = 'O aluno vê o texto na tela de atualização.';

/**
 * Revisão da atualização pelo treinador (bloco D de `docs/planos/atualizacao-pasta-e-questionarios.md`; telas pequenas em
 * `docs/planos/revisao-atualizacao-telas-pequenas-11-12.md`). O cabeçalho leva "Abrir pasta" e "Próxima ›". A área principal
 * tem as abas Respostas (o Resumo do período com "O que mudou" no topo e as respostas em ordem), Evolução (os cartões da ficha)
 * e "Prescrição no envio" (o mesmo painel de antes, na largura da área). Com espaço (952 de área), o feedback fica numa
 * coluna à direita, sem rolagem própria, grudada ao rolar só quando cabe na janela (na janela alta, o cartão vai até a base
 * dela, 24/12); sem espaço, uma coluna só, com o
 * feedback no fim. De 1600 de janela, "Ver ao lado" põe a prescrição ao lado das Respostas (lembrado neste aparelho). Nada
 * rola por dentro: a página rola inteira. O texto do feedback mora aqui, fora das composições: cruzar o limite (girar o
 * tablet, redimensionar a janela) não perde o que foi digitado. O "Próxima ›" respeita o filtro `comAtencao` da lista.
 */
export default function AtualizacaoTreinador() {
  const {id}=useLocalSearchParams<Params>();
  // Cada atualização da fila monta a tela de novo: abre no topo, sem o conflito nem o "Nada mais para revisar" da anterior.
  return <Tela key={id} largura={LARGURA_LISTA} bordas={['top']}><RevisaoDaAtualizacao /></Tela>;
}

function RevisaoDaAtualizacao() {
  const {pode,regrasAtencaoHabilitada}=useSessao();
  const {id,alunoId,situacao,meus,responsavel,de,ate,busca,comAtencao,ordem,aba}=useLocalSearchParams<Params>();
  // A fila segue o "Só com pontos de atenção" da lista só quando a pessoa vê os pontos (falha fechada).
  const fila=filaDosParametros(situacao,meus,{responsavel,de,ate,busca,comAtencao,ordem},pontosDeAtencaoVisiveis(regrasAtencaoHabilitada,pode));
  const detalhe=useCarregar(id==='previa'?alunoId??null:id??null,()=>
    id==='previa' ? atualizacaoDoAluno(alunoId!) : detalheAtualizacao(id));
  const a=detalhe.dados;
  const faixa=useFaixaDaTela();
  const {largura,aoMedir}=useFaixaDeLargura();
  // Fim da fila: o "Próxima ›" sai do cabeçalho e o aviso entra no topo do corpo.
  const [acabou,setAcabou]=useState(false);
  const data=a?.dataAtualizacao?dataSemAnoCorrente(a.dataAtualizacao):'';
  const titulo=a?`${a.nomeAluno??'Aluno'} · Atualização${data?` ${data}`:''}`:'Atualização';
  const navegacao=a?.modelo?<>
    <Botao rotulo="Abrir pasta" tipo="secundario" aoTocar={()=>router.push(`/treinador/alunos/${a.alunoId}?pastaId=${a.pastaId}` as never)} />
    {fila&&!acabou?<ProximaDaFila fila={fila} idAtual={a.id} aoAcabar={()=>setAcabou(true)} />:null}
  </>:undefined;
  return <View onLayout={aoMedir} style={estilos.composicao}>
    <Cabecalho titulo={titulo}
      descricao="O que o aluno enviou ao fim do período: leia as respostas e as fotos, compare com o que está prescrito, responda com feedback e siga para a próxima da fila."
      // A seta pequena na linha da trilha deixa o título sozinho na linha dele, com "Abrir pasta" e "Próxima ›" à direita.
      acoes={navegacao} setaNaTrilha
      voltar="/treinador/atualizacoes" trilha={[
        {rotulo:'Alunos',href:'/treinador/alunos'},
        {rotulo:a?.nomeAluno??'Aluno',href:a?`/treinador/alunos/${a.alunoId}`:undefined},
        {rotulo:`Atualização ${data}`},
      ]} />
    {acabou&&fila?<Cartao titulo="Nada mais para revisar"><Texto>Você chegou ao fim desta lista.</Texto><LinkTexto texto="Voltar para a lista" href={caminhoListaAtualizacoes(fila.situacao,fila.meus,fila)} /></Cartao>:null}
    {detalhe.erro?<MensagemErro texto={textoDoErro(detalhe.erro)} erro={detalhe.erro} tentarDeNovo={detalhe.recarregar} />:null}
    {detalhe.carregando&&!a?<Esqueleto />:null}
    {a?.modelo&&largura>0
      ?<Corpo atualizacao={a} definir={detalhe.definir} recarregar={detalhe.recarregar} largura={largura} faixa={faixa} abaDaUrl={aba} avisoNoTopo={acabou} fila={acabou?null:fila} aoAcabar={()=>setAcabou(true)} />
      :a&&!a.modelo&&!detalhe.carregando?<Vazio titulo="Sem atualização" texto="Não há pasta vigente com data de atualização." />:null}
  </View>;
}

interface RascunhoDoFeedback { chave: string; editando: boolean; texto: string }
const rascunhoInicial = (a: Atualizacao): RascunhoDoFeedback => ({ chave: `${a.id}:${a.versao}`, editando: !a.feedback, texto: a.feedback?.texto ?? '' });

function Corpo({atualizacao:a,definir,recarregar,largura,faixa,abaDaUrl,avisoNoTopo,fila,aoAcabar}: {
  atualizacao:Atualizacao;definir:(a:Atualizacao)=>void;recarregar:()=>void;largura:number;
  faixa:ReturnType<typeof useFaixaDaTela>;abaDaUrl:string|undefined;
  /** "Nada mais para revisar" acima do corpo: a linha desce e o topo dela é relido. */
  avisoNoTopo:boolean;
  fila:FilaDeAtualizacoes|null;aoAcabar:()=>void;
}) {
  const {pode,regrasAtencaoHabilitada,suporte,usuario}=useSessao();
  const [emPost,setEmPost]=useState<{disponiveis:RespostaParaOPost[];escolhida:string}|null>(null);
  const podeUsarEmPost=FEEDBACK_EM_POST_LIGADO&&!suporte&&!!a.enviadaEm&&pode('POST_ALTERAR')&&pode('ATUALIZACAO_LER')&&pode('ALUNO_SENSIVEL_LER');
  const autorizacao=useCarregar(podeUsarEmPost?a.id:null,feedbackEmPostDaAtualizacao);
  // A resposta do aluno anterior da fila nunca vale para este; em erro, o botão some sem dizer que ele não autorizou.
  const autorizou=autorizacao.dadosDeOutraChave?undefined:autorizacao.dados?.autorizado;
  const janela=useWindowDimensions();
  // Rascunho do feedback acima das composições; volta ao gravado quando a atualização (ou a versão dela) muda.
  const [guardado,setRascunho]=useState<RascunhoDoFeedback>(()=>rascunhoInicial(a));
  const rascunho=guardado.chave===`${a.id}:${a.versao}`?guardado:rascunhoInicial(a);
  const [alturaDoFeedback,setAlturaDoFeedback]=useState(0);
  const [alturaDaPrincipal,setAlturaDaPrincipal]=useState(0);
  // Medido na linha, não na coluna do feedback: a coluna gruda ao rolar e o topo dela muda.
  const linha=useRef<View>(null);
  const base=useAteABaseDaJanela(linha,String(avisoNoTopo));
  // O botão apertado ("Ver ao lado", "Ver na aba") some: o foco vai para o do outro estado, que nasce no lugar dele (só
  // depois do toque; ao abrir a tela ou mudar a largura, ninguém rouba o foco). Mesmo jeito da `BarraDesfazer`.
  const botaoAlternar=useRef<View>(null);
  const focarAlternar=useRef(false);
  const larguraDoApoio=apoioDaRevisao(faixa);
  const lado=arranjoPrincipalComApoio(largura,true,larguraDoApoio)==='lado';
  // "Ver ao lado": guardado neste aparelho; abaixo de 1600 (ou empilhado) o guardado é ignorado e fica só a aba.
  const aoLadoGuardado=usePainelRecolhivel(PRESCRICAO_AO_LADO,verAoLadoDisponivel(janela.width,lado));
  const aoLado=aoLadoGuardado.recolhido;
  useEffect(()=>{
    if(!focarAlternar.current||Platform.OS!=='web') return;
    focarAlternar.current=false;
    const relogio=setTimeout(()=>(botaoAlternar.current as unknown as HTMLElement|null)?.focus?.(),0);
    return ()=>clearTimeout(relogio);
  },[aoLado]);
  const temPrescricao=abasDoPrescrito(pode).length>0;
  const aba=abaDaRevisao(abaDaUrl,{evolucao:blocosDaEvolucaoDaRevisao(pode).length>0,prescricao:temPrescricao,aoLado});
  const curto=janela.width<LARGURA_MENU_LATERAL;
  const selo=a.dataAtualizacao?statusAtualizacaoTreinador(a):null;
  const questionario=a.questionarioNome?`Questionário: ${a.questionarioNome} · versão ${a.questionarioVersaoNumero}`:undefined;
  const modelo=a.modelo!;
  const tituloDaPrescricao=tituloDoPrescrito(a.enviadaEm);

  const feedback=a.enviadaEm?(pode('ATUALIZACAO_RESPONDER')
    ?<EditorFeedback atualizacao={a} rascunho={rascunho} aoMudar={setRascunho} aoSalvar={definir} recarregar={recarregar} fila={fila} aoAcabar={aoAcabar} />
    :a.feedback?<FeedbackAtualizacao feedback={a.feedback} style={estilos.cresce}/>
      // Sem a permissão e sem feedback a coluna ficava vazia: diz o que falta e por quê.
      :<Cartao titulo="Feedback para o aluno" style={estilos.cresce}><Texto variante="suave">Ainda sem feedback. Seu perfil não tem permissão para responder atualizações.</Texto></Cartao>):null;
  const resumo=<>
    {a.enviadaEm?<ResumoDaAtualizacao atualizacao={a} modelo={modelo} selo={selo?{texto:selo.curto,tipo:selo.tipo,Icone:ICONE_DO_SELO[selo.tipo]}:null} descricao={questionario}
      antes={<MudancasDaAtualizacao atualizacao={a} />}
      // As fotos de outras datas, o Comparar e o "Criar imagem" moram no cartão Fotos da aba Evolução (o da ficha).
      acaoDasFotos={blocosDaEvolucaoDaRevisao(pode).includes('fotos')?<Botao rotulo="Comparar e criar imagem" rotuloAcessivel="Comparar as fotos e criar imagem na aba Evolução" tipo="secundario" tamanho="pequeno" aoTocar={()=>router.setParams({aba:'evolucao'})} />:undefined} />
      :<Cartao titulo="Aguardando envio" descricao={questionario} acoes={selo?<Selo texto={selo.curto} tipo={selo.tipo} Icone={ICONE_DO_SELO[selo.tipo]} />:undefined}><Texto>O aluno ainda não enviou suas respostas.</Texto></Cartao>}
    {a.atrasoAte?<Cartao titulo="Atraso avisado">
      <Texto>Nova data: {dataParaTela(a.atrasoAte)}</Texto>
      <Texto>{a.atrasoMotivo??'Sem motivo informado.'}</Texto>
    </Cartao>:null}
  </>;
  // A leitura das respostas (a do `QuestionarioAtualizacao` sem formulário); ao lado da prescrição, o último cartão estica.
  // As respostas em cartões (lote 2 de `docs/planos/atualizacoes-pontos-de-atencao.md`); as fotos ficam só no Resumo.
  const respostas=(esticarUltimo:boolean)=><>{resumo}<RespostasDaRevisao modelo={modelo} dataAtualizacao={a.dataAtualizacao} respostas={a.respostas??{}}
    atencao={pontosDeAtencaoVisiveis(regrasAtencaoHabilitada,pode)?a.atencao??[]:[]} esticarUltimo={esticarUltimo} aoUsarEmPost={autorizou?setEmPost:undefined} semAutorizacao={autorizou===false} />
    {emPost&&usuario&&a.id?<FolhaFeedbackEmPost key={a.id} usuarioId={usuario.id} atualizacaoId={a.id} nomeDoAluno={a.nomeAluno} {...emPost} aoFechar={()=>setEmPost(null)} />:null}</>;
  const rotulos:Record<AbaDaRevisao,string>={respostas:'Respostas',evolucao:'Evolução',prescricao:tituloDaPrescricao};
  const abas=aba.abas.length>1?<Abas abas={aba.abas.map(valor=>({valor,rotulo:rotulos[valor]}))} ativa={aba.ativa}
    aoMudar={(valor)=>router.setParams({aba:valor==='respostas'?undefined:valor})} />:null;
  const alternarAoLado=(proximaAba:AbaDaRevisao)=>{focarAlternar.current=true;aoLadoGuardado.alternar();router.setParams({aba:proximaAba==='respostas'?undefined:proximaAba});};
  const conteudo=aba.ativa==='evolucao'?<EvolucaoDaRevisao alunoId={a.alunoId} />
    :aba.ativa==='prescricao'?<PrescritoDaAtualizacao atualizacao={a} curto={curto}
      acao={aoLadoGuardado.ativo?<Botao rotulo="Ver ao lado" rotuloAcessivel="Ver a prescrição ao lado das respostas" tipo="secundario" tamanho="pequeno" style={ACAO_DO_TOPO} ref={botaoAlternar} aoTocar={()=>alternarAoLado('respostas')} />:undefined} />
    :aoLado?<View style={estilos.comparar}>
      <View style={estilos.coluna}>{respostas(true)}</View>
      <View style={estilos.coluna}>
        <PrescritoDaAtualizacao atualizacao={a} curto={false} aoLado
          acao={<Botao rotulo="Ver na aba" rotuloAcessivel="Ver a prescrição numa aba" tipo="secundario" tamanho="pequeno" style={ACAO_DO_TOPO} ref={botaoAlternar} aoTocar={()=>alternarAoLado('prescricao')} />} />
      </View>
    </View>
    :respostas(false);

  if(!lado||!feedback){
    // Uma coluna (celular, janela estreita) ou nada a responder ainda: abas e conteúdo, e o feedback no fim.
    return <View style={estilos.pilha}>{abas}{conteudo}{feedback}</View>;
  }
  // O feedback não rola por dentro: gruda ao rolar só se couber inteiro na janela; mais alto, rola com a página.
  const gruda=Platform.OS==='web'&&alturaDoFeedback>0&&apoioGruda(alturaDoFeedback,janela.height-TOPO_DO_APOIO-espaco(2));
  const alturaMinima=alturaMinimaDoFeedback(janela.height,base.disponivel,alturaDaPrincipal);
  return <View ref={linha} onLayout={base.aoMedir} style={estilos.linha}>
    <View onLayout={(e)=>setAlturaDaPrincipal(Math.round(e.nativeEvent.layout.height))} style={estilos.principal}>{abas}{conteudo}</View>
    <View testID="apoio-da-revisao" role="complementary" aria-label="Feedback para o aluno" onLayout={(e)=>setAlturaDoFeedback(Math.round(e.nativeEvent.layout.height))}
      style={[estilos.apoio,{width:larguraDoApoio,minHeight:alturaMinima},gruda?GRUDADA:null]}>
      {feedback}
    </View>
  </View>;
}

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native. Sem `overflowY`: nunca rola por dentro. */
const GRUDADA={position:'sticky',top:TOPO_DO_APOIO} as unknown as ViewStyle;

const estilos=StyleSheet.create({
  composicao:{width:'100%',alignSelf:'center',gap:espaco(3)},
  pilha:{gap:espaco(3)},
  // `flex-start`: sem ele a coluna do feedback estica até a altura da principal e o `sticky` não tem para onde andar.
  linha:{flexDirection:'row',alignItems:'flex-start',gap:VAO_DA_PRINCIPAL},
  principal:{flex:1,minWidth:0,gap:espaco(3)},
  apoio:{flexShrink:0,alignSelf:'flex-start',gap:espaco(3)},
  // Respostas e prescrição lado a lado, da mesma altura (o último cartão da mais curta estica: sem faixa vazia embaixo).
  comparar:{flexDirection:'row',alignItems:'stretch',gap:VAO_DA_PRINCIPAL},
  coluna:{flex:1,flexBasis:0,minWidth:0,gap:espaco(3)},
  campo:{gap:espaco(0.5),flexGrow:1},
  cresce:{flexGrow:1},
  fila:{flexWrap:'nowrap',alignItems:'flex-start'},
  fixo:{flexShrink:0},
  encolhe:{flexShrink:1,minWidth:0},
  semCorte:{overflow:'visible'},
  porCima:{zIndex:10},
  faixa:{flexDirection:'row',alignItems:'center',gap:espaco(0.5),paddingVertical:espaco(0.5)},
  titulo:{flexShrink:1},
});

function EditorFeedback({atualizacao:a,rascunho,aoMudar,aoSalvar,recarregar,fila,aoAcabar}: {
  atualizacao:Atualizacao;rascunho:RascunhoDoFeedback;aoMudar:(r:RascunhoDoFeedback)=>void;aoSalvar:(a:Atualizacao)=>void;recarregar:()=>void;
  /** A lista de onde o treinador veio: com ela, "Enviar e abrir a próxima" é o principal. */
  fila:FilaDeAtualizacoes|null;aoAcabar:()=>void;
}) {
  const {pode}=useSessao();
  const {editando,texto}=rascunho;
  const mudar=(parte:Partial<RascunhoDoFeedback>)=>aoMudar({...rascunho,...parte});
  const [enviando,setEnviando]=useState<'so-enviar'|'e-abrir'|null>(null);
  const ocupado=enviando!==null;
  // Saiu da tela com o envio em curso: a resposta não abre outra por cima de onde a pessoa está.
  const naTela=useRef(true);
  useEffect(()=>{naTela.current=true;return ()=>{naTela.current=false;};},[]);
  const [conflito,setConflito]=useState(false);
  const [marcando,setMarcando]=useState(false);
  const idDoContador=useId();
  const [alturaDoMarcar,setAlturaDoMarcar]=useState(0);
  const {width}=useWindowDimensions();
  const {avisar}=useAviso();
  // Sai de "Para revisar" sem enviar nada ao aluno (10/12: o treinador já agiu, por exemplo criando a pasta nova).
  const marcarRevisada=async()=>{
    if(!a.id||a.versao==null)return;
    setMarcando(true);
    try {
      aoSalvar(await marcarAtualizacaoRevisada(a.id,a.versao));atualizarContadoresDoMenu();avisar('Atualização marcada como revisada.','sucesso');
    }catch(erro){
      if(erro instanceof ErroApi && erro.status===409)setConflito(true);
      else avisar(textoDoErro(erro),'perigo');
    }finally{setMarcando(false);}
  };
  const salvar=async(eAbrir?:FilaDeAtualizacoes)=>{
    if(!texto.trim()){avisar('Escreva o feedback antes de enviar.','perigo');return;}
    if(!a.id||a.versao==null){avisar('Não foi possível enviar: a atualização não veio completa. Recarregue a tela e tente de novo.','perigo');return;}
    setEnviando(eAbrir?'e-abrir':'so-enviar');
    try {
      // Antes de enviar: respondida, ela sai da lista e o lugar dela se perde. Falha aqui não segura o envio.
      const seguinte=eAbrir?await itensDaFila(eAbrir).then((itens)=>seguinteDaFila(itens,a.id)).catch(()=>undefined):undefined;
      const resultado=await responderAtualizacao(a.id,texto,a.versao);
      aoSalvar(resultado);atualizarContadoresDoMenu();
      if(eAbrir&&seguinte===undefined)avisar('Feedback enviado. Não foi possível abrir a próxima: toque em "Próxima ›".','atencao');
      else avisar('Feedback enviado.','sucesso');
      if(!eAbrir||!naTela.current)return;
      if(seguinte)router.replace(caminhoAtualizacaoTreinador(seguinte,eAbrir) as never);
      else if(seguinte===null)aoAcabar();
    }catch(erro){
      if(erro instanceof ErroApi && erro.status===409)setConflito(true);
      else avisar(textoDoErro(erro),'perigo');
    }finally{setEnviando(null);}
  };
  if(!editando)return <>
    <FeedbackAtualizacao feedback={a.feedback} style={estilos.cresce} />
    <Permitido codigo="ATUALIZACAO_RESPONDER"><Botao rotulo="Editar feedback" tipo="secundario" aoTocar={()=>mudar({editando:true})} /></Permitido>
  </>;
  // O motivo de cada botão desabilitado vai na dica dele (no celular, escrito embaixo): nenhuma linha solta entre os dois.
  const motivoDoEnviar=conflito?'Recarregue antes de enviar.':!texto.trim()?'Escreva o feedback.':undefined;
  const motivoDoMarcar=conflito?'Recarregue antes de marcar.':texto.trim()?'Envie o feedback ou apague o texto.':undefined;
  const emFila=a.feedback?null:fila;
  const comMarcar=a.fase==='ENVIADA'&&!!a.id;
  // Lado a lado sem quebrar a fila: na coluna de 360 o "Marcar como revisada" quebra o rótulo em duas linhas e o "Enviar"
  // acompanha a altura dele. Só com a dica (web com o menu lateral); no celular o motivo fica embaixo do botão e cada um tem a sua.
  const mesmaAltura=comMarcar&&Platform.OS==='web'&&width>=LARGURA_MENU_LATERAL&&alturaDoMarcar>0?{minHeight:alturaDoMarcar}:undefined;
  return <CartaoComDica titulo="Feedback para o aluno" rotuloDaDica="Sobre o feedback para o aluno" dica={explicacaoDaRevisao(a,pode('ATUALIZACAO_RESPONDER'))??SOBRE_O_FEEDBACK}>
    <View style={estilos.campo}>
      <CampoQueCresce rotulo="Seu feedback para o aluno" valor={texto} aoMudar={(t)=>mudar({texto:t})} linhas={5} maximoDeLinhas={Infinity} preencher
        maxLength={FEEDBACK_MAXIMO} editable={!ocupado} ajudaForaDoCampo={{id:idDoContador,texto:`Até 4.000 caracteres.`}} />
      <ContadorDeCaracteres usados={texto.length} maximo={FEEDBACK_MAXIMO} nativeID={idDoContador} />
    </View>
    {conflito?<MensagemErro texto="Outra pessoa alterou; recarregue." tentarDeNovo={recarregar} />:null}
    {/* Veio de uma lista e ainda sem feedback: o principal envia e segue; o "Enviar feedback" fica, secundário, ao lado do marcar. */}
    {emFila?<Permitido codigo="ATUALIZACAO_RESPONDER"><DicaDoBotao rotulo="Enviar e abrir a próxima" motivo={motivoDoEnviar}>
      {(noBotao)=><Botao rotulo="Enviar e abrir a próxima" cheio={width<LARGURA_MENU_LATERAL} carregando={enviando==='e-abrir'} desabilitado={!!motivoDoEnviar||marcando||ocupado} motivo={noBotao} aoTocar={()=>void salvar(emFila)} />}
    </DicaDoBotao></Permitido>:null}
    {/* Enviar e marcar (secundário) lado a lado, na mesma fila e da mesma altura. */}
    <LinhaDeAcoes style={estilos.fila}>
      <Permitido codigo="ATUALIZACAO_RESPONDER"><View style={estilos.fixo}><DicaDoBotao rotulo="Enviar feedback" motivo={motivoDoEnviar}>
        {(noBotao)=><Botao rotulo="Enviar feedback" tipo={emFila?'secundario':'primario'} carregando={enviando==='so-enviar'} desabilitado={!!motivoDoEnviar||marcando||ocupado} motivo={emFila?undefined:noBotao} style={mesmaAltura} aoTocar={()=>void salvar()} />}
      </DicaDoBotao></View></Permitido>
      {/* Com texto digitado, marcar perderia o rascunho (ele volta ao gravado quando a versão muda): envie ou apague antes. */}
      {comMarcar?<Permitido codigo="ATUALIZACAO_RESPONDER"><View style={estilos.encolhe} onLayout={(e)=>setAlturaDoMarcar(Math.round(e.nativeEvent.layout.height))}>
        <DicaDoBotao rotulo="Marcar como revisada" motivo={motivoDoMarcar}>
          {(noBotao)=><Botao rotulo="Marcar como revisada" tipo="secundario" carregando={marcando} desabilitado={!!motivoDoMarcar||ocupado} motivo={noBotao}
            aoTocar={()=>void marcarRevisada()} />}
        </DicaDoBotao>
      </View></Permitido>:null}
      {a.feedback?<View style={estilos.encolhe}><Botao rotulo="Cancelar edição" tipo="fantasma" desabilitado={ocupado} aoTocar={()=>aoMudar(rascunhoInicial(a))} /></View>:null}
    </LinhaDeAcoes>
  </CartaoComDica>;
}

/**
 * Cartão com o ⓘ logo depois do título (o de `treinador/contratos/PrazoParaAssinar`): a faixa é desenhada aqui e o cartão fica
 * sem `overflow: hidden`, senão o balão do ⓘ e a dica do botão desabilitado, que saem do cartão na coluna de 360, seriam cortados.
 */
function CartaoComDica({titulo,rotuloDaDica,dica,children}:{titulo:string;rotuloDaDica:string;dica:string;children:ReactNode}) {
  const {cores,bordas}=useTema();
  const {width}=useWindowDimensions();
  const [aberta,setAberta]=useState(false);
  const recuo=espaco(width>=LARGURA_MENU_LATERAL?2.5:2);
  const cabecalho=<View style={[estilos.faixa,{paddingHorizontal:recuo,borderBottomColor:cores.divisor,borderBottomWidth:bordas.bloco,borderTopLeftRadius:RAIO-bordas.bloco,borderTopRightRadius:RAIO-bordas.bloco,backgroundColor:cores.superficie}]}>
    <Texto variante="bloco" nivel={2} style={estilos.titulo}>{titulo}</Texto>
    <DicaDeTexto rotulo={rotuloDaDica} texto={dica} aoMudar={setAberta} />
  </View>;
  return <Cartao cabecalho={cabecalho} preencher style={[estilos.semCorte,estilos.cresce,aberta?estilos.porCima:null]}>{children}</Cartao>;
}


const itensDaFila=async(fila:FilaDeAtualizacoes)=>(await listarAtualizacoesPagina(fila.situacao,0,fila.meus,filtroDaFila(fila),ordemDaLista(fila.situacao,fila.ordem)?.valor)).itens;

/**
 * "Próxima ›" da revisão em fila: busca a lista de onde o treinador veio, na mesma ordem, e abre a primeira que não é esta, trocando a
 * tela (replace) para o voltar não acumular uma por atualização revisada. No fim da lista, avisa a tela (`aoAcabar`).
 */
function ProximaDaFila({fila,idAtual,aoAcabar}:{fila:FilaDeAtualizacoes;idAtual:string|null;aoAcabar:()=>void}) {
  const [buscando,setBuscando]=useState(false);
  const {avisar}=useAviso();
  const proxima=async()=>{
    setBuscando(true);
    try {
      const item=proximaDaFila(await itensDaFila(fila),idAtual);
      if(item)router.replace(caminhoAtualizacaoTreinador(item,fila) as never);
      else aoAcabar();
    }catch(erro){avisar(textoDoErro(erro),'perigo');}
    finally{setBuscando(false);}
  };
  return <Botao rotulo="Próxima ›" rotuloAcessivel="Abrir a próxima atualização da lista" tipo="secundario" carregando={buscando} aoTocar={()=>void proxima()} />;
}
