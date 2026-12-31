import { router } from 'expo-router';
import { Asterisk, Bell, CalendarRange, Save } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ErroApi } from '../../api/cliente';
import { doMesmoDono } from '../../api/dono';
import { atualizacaoAluno, avisarAtrasoAtualizacao, enviarAtualizacao, marcarFeedbackVisto } from '../../api/rotas';
import type { Atualizacao, RespostaAtualizacao, RespostasAtualizacao } from '../../api/tipos';
import { limitesNovaDataAtraso, novaDataAtrasoValida, podeResponderAtualizacao, SELO_ENVIADA_DO_ALUNO, statusAtualizacao } from '../../dominio/atualizacao';
import { rascunhoVigente } from '../../dominio/atualizacaoQuestionario';
import { erroDoEnvioNoCampo } from '../../dominio/campoItensDoPlano';
import { configDoCiclo, ehCicloNatural, temInicioRecente } from '../../dominio/cicloMenstrual';
import { dataDaTelaNaFaixa, erroDaData } from '../../dominio/datasValidas';
import { avisoDeNaoEnviada, outraParaEnviar, rascunhoTemRespostas, type NaoEnviada } from '../../dominio/envioDaAtualizacao';
import { dataParaTela, hojeIso, somarDias } from '../../dominio/formatos';
import { errosRespostasAtualizacao, respostasParaEnviar } from '../../dominio/respostasAtualizacao';
import { useAluno } from '../../offline/AlunoProvider';
import { chaveDoRascunhoDaAtualizacao, type RascunhoAtualizacao } from '../../offline/repositorioLocal';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { Alerta, Bloqueado } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { useCicloDaAluna } from '../useCicloDaAluna';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { useHojeIso } from '../useDiaDeHoje';
import { FeedbackAtualizacao } from './FeedbackAtualizacao';
import { ContextoDeFotos } from './fotos/ControleDeFotos';
import { useFotosDoFormulario, type EstadoDasFotos } from './fotos/useFotosDoFormulario';
import { QuestionarioAtualizacao } from './QuestionarioAtualizacao';
import { useItensDaAtualizacao } from './useItensDaAtualizacao';

/** Quanto o envio espera os treinos do aparelho subirem: passou disso, a atualização vai assim mesmo. */
const ESPERA_DOS_TREINOS_MS=10_000;
export function FormularioAtualizacao({atualizacao,somenteLeitura=false,rascunho,abrirAtraso,recarregar}: {
  atualizacao:Atualizacao;somenteLeitura?:boolean;rascunho:RascunhoAtualizacao|null;abrirAtraso:boolean;recarregar:()=>void;
}) {
  const hoje = useHojeIso();
  const {repositorio,online,atualizarAtualizacao,pendentes,sincronizarAgora}=useAluno();
  const {avisar}=useAviso();
  const reduzido=useMovimentoReduzido();
  const [atual,setAtual]=useState(atualizacao);
  const itens=useItensDaAtualizacao(atual);
  const [vigente]=useState(()=>rascunhoVigente(rascunho,atualizacao));
  const [respostas,setRespostas]=useState<RespostasAtualizacao>(atual.enviadaEm ? atual.respostas??{} : rascunho ? vigente.respostas : atual.respostas??{});
  // Fotos tiradas e ainda não enviadas (só no celular): ficam na pasta privada do app, aqui só os nomes.
  const [locais,setLocais]=useState<Record<string,string[]>>(()=>atual.enviadaEm ? {} : rascunho?.fotosLocais ?? {});
  const ultimo=useRef<EstadoDasFotos>({respostas,locais});
  const [erros,setErros]=useState<Record<string,string>>({});
  const [ocupado,setOcupado]=useState(false);
  const [enviada,setEnviada]=useState(false);
  const [outra,setOutra]=useState<{dia:string}|null>(null);
  const [atraso,setAtraso]=useState(abrirAtraso&&!somenteLeitura);
  const [data,setData]=useState(dataParaTela(atual.atrasoAte??somarDias(atual.dataAtualizacao??hojeIso(),2)));
  const [motivo,setMotivo]=useState(atual.atrasoMotivo??'');
  const [erroData,setErroData]=useState<string|null>(null);
  const scroll=useRef<ScrollView>(null);
  const moldura=useRef<View>(null);
  const campos=useRef(new Map<string,View>());
  const deslocamento=useRef(0);
  const leitura=somenteLeitura||atual.fase==='ENVIADA'||atual.fase==='REVISADA';
  const rascunhoAdaptado=vigente.adaptado&&!leitura&&!atual.enviadaEm;
  const liberada=podeResponderAtualizacao(atual,hoje);
  // Fica no alto da tela até o envio dar certo. Reabriu com respostas guardadas (envio que falhou, app fechado no meio ou
  // só o rascunho): já nasce ligado, senão o aluno acha que mandou.
  const [naoEnviada,setNaoEnviada]=useState<NaoEnviada|null>(()=>!leitura&&liberada&&rascunhoTemRespostas(rascunho)?{motivo:'RASCUNHO'}:null);
  const dataOriginal=atual.dataAtualizacao??hoje;
  const limites=limitesNovaDataAtraso(hoje,dataOriginal);
  useEffect(()=>{
    if (!atual.id || !atual.feedback?.naoLido || !online) return;
    const id=atual.id;
    marcarFeedbackVisto(id).then(async()=>{
      setAtual(a=>({...a,feedback:a.feedback?{...a.feedback,naoLido:false}:null}));
      const salva=await repositorio.lerAtualizacao();
      if(salva?.id===id && salva.feedback) await atualizarAtualizacao({...salva,feedback:{...salva.feedback,naoLido:false}});
    })
      .catch(()=>undefined);
  },[atual.id,atual.feedback?.naoLido,online,repositorio,atualizarAtualizacao]);
  const rascunhoRegravado=useRef(false);
  useEffect(()=>{
    // Rascunho de outra versão vira o da versão em uso: a próxima abertura já o encontra assim.
    // Só uma vez por montagem: `atualizacao` chega novo a cada foco e não pode sobrescrever o que o aluno digitou depois.
    const chave=chaveDoRascunhoDaAtualizacao(atualizacao);
    if(rascunhoRegravado.current||!rascunhoAdaptado||!chave||!atualizacao.questionarioVersaoId)return;
    rascunhoRegravado.current=true;
    void repositorio.salvarRascunhoAtualizacao(chave,{questionarioVersaoId:atualizacao.questionarioVersaoId,respostas:vigente.respostas,
      ...(rascunho?.fotosLocais?{fotosLocais:rascunho.fotosLocais}:{})}).catch(()=>undefined);
  },[rascunhoAdaptado,atualizacao,repositorio,vigente.respostas,rascunho?.fotosLocais]);
  const gravarRascunho=(estado:EstadoDasFotos)=>{
    const chave=chaveDoRascunhoDaAtualizacao(atual);
    if(chave && atual.questionarioVersaoId) void repositorio.salvarRascunhoAtualizacao(chave,{
      questionarioVersaoId:atual.questionarioVersaoId,respostas:estado.respostas,...(Object.keys(estado.locais).length?{fotosLocais:estado.locais}:{})})
      .catch(()=>avisar('Não foi possível salvar o rascunho no aparelho.','perigo'));
  };
  // Respostas e fotos mudam juntas (uma foto enviada vira id na resposta): o último estado fica na ref, para um envio
  // de foto que demora não gravar por cima do que o aluno digitou enquanto isso.
  const aplicar=(estado:EstadoDasFotos)=>{
    ultimo.current=estado;
    setRespostas(estado.respostas);setLocais(estado.locais);
    gravarRascunho(estado);
  };
  const fotos=useFotosDoFormulario({usuarioId:repositorio.usuarioId,destino:atual.pastaId?{pastaId:atual.pastaId}:null,online,editavel:!leitura&&liberada&&!ocupado,locais,
    ler:()=>ultimo.current,aplicar});
  const mudar=(id:string,valor:RespostaAtualizacao)=>{
    aplicar({respostas:{...ultimo.current.respostas,[id]:valor},locais:ultimo.current.locais});
    setErros(atuais=>{const copia={...atuais};delete copia[id];return copia;});
  };
  const mostrarErros=(novos:Record<string,string>)=>{
    setErros(novos);
    // Erro geral da API (ex.: campo `data`, "libera um dia antes") aparece com a mensagem dela.
    setNaoEnviada({motivo:'CAMPOS',mensagem:novos.respostas??novos.data});
    const primeiro=Object.keys(novos)[0];
    if(!primeiro)return;
    campos.current.get(primeiro)?.measureInWindow((_x,y)=>moldura.current?.measureInWindow((_sx,sy)=>{
      scroll.current?.scrollTo({y:Math.max(0,deslocamento.current+y-sy-16),animated:!reduzido});
    }));
  };
  const enviar=async()=>{
    if(!atual.modelo || !atual.pastaId || !atual.questionarioVersaoId){setNaoEnviada({motivo:'RECUSADA',mensagem:'Feche a tela e abra de novo.'});return;}
    const noAparelho=Object.fromEntries(Object.entries(locais).map(([id,nomes])=>[id,nomes.length]));
    const encontrados=errosRespostasAtualizacao(atual.modelo,respostas,fotos.habilitado===true,noAparelho,hojeIso(),itens);
    if(Object.keys(encontrados).length){mostrarErros(encontrados);return;}
    if(!online){setNaoEnviada({motivo:'SEM_INTERNET'});return;}
    setOcupado(true);
    const versao=atual.questionarioVersaoId;
    // As fotos e o envio são de quem tocou em Enviar, mesmo que a conta mude no meio.
    const meu=doMesmoDono();
    let saiu=false;
    try {
      // Treinos ainda no aparelho sobem antes: os dias treinados que o servidor aceita são os que ele já tem. Falhou ou
      // demorou, envia assim mesmo (o servidor aponta o dia no campo).
      if(pendentes>0) await Promise.race([sincronizarAgora().catch(()=>undefined),new Promise(pronto=>setTimeout(pronto,ESPERA_DOS_TREINOS_MS))]);
      // As fotos do aparelho sobem agora (uma a uma) e viram ids nas respostas; falhou uma, o resto fica salvo para tentar de novo.
      const completas=fotos.habilitado===true ? await fotos.subirLocais(meu) : ultimo.current.respostas;
      // Resposta de pergunta escondida por condição não vai (o servidor também a descartaria).
      const prontas=respostasParaEnviar(atual.modelo,completas,fotos.habilitado===true);
      saiu=true;
      const resultado=await meu(()=>enviarAtualizacao(atual,versao,prontas));
      // O treinador já recebeu: falha ao arrumar o aparelho não pode virar "não foi enviada".
      await atualizarAtualizacao(resultado).catch(()=>undefined);
      await repositorio.apagarRascunhoAtualizacao(chaveDoRascunhoDaAtualizacao(atual)??atual.pastaId).catch(()=>undefined);
      await fotos.apagarLocais().catch(()=>undefined);
      setAtual(resultado);setNaoEnviada(null);setEnviada(true);
      // A pasta pode ter outra em aberto: sem dizer, a pendência que continua no Início parece esta que não foi.
      void atualizacaoAluno().then(async vigente=>{await atualizarAtualizacao(vigente);setOutra(outraParaEnviar(resultado,vigente,hojeIso()));}).catch(()=>undefined);
    } catch(erro) {
      if(erro instanceof ErroApi && erro.campos.length) {
        const perguntas=new Map(atual.modelo.secoes.flatMap(s=>s.perguntas).map(p=>[p.id,p]));
        mostrarErros(Object.fromEntries(erro.campos.map(c=>[c.field,erroDoEnvioNoCampo(perguntas.get(c.field),c.message)])));
      }
      else if(erro instanceof ErroApi && erro.semConexao) setNaoEnviada({motivo:saiu?'SEM_RESPOSTA':'SEM_INTERNET'});
      else {
        // Todo 409 recarrega (questionário trocado, pasta que deixou de ser a atual, atualização já enviada), menos o peso do
        // dia gravado ao mesmo tempo: esse só pede para enviar de novo.
        const recarrega=erro instanceof ErroApi && erro.status===409 && erro.codigo!=='PESO_JA_REGISTRADO';
        const jaEnviada=erro instanceof ErroApi && erro.codigo==='ATUALIZACAO_JA_ENVIADA';
        // Recarregar pode remontar o formulário: o motivo vai no aviso que só sai ao fechar, e o alerta do alto volta com o rascunho.
        if(recarrega) avisar(textoDoErro(erro),jaEnviada?undefined:'atencao');
        setNaoEnviada(jaEnviada?null:recarrega?{motivo:'RASCUNHO'}:{motivo:'RECUSADA',mensagem:textoDoErro(erro)});
        if(recarrega) {
          // Guarda o que está na tela (com a versão antiga) para a remontagem reconciliar com o questionário novo.
          // Já enviada: o rascunho não serve mais.
          if(jaEnviada) {
            await repositorio.apagarRascunhoAtualizacao(chaveDoRascunhoDaAtualizacao(atual)??atual.pastaId).catch(()=>undefined);
            await fotos.apagarLocais();
          } else {
            const estado=ultimo.current;
            await repositorio.salvarRascunhoAtualizacao(chaveDoRascunhoDaAtualizacao(atual)??atual.pastaId,{questionarioVersaoId:atual.questionarioVersaoId,respostas:estado.respostas,
              ...(Object.keys(estado.locais).length?{fotosLocais:estado.locais}:{})}).catch(()=>undefined);
          }
          recarregar();
        }
      }
    } finally {setOcupado(false);}
  };
  const salvarAtraso=async()=>{
    if(!atual.pastaId)return;
    const nova=dataDaTelaNaFaixa(data,'PLANEJAMENTO');
    if(!nova || !novaDataAtrasoValida(hojeIso(),dataOriginal,nova)){
      const naFaixa=erroDaData(data,'Nova data','PLANEJAMENTO');
      if(naFaixa){setErroData(naFaixa);return;}
      setErroData(`Escolha uma data de ${dataParaTela(limites.minimo)} até ${dataParaTela(limites.maximo)}.`);return;
    }
    if(!online){avisar('Conecte-se para avisar o atraso. Seu rascunho continua salvo.');return;}
    setOcupado(true);
    try {
      const resultado=await avisarAtrasoAtualizacao(atual,nova,motivo);
      await atualizarAtualizacao(resultado);
      setAtual(resultado);setAtraso(false);avisar('Atraso avisado.');
    }catch(erro){
      const campo=erro instanceof ErroApi ? erro.campos.find(c=>c.field==='novaData') : undefined;
      if(campo)setErroData(campo.message);
      else avisar(textoDoErro(erro),'perigo');
    }finally{setOcupado(false);}
  };
  if(enviada)return <Cartao titulo="Atualização enviada">
    <Selo {...SELO_ENVIADA_DO_ALUNO} /><Texto>Aguardando o treinador.</Texto>
    {outra?<>
      <Texto>{`Você ainda tem a atualização de ${outra.dia} para enviar.`}</Texto>
      <Botao rotulo={`Responder a de ${outra.dia}`} aoTocar={()=>{router.replace('/aluno/atualizacao');recarregar();}} />
    </>:null}
    <Botao rotulo="Voltar ao início" tipo={outra?'secundario':undefined} aoTocar={()=>router.replace('/aluno')} />
  </Cartao>;
  const aviso=naoEnviada&&!leitura?avisoDeNaoEnviada(naoEnviada):null;
  return <>
    {aviso?<Alerta tom={naoEnviada?.motivo==='RASCUNHO'?'atencao':'perigo'} titulo={aviso.titulo} texto={aviso.texto}>
      {aviso.tentarDeNovo?<View style={estilos.acaoDoAviso}><Botao rotulo="Tentar de novo" tipo="secundario" carregando={ocupado} aoTocar={()=>void enviar()} /></View>:null}
    </Alerta>:null}
    <View ref={moldura} style={{flex:1,minHeight:0}}>
    <ScrollView ref={scroll} onScroll={evento=>{deslocamento.current=evento.nativeEvent.contentOffset.y;}}
      scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={estilos.conteudo}>
      <FeedbackAtualizacao feedback={atual.feedback} />
      {!leitura?<AvisoDaMenstruacao />:null}
      {!leitura&&!liberada&&atual.dataAtualizacao?<Bloqueado titulo={`Disponível a partir de ${dataParaTela(somarDias(atual.dataAtualizacao,-1))}`} texto="O formulário libera um dia antes da data da atualização. Até lá você pode consultar as perguntas." />:null}
      <Selo {...statusAtualizacao(atual)} />
      {rascunhoAdaptado&&vigente.mudou?<Cartao><Texto>Seu treinador atualizou o questionário. Confira as respostas.</Texto></Cartao>:null}
      {somenteLeitura&&!atual.enviadaEm?<Texto>Esta atualização é de um período anterior. Só é possível consultar.</Texto>:null}
      <Cartao titulo="Instruções">
        {atual.modelo?.instrucoes.map((texto,i)=><Texto key={i}>{texto}</Texto>)}
        {!leitura?<ListaComIcones itens={[
          {icone:Asterisk,texto:'Os campos com * são obrigatórios.'},
          {icone:Save,texto:'O rascunho fica salvo neste aparelho. Seu treinador só recebe depois de você tocar em Enviar atualização.'},
        ]} />:null}
      </Cartao>
      <ContextoDeFotos.Provider value={fotos.controle}>
        <QuestionarioAtualizacao modelo={atual.modelo} dataAtualizacao={atual.dataAtualizacao} resumo={atual.resumo} respostas={respostas}
          aoMudar={!leitura&&liberada&&!ocupado?mudar:undefined} erros={erros} campos={campos} progresso={!leitura&&liberada} travado={!leitura} itens={itens} />
      </ContextoDeFotos.Provider>
      {!leitura&&liberada?<Botao rotulo="Enviar atualização" carregando={ocupado} aoTocar={()=>void enviar()} />:null}
      {!leitura?<Botao rotulo="Vou atrasar" tipo="fantasma" desabilitado={ocupado} aoTocar={()=>setAtraso(true)} />:null}
    </ScrollView>
    </View>
    <Folha titulo="Vou atrasar" visivel={atraso} aoFechar={()=>setAtraso(false)}
      rodape={<Botao rotulo="Avisar treinador" carregando={ocupado} aoTocar={()=>void salvarAtraso()} />}>
      <ListaComIcones itens={[
        {icone:Bell,texto:'Seu treinador receberá o aviso.'},
        {icone:CalendarRange,texto:`Escolha uma data de ${dataParaTela(limites.minimo)} até ${dataParaTela(limites.maximo)}.`},
      ]} />
      <CampoData rotulo="Nova data" regra="PLANEJAMENTO" valor={data} aoMudar={valor=>{setData(valor);setErroData(null);}} erro={erroData} />
      <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={300} linhas={3} />
    </Folha>
  </>;
}

function AvisoDaMenstruacao() {
  const ciclo = useCicloDaAluna();
  if (!ciclo.online || !ciclo.dados?.ativo) return null;
  const { momentos, hoje } = configDoCiclo(ciclo.dados);
  if (!ehCicloNatural(momentos, hoje) || temInicioRecente(ciclo.dados.registros ?? [], hoje)) return null;
  return <ItemDeLista titulo="Confira se sua última menstruação está registrada" href="/aluno/ciclo" />;
}

const estilos=StyleSheet.create({conteudo:{gap:espaco(3),paddingBottom:espaco(3)},acaoDoAviso:{flexDirection:'row',marginTop:espaco(1)}});
