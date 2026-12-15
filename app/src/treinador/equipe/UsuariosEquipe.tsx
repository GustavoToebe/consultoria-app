import * as Clipboard from 'expo-clipboard';
import { Ban, Clock, Infinity as SemFim, Link2, Lock, Mail, ShieldCheck, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as api from '../../api/rotas';
import type { ConviteEquipe, MembroEquipe, PerfilEquipe } from '../../api/equipeTipos';
import { naOrdem } from '../../dominio/filtrosComuns';
import { chipsDosFiltros, filtrarMembros, SEM_FILTROS, semOFiltro, SITUACOES_DO_MEMBRO, type ChaveDoFiltro, type FiltrosDeMembros } from '../../dominio/filtrosDeMembros';
import { dataHoraParaTela } from '../../dominio/formatos';
import { MOTIVO_FORA_DO_PLANO } from '../../dominio/funcionalidadesDoPlano';
import { avisoDoLimiteAbaixo, FRASES_DO_LIMITE, lerLimiteDeAlunos, limiteParaCampo, textoDoLimite, textoDosAlunosDeHoje } from '../../dominio/limiteDeAlunos';
import { perfisAtribuiveis, podeCancelarConvite, podeConvidar, podeEditarMembro, podeEditarPerfil } from '../../dominio/perfilEquipe';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { useCarregar } from '../../ui/useCarregar';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { InterruptorComMotivo } from '../vitrine/InterruptorComMotivo';
import { EscolhaDoPerfil } from './EscolhaDoPerfil';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { NoPlano } from '../../ui/NoPlano';
import { Permitido } from '../../ui/Permitido';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Tabela } from '../../ui/Tabela';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAvisoDoPlano } from '../../ui/useAvisoDoPlano';
import { contagemPorPerfil, semConvites } from './convitesEPerfis';
import { LateralDosMembros, VAO_DA_LATERAL } from './LateralDosMembros';
import { useAtorEquipe } from './useAtorEquipe';

export function UsuariosEquipe({membros,perfis,recarregar}:{membros:MembroEquipe[];perfis:PerfilEquipe[];recarregar:()=>void}) {
  const [editar,setEditar]=useState<MembroEquipe|'novo'|null>(null);
  const [cancelar,setCancelar]=useState<MembroEquipe|null>(null);const [ocupado,setOcupado]=useState(false);const {avisar}=useAviso();
  const ator=useAtorEquipe();
  const {temFuncionalidade}=useSessao();
  // Equipe fora do plano: dá para ver e desativar membros, mas não convidar nem renovar convite.
  const convidaLiberado=temFuncionalidade('EQUIPE');
  // Filtros da lista (`docs/planos/filtros-nas-listas.md`, D11): a lista vem inteira, então filtram aqui.
  const [busca,setBusca]=useState('');const [filtros,setFiltros]=useState<FiltrosDeMembros>(SEM_FILTROS);
  const opcoesDePerfil=perfis.map(p=>({valor:p.id,rotulo:p.nome}));
  // Tela larga (revisão de 24/11): da faixa larga em diante cada dado do membro ganha a sua coluna (Tabela) e, ao lado, a
  // coluna de ~360 px com os convites pendentes (saem da tabela, sem duplicar) e a equipe por perfil, que filtra a tabela.
  // A tabela ocupa o resto, sem teto: as abas e o conteúdo terminam na mesma borda. Abaixo, a lista de linhas de sempre,
  // com os convites nela.
  const faixa=useFaixaDaTela();const emTabela=faixa==='larga'||faixa==='ultralarga';
  const base=emTabela?semConvites(membros):membros;const convites=emTabela?membros.filter(m=>m.convitePendente):[];
  const visiveis=filtrarMembros(base,filtros,busca);const chips=chipsDosFiltros(filtros,perfis);
  // Sem "Convite pendente" na tela larga: os convites estão na coluna ao lado e o filtro deixaria a tabela vazia.
  const situacoes=emTabela?SITUACOES_DO_MEMBRO.filter(s=>s.valor!=='CONVITE'):SITUACOES_DO_MEMBRO;
  const perfilFiltrado=filtros.perfis.length===1?filtros.perfis[0]:null;
  const filtrarPerfil=(id:string)=>setFiltros({...filtros,perfis:perfilFiltrado===id?[]:[id]});
  // `curto`: na coluna de 360 px o nome já está acima dos botões ("Renovar", "Cancelar"); o leitor de tela ouve o nome junto.
  const acoesDoMembro=(m:MembroEquipe,curto=false)=><>
    {podeEditarMembro(ator,m,perfis)&&(convidaLiberado||!m.convitePendente)?<Permitido codigo="USUARIO_ALTERAR"><Botao rotulo={m.convitePendente?(curto?'Renovar':'Renovar convite'):'Editar'} rotuloAcessivel={m.convitePendente?`Renovar convite de ${m.nome}`:`Editar ${m.nome}`} tipo="secundario" aoTocar={()=>setEditar(m)}/></Permitido>:null}
    {podeCancelarConvite(ator,m,perfis)?<Permitido codigo="USUARIO_ALTERAR"><Botao rotulo={curto?'Cancelar':'Cancelar convite'} rotuloAcessivel={`Cancelar convite de ${m.nome}`} tipo="perigoTexto" aoTocar={()=>setCancelar(m)}/></Permitido>:null}
  </>;
  const cancelarConvite=async()=>{if(!cancelar)return;setOcupado(true);try{await api.cancelarConviteEquipe(cancelar.id);avisar('Convite cancelado.','sucesso');setCancelar(null);recarregar();}catch(e){avisar(textoDoErro(e),'perigo');setCancelar(null);}finally{setOcupado(false);}};
  const cartao=<Cartao style={emTabela?estilos.tabelaAoLado:undefined} titulo="Membros da equipe" descricao="Convide pessoas por e-mail e escolha o perfil de cada uma." acoes={podeConvidar(ator,perfis)?<NoPlano funcionalidade="EQUIPE"><Permitido codigo="USUARIO_ALTERAR"><Botao rotulo="Convidar membro" aoTocar={()=>setEditar('novo')}/></Permitido></NoPlano>:undefined}>
    <BarraDeFiltros busca={{valor:busca,aoMudar:setBusca,placeholder:'Nome ou e-mail'}} valor={filtros} aoAplicar={setFiltros} limpo={SEM_FILTROS} chips={chips}
      aoTirar={(chave)=>setFiltros(semOFiltro(filtros,chave as ChaveDoFiltro))}
      painelLateral={{titulo:'Filtros de membros'}}
      resultado={{itens:{um:'membro',varios:'membros'},contar:(r)=>filtrarMembros(base,r,busca).length}}
      seletores={(atuais,mudar)=><>
        <GrupoDoPainel titulo="Identificação" primeiro>
          <SelecaoMultiplaSuspensa rotulo="Perfil" opcoes={opcoesDePerfil} marcados={new Set(atuais.perfis)} aoMudar={(m)=>mudar({...atuais,perfis:naOrdem(m,opcoesDePerfil)})} rotuloDeTodos="Todos" style={{alignSelf:'stretch'}}/>
        </GrupoDoPainel>
        <GrupoDoPainel titulo="Situação">
          <ChipsMultiplos rotulo="Situação" opcoes={situacoes} marcados={atuais.situacoes} aoMudar={(situacoes)=>mudar({...atuais,situacoes})}/>
        </GrupoDoPainel>
      </>}/>
    {base.length&&!visiveis.length?<Vazio titulo="Nenhum membro encontrado" texto="Tente outro nome ou tire algum filtro." acao={chips.length?{rotulo:'Limpar filtros',aoTocar:()=>setFiltros(SEM_FILTROS)}:undefined}/>:null}
    {/* Linhas comparáveis (P3): nome em destaque, perfil e situação logo abaixo (texto neutro: convite pendente é espera, não
        pendência de quem olha) e e-mail, último acesso e limite como contexto. No PC as ações ficam à direita. Na tabela
        larga só o Membro cresce com a sobra; as outras colunas têm largura fixa, para os dados não se espalharem. */}
    {visiveis.length&&emTabela?<Tabela rotulo="Membros da equipe" larguraMinima={760} vao={espaco(3)} linhas={visiveis} chave={m=>m.id} colunas={[
      {chave:'membro',titulo:'Membro',flex:1,minimo:240,principal:true,render:m=><View><Texto style={{fontFamily:fontes.medio}}>{m.nome}</Texto><Texto variante="suave">{m.email}</Texto></View>},
      {chave:'perfil',titulo:'Perfil',largura:180,render:m=><Texto>{m.perfilNome}</Texto>},
      {chave:'situacao',titulo:'Situação',largura:120,render:m=><Texto>{situacaoDoMembro(m)}</Texto>},
      {chave:'acesso',titulo:'Último acesso',largura:170,render:m=><Texto variante="suave" numerico>{dataHoraParaTela(m.ultimoAcesso)||'—'}</Texto>},
      {chave:'limite',titulo:'Limite',largura:140,render:m=><Texto variante="suave">{textoDoLimite(m.limiteDeAlunos)}</Texto>},
      {chave:'acoes',titulo:'Ações',largura:128,acao:true,alinhar:'direita',render:m=><View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'flex-end',gap:espaco(1)}}>{acoesDoMembro(m)}</View>},
    ]}/>:null}
    {visiveis.length&&!emTabela?<ListaDeLinhas>{visiveis.map(m=><LinhaDaLista key={m.id} titulo={m.nome}
      metadados={`${m.perfilNome} · ${situacaoDoMembro(m)}`}
      descricao={m.convitePendente?`${m.email} · Convite até ${dataHoraParaTela(m.conviteExpiraEm)}`:`${m.email} · Último acesso: ${dataHoraParaTela(m.ultimoAcesso)||'—'} · ${textoDoLimite(m.limiteDeAlunos)}`}
      acoes={acoesDoMembro(m)}/>)}</ListaDeLinhas>:null}
  </Cartao>;
  return <>
    {emTabela?<View style={estilos.ladoALado}>
      {cartao}
      <LateralDosMembros convites={convites} acoesDoConvite={m=>acoesDoMembro(m,true)} contagens={contagemPorPerfil(perfis,membros)} perfilFiltrado={perfilFiltrado} aoTocarPerfil={filtrarPerfil}/>
    </View>:cartao}
    <PainelConfirmacao visivel={!!cancelar} titulo="Cancelar convite?" mensagem={`O link enviado para ${cancelar?.email??''} deixa de funcionar.`} perigo rotuloConfirmar="Cancelar convite" carregando={ocupado} aoConfirmar={()=>void cancelarConvite()} aoCancelar={()=>setCancelar(null)}/>
    {editar?<EditorUsuario membro={editar==='novo'?null:editar} perfis={perfis} aoFechar={()=>setEditar(null)} recarregar={recarregar}/>:null}
  </>;
}
/** Situação do membro em texto, ao lado do perfil ("Treinadora · Ativo"). */
function situacaoDoMembro(m:MembroEquipe):string {
  return m.convitePendente?'Convite pendente':m.ativo?'Ativo':'Inativo';
}
function EditorUsuario({membro,perfis,aoFechar,recarregar}:{membro:MembroEquipe|null;perfis:PerfilEquipe[];aoFechar:()=>void;recarregar:()=>void}) {
  const novo=!membro||membro.convitePendente;
  const ator=useAtorEquipe();
  const opcoes=perfisAtribuiveis(ator,perfis,membro&&!membro.convitePendente?membro:undefined);
  // Limite de alunos (supervisão da equipe, D2): só o Administrador grava (a API confere o perfil de acesso total) e só
  // membro que já é usuário (convite pendente não tem). O administrador também pode ter limite (D18).
  const mostraLimite=!novo&&ator.administrador;
  const limiteGravado=membro?.limiteDeAlunos??null;
  const [limiteTexto,setLimiteTexto]=useState(limiteParaCampo(limiteGravado));const [erroDoLimite,setErroDoLimite]=useState<string|null>(null);
  const leituraDoLimite=lerLimiteDeAlunos(limiteTexto);
  const limiteInvalido=mostraLimite&&!leituraDoLimite.ok;
  const erroDoLimiteVisivel=erroDoLimite??(leituraDoLimite.ok?null:leituraDoLimite.erro);
  // "Hoje: N alunos" (D6): a mesma conta do limite (ativos com ele como responsável), só para quem vê o limite. Falhou: some.
  const hoje=useCarregar(mostraLimite&&membro?`alunos-do-membro:${membro.id}`:null,()=>api.listarAlunos({filtros:[['situacao','ATIVO'],['responsavel',membro!.id]],tamanho:1}).then(p=>p.total));
  const alunosHoje=hoje.erro?null:hoje.dados??null;
  const avisoDoLimite=leituraDoLimite.ok?avisoDoLimiteAbaixo(alunosHoje,leituraDoLimite.limite):null;
  const [nome,setNome]=useState(membro?.nome??'');const [email,setEmail]=useState(membro?.email??'');
  const [perfilId,setPerfilId]=useState(membro&&opcoes.some(p=>p.id===membro.perfilId)?membro.perfilId:opcoes.find(p=>p.nome==='Assistente')?.id??opcoes[0]?.id??'');
  const [ativo,setAtivo]=useState(membro?.ativo??true);const [confirmar,setConfirmar]=useState(false);
  const [convite,setConvite]=useState<ConviteEquipe|null>(null);const [erro,setErro]=useState<unknown>(null);const [ocupado,setOcupado]=useState(false);const {avisar}=useAviso();
  const avisarDoPlano=useAvisoDoPlano();const {temFuncionalidade,usuario,pode}=useSessao();
  // Segmentos iguais só na folha do PC: em 390 px cinco perfis iguais não cabem e o seletor fica como antes.
  const folhaCentral=useWindowDimensions().width>=LARGURA_MENU_LATERAL;
  // A própria pessoa não troca o próprio perfil nem se desativa (a API recusa): mostra o perfil só para leitura.
  const euMesmo=!!membro&&!membro.convitePendente&&membro.id===usuario?.id;
  // Reativar membro inativo conta no limite do plano: fora do plano de equipe fica desabilitado.
  const reativacaoBloqueada=!!membro&&!membro.convitePendente&&!membro.ativo&&!temFuncionalidade('EQUIPE');
  // Depois de uma falha parcial (membro salvo, limite não), a nova tentativa parte do que a API devolveu: não repete o
  // PUT do membro se nada dele mudou desde então, nem pede de novo "Desativar membro?" (D25).
  const [salvo,setSalvo]=useState<MembroEquipe|null>(null);
  const atual=salvo??membro;
  const corpoDoMembro=atual&&!novo?{nome:nome.trim(),perfilId:euMesmo?atual.perfilId:perfilId,ativo:euMesmo?atual.ativo:ativo}:null;
  // Alteração pendente (só no editar): o que o membro tem gravado (`atual`, que já vale depois de uma falha parcial) e o limite.
  const mudou=!novo&&!!corpoDoMembro&&!!atual&&(corpoDoMembro.nome!==atual.nome||corpoDoMembro.perfilId!==atual.perfilId||corpoDoMembro.ativo!==atual.ativo
    ||(mostraLimite&&limiteTexto.trim()!==limiteParaCampo(limiteGravado)));
  const {fechar,aviso}=useFecharComAviso(true,mudou&&!convite,aoFechar);
  const {cores}=useTema();
  const membroMudou=!salvo||!corpoDoMembro||corpoDoMembro.nome!==salvo.nome||corpoDoMembro.perfilId!==salvo.perfilId||corpoDoMembro.ativo!==salvo.ativo;
  const salvar=async()=>{setConfirmar(false);setOcupado(true);setErro(null);setErroDoLimite(null);let membroSalvo=!membroMudou;try{if(novo||!membro||!corpoDoMembro)setConvite(await api.convidarMembro({nome:nome.trim(),email:email.trim(),perfilId}));else{
    if(membroMudou){setSalvo(await api.alterarMembro(membro.id,corpoDoMembro));membroSalvo=true;}
    // Rota própria do limite, só quando mudou (cada gravação é auditada). Vai depois: o 422 dela não desfaz o resto.
    if(mostraLimite&&leituraDoLimite.ok&&leituraDoLimite.limite!==limiteGravado)await api.definirLimiteDeAlunos(membro.id,leituraDoLimite.limite);
    avisar('Membro atualizado.','sucesso');aoFechar();}recarregar();}
    catch(e){if(membroSalvo){recarregar();const campo=errosPorCampo(e).limite;if(campo)setErroDoLimite(campo);else setErro(e);avisar('Nome, perfil e situação foram salvos; o limite de alunos não.','perigo');}
    else if(avisarDoPlano(e))aoFechar();else setErro(e);}finally{setOcupado(false);}};
  const copiar=async(texto:string)=>{try{await Clipboard.setStringAsync(texto);avisar('Copiado.','sucesso');}catch{avisar('Selecione o texto e copie à mão.','neutro');}};
  const compartilhar=async()=>{if(!convite)return;try{if(Platform.OS==='web'){if(typeof navigator.share==='function')await navigator.share({title:'Convite para a equipe',url:convite.link});else await copiar(convite.link);}else await Share.share({message:convite.link});}catch{avisar('Não foi possível compartilhar. Use Copiar link do convite.','neutro');}};
  return <>
    <Folha visivel titulo={convite?'Convite criado':novo?'Convidar membro':'Editar membro'} aoFechar={fechar} telaCheiaNoCelular={!novo}
      statusDoRodape={mudou?<IndicadorDeSalvamento situacao="pendente" salvoAs={null}/>:undefined}
      rodape={convite?<Botao rotulo="Concluir" aoTocar={aoFechar}/>:<><Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar}/><Botao rotulo={novo?'Enviar convite':'Salvar membro'} carregando={ocupado} desabilitado={!nome.trim()||(!perfilId&&!euMesmo)||(novo&&!email.trim())||limiteInvalido} motivo={limiteInvalido?'Corrija o limite de alunos.':undefined} aoTocar={()=>{if(!novo&&atual?.ativo&&!ativo)setConfirmar(true);else void salvar();}}/></>}>
      {convite?<>
        {convite.emailEnviado?<Texto>O e-mail do convite já foi enviado para {email.trim()}. Você também pode mandar o link por WhatsApp ou outro meio.</Texto>
        :<Texto>O e-mail do convite não foi enviado agora. Você pode mandar o link por outro meio, mas o código para aceitar também vai para {email.trim()}: se a pessoa não o receber, convide de novo mais tarde.</Texto>}
        <ListaComIcones itens={[
          { icone: ShieldCheck, texto: 'Para aceitar, a pessoa confirma o e-mail com um código de 6 dígitos enviado para ele na hora.' },
          { icone: Clock, texto: `Válido até ${dataHoraParaTela(convite.expiraEm)}.` },
          { icone: Link2, texto: 'O link só pode ser usado uma vez.' },
        ]}/>
        <Texto selectable>{convite.link}</Texto>
        <View style={{flexDirection:'row',gap:espaco(1),flexWrap:'wrap'}}><Botao rotulo="Copiar link do convite" tipo="secundario" aoTocar={()=>void copiar(convite.link)}/><Botao rotulo="Compartilhar convite" tipo="secundario" aoTocar={()=>void compartilhar()}/></View>
      </>:<>
        {novo?<ListaComIcones itens={[
          { icone: Mail, texto: 'O convite vai por e-mail na hora, e o link fica disponível para copiar ou compartilhar.' },
          { icone: ShieldCheck, texto: 'Para aceitar, a pessoa confirma o e-mail com um código enviado para ele.' },
        ]}/>:null}
        {membro?.convitePendente?<Texto variante="suave">Gerar outro convite invalida o anterior.</Texto>:null}
        {novo?null:<View style={estilos.topo}>
          <IniciaisDePerfil nome={membro?.nome} tamanho={48}/>
          <View style={estilos.topoTextos}>
            <Texto variante="bloco">{membro?.nome}</Texto>
            <View style={estilos.email}>
              <Lock size={14} color={cores.textoSuave} aria-hidden/>
              <Texto variante="suave" selectable style={{flexShrink:1}}>{email}</Texto>
            </View>
            <Texto variante="pequeno">O e-mail é o login do membro e não muda aqui.</Texto>
          </View>
        </View>}
        <Campo rotulo="Nome do membro" valor={nome} aoMudar={setNome} maxLength={120}/>
        {novo?<Campo rotulo="E-mail do membro" valor={email} aoMudar={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={254}/>:null}
        {euMesmo?<><CampoLeitura rotulo="Perfil do membro" valor={membro.perfilNome}/><Texto variante="pequeno">Você não pode trocar o próprio perfil nem se desativar. Peça a outro administrador.</Texto></>
          :novo?<Escolha rotulo="Perfil do membro" segmentosIguais={folhaCentral} opcoes={opcoes.map(p=>({valor:p.id,rotulo:p.nome}))} valor={perfilId} aoMudar={setPerfilId}/>
          :<EscolhaDoPerfil rotulo="Perfil" perfis={opcoes} valor={perfilId} aoMudar={setPerfilId} comPermissoes={p=>pode('PERFIL_ALTERAR')&&podeEditarPerfil(ator,p)}/>}
        {!novo&&!euMesmo?<InterruptorComMotivo rotulo="Membro ativo" valor={ativo} aoMudar={setAtivo} desabilitado={reativacaoBloqueada} motivo={`${MOTIVO_FORA_DO_PLANO}.`}
          ajuda={ativo?AJUDA_DO_ATIVO:AJUDA_DO_INATIVO}/>:null}
        {mostraLimite?<View style={estilos.limite}>
          <View style={estilos.linhaDoLimite}>
            <View style={estilos.campoDoLimite}><Campo rotulo="Limite de alunos (opcional)" valor={limiteTexto} aoMudar={(t)=>{setLimiteTexto(t);setErroDoLimite(null);}} numerico keyboardType="number-pad" inputMode="numeric" maxLength={4} placeholder="Sem limite"
              erro={erroDoLimiteVisivel} erroSemTexto/></View>
            {alunosHoje!==null?<View style={estilos.hoje}><Texto variante="suave">{textoDosAlunosDeHoje(alunosHoje)}</Texto></View>:null}
          </View>
          {erroDoLimiteVisivel?<MensagemDeErro erro={erroDoLimiteVisivel}/>:null}
          {avisoDoLimite?<Alerta tom="atencao" texto={avisoDoLimite}/>:null}
          <ListaComIcones itens={comIcones(FRASES_DO_LIMITE,[Users,SemFim,Ban,ShieldCheck])}/>
        </View>
          :!novo?<><CampoLeitura rotulo="Limite de alunos" valor={textoDoLimite(limiteGravado)}/><Texto variante="pequeno">Só um administrador altera o limite de alunos.</Texto></>:null}
      </>}
      {erro?<MensagemErro texto={textoDoErro(erro)}/>:null}
      {aviso}
    </Folha>
    <PainelConfirmacao visivel={confirmar} titulo="Desativar membro?" mensagem="A sessão será encerrada e ele não poderá entrar até ser reativado." perigo rotuloConfirmar="Desativar membro" aoConfirmar={()=>void salvar()} aoCancelar={()=>setConfirmar(false)}/>
  </>;
}

/** O efeito real de desativar (D7, conferido no código): a sessão cai, o login é recusado e ninguém perde o responsável. */
const AJUDA_DO_ATIVO='Desativar encerra a sessão dele na hora e bloqueia a entrada; os alunos continuam com ele como responsável.';
const AJUDA_DO_INATIVO='Inativo: não entra no app; os alunos continuam com ele como responsável.';

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  topoTextos: { flex: 1, minWidth: 0, gap: 2 },
  email: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  limite: { gap: espaco(1) },
  linhaDoLimite: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(2), rowGap: espaco(1) },
  // Campo curto (até 3 dígitos): não ocupa a largura toda.
  campoDoLimite: { width: 160 },
  // A altura do campo: o "Hoje" fica centrado na linha dele.
  hoje: { minHeight: 48, justifyContent: 'center' },
  // `flex-start`: a coluna ao lado tem a própria altura (e gruda ao rolar), não a da tabela.
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DA_LATERAL },
  tabelaAoLado: { flex: 1, minWidth: 0 },
});
