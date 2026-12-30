import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { contagensAtualizacoes, listarAtualizacoesPagina, responsaveisEquipe, TAMANHO_DA_PAGINA_DE_ATUALIZACOES } from '../../../api/rotas';
import { ErroApi } from '../../../api/cliente';
import type { SituacaoAtualizacao } from '../../../api/tipos';
import { caminhoAtualizacaoTreinador, pontosDeAtencaoVisiveis, statusAtualizacaoTreinador } from '../../../dominio/atualizacao';
import { dataSemAnoCorrente } from '../../../dominio/datasRelativas';
import { paraSetParams } from '../../../dominio/filtrosComuns';
import {
  CHAVES_DO_ENDERECO, chaveDosFiltros, chipsDosFiltros, lerDoEndereco, MAXIMO_DIAS, opcoesDeResponsavel, ordemDaLista, ORDENS,
  paraEndereco, pedidoDaApi, SEM_FILTROS, semOFiltro, TEXTO_DA_ORDEM_POR_DATA, TEXTO_DO_FILTRO_DE_ATENCAO, type ChaveDoFiltro, type FiltrosDeAtualizacoes,
} from '../../../dominio/filtrosDeAtualizacoes';
import { chipsDaAtualizacao, esperaDaAtualizacao } from '../../../dominio/chipsDaAtualizacao';
import { chipsDosPontos, linhaDaAtualizacao, pontoDePoucosTreinos } from '../../../dominio/pontosDeAtencao';
import { CartaoDaAtualizacao } from '../../../treinador/atualizacoes/CartaoDaAtualizacao';
import { CaixaSelecao } from '../../../ui/CaixaSelecao';
import { CamposDePeriodo } from '../../../treinador/SeletoresDeFiltro';
import { SelecaoMultiplaSuspensa } from '../../../ui/SelecaoMultiplaSuspensa';
import { BarraDeFiltros, GrupoDoPainel } from '../../../ui/BarraDeFiltros';
import { ALVOS_DO_TUTORIAL } from '../../../dominio/tutorial';
import { ICONE_DO_SELO } from '../../../treinador/iconesDosSelos';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Abas } from '../../../ui/Abas';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Cartao } from '../../../ui/Cartao';
import { Escolha } from '../../../ui/Escolha';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Grade } from '../../../ui/Grade';
import { colunasDaListaDeAtualizacoes, VAO_DA_LISTA } from '../../../dominio/colunasDaListaDeAtualizacoes';
import { useTema } from '../../../tema/TemaProvider';
import { Tela } from '../../../ui/Tela';
import { Texto } from '../../../ui/Texto';
import { useAtrasado } from '../../../ui/useCarregar';
import { useCarregarDaSessao } from '../../../ui/cacheDaSessao';
import { atualizarContadoresDoMenu } from '../../../treinador/contadoresDoMenu';
import { useSessao } from '../../../sessao/SessaoProvider';

const ABAS:{valor:SituacaoAtualizacao;rotulo:string}[]=[
  {valor:'PARA_REVISAR',rotulo:'Para revisar'},{valor:'ATRASADAS',rotulo:'Atrasadas'},
  {valor:'AVISARAM_ATRASO',rotulo:'Avisaram atraso'},{valor:'PROXIMAS',rotulo:'Próximas 7 dias'},
];
/** Fila vazia sem filtro: diz a situação escolhida (a explicação das abas fica na Ajuda). */
const VAZIO_DA_ABA:Record<SituacaoAtualizacao,string>={
  PARA_REVISAR:'Nenhuma atualização para revisar agora.',ATRASADAS:'Nenhuma atualização atrasada nesta lista.',
  AVISARAM_ATRASO:'Nenhum aviso de atraso nesta lista.',PROXIMAS:'Nenhuma atualização nos próximos 7 dias.',
};
/**
 * Atualizações enviadas pelos alunos: a situação nas abas (`?situacao=`, com a contagem) e, na barra de filtros, a busca
 * pelo nome, os responsáveis (vários) e a data (`docs/planos/filtros-nas-listas.md`, D5 e lote 2). Tudo vai à API (a
 * busca 300 ms depois de digitar); as abas contam com os mesmos filtros (`GET /atualizacoes/contagens`). Responsáveis e
 * data moram no endereço (`?meus=true` ou `?responsavel=<id>,nenhum`, `?de=&ate=`) e seguem, com a busca, para a
 * revisão em fila. Com as regras de atenção (`docs/planos/regras-de-atencao.md`, C5, e `docs/planos/atualizacoes-pontos-de-atencao.md`):
 * os pontos descritos em chips de atenção na linha (os 2 primeiros e "+N") e o filtro "Só com pontos de atenção" (`?comAtencao=true`), que também segue para a fila; só com a chave e as
 * permissões (`pontosDeAtencaoVisiveis`). "Para revisar" tem o "Ordenar por" (`?ordem=`, na API; padrão: quem espera há mais
 * tempo), que a fila da revisão segue; as outras abas são pela data da atualização.
 */
export default function ListaAtualizacoes() {
  const parametros=useLocalSearchParams<{situacao?:string;meus?:string;responsavel?:string;de?:string;ate?:string;busca?:string;comAtencao?:string;ordem?:string}>();
  const filtro=ABAS.find(a=>a.valor===parametros.situacao)?.valor??'PARA_REVISAR';
  const {usuario,pode,regrasAtencaoHabilitada}=useSessao();
  const atencao=pontosDeAtencaoVisiveis(regrasAtencaoHabilitada,pode);
  const filtros=lerDoEndereco(parametros,atencao);
  const ordem=ordemDaLista(filtro,parametros.ordem);
  // Só o que difere do padrão vai no endereço e na fila.
  const ordemEscolhida=ordem&&ordem!==ORDENS[0]?ordem.valor:undefined;
  const {fatorTexto}=useTema();const {width}=useWindowDimensions();
  // A busca vem do endereço só ao abrir (o "Voltar para a lista" da fila a traz); depois é digitada aqui.
  const [busca,setBusca]=useState(()=>typeof parametros.busca==='string'?parametros.busca.slice(0,100):'');
  const buscaAtrasada=useAtrasado(busca.trim(),300);
  const pedido=pedidoDaApi(filtros,buscaAtrasada,usuario?.id);
  const chave=chaveDosFiltros(filtros,buscaAtrasada);
  // A página volta à primeira quando muda a aba, a busca ou um filtro: ela só vale para a consulta em que foi escolhida.
  const consulta=`${filtro}:${ordem?.valor??''}:${chave}`;
  const [escolhida,setEscolhida]=useState({consulta:'',pagina:0});
  const pagina=escolhida.consulta===consulta?escolhida.pagina:0;
  const irParaPagina=(n:number)=>setEscolhida({consulta,pagina:n});
  // Cache da sessão (só em memória, da conta): voltar da revisão mostra a lista de antes na hora e a revalida por trás.
  const lista=useCarregarDaSessao(`atualizacoes:${usuario?.id}:${consulta}:${pagina}`,()=>listarAtualizacoesPagina(filtro,pagina,pedido.meus,pedido.filtro,ordem?.valor),{validade:0,aoVoltar:true});
  const {recarregar}=lista;
  // Contagem de cada aba com os mesmos filtros da lista; se falhar, as abas ficam sem número (nunca um número errado).
  const contagem=useCarregarDaSessao(`contagens-atualizacoes:${usuario?.id}:${chave}`,()=>contagensAtualizacoes(pedido.meus,pedido.filtro),{validade:0,aoVoltar:true});
  const contagens:Partial<Record<SituacaoAtualizacao,number>>=contagem.dados??{};
  const recarregarContagens=contagem.recarregar;
  const listaDeResponsaveis=useCarregarDaSessao(`responsaveis-atualizacoes:${usuario?.id}`,()=>responsaveisEquipe(),{validade:0});
  const responsaveis=listaDeResponsaveis.dados??[];
  // Sem permissão para ver a equipe (403) o filtro fica só com "Todos" e "Meus", sem aviso; qualquer outra falha avisa.
  const erroDosResponsaveis=listaDeResponsaveis.erro instanceof ErroApi&&listaDeResponsaveis.erro.status===403?null:listaDeResponsaveis.erro;
  const nomeDe=(id:string)=>responsaveis.find(r=>r.id===id)?.nome??null;
  const itens=lista.dados?.itens??[];
  const total=lista.dados?.total??0;
  const paginas=Math.max(1,Math.ceil(total/TAMANHO_DA_PAGINA_DE_ATUALIZACOES));
  // Revisou a última da última página: volta uma página em vez de mostrar uma página vazia.
  if(!lista.carregando&&lista.dados&&pagina>0&&pagina!==paginas-1&&itens.length===0&&total>0) irParaPagina(paginas-1);
  // Voltar da revisão também refaz o número "para revisar" do menu.
  useFocusEffect(useCallback(()=>{recarregar();recarregarContagens();atualizarContadoresDoMenu();},[recarregar,recarregarContagens]));
  // Trocar um filtro troca o endereço sem empilhar histórico (o voltar sai da tela); a aba fica.
  const aplicar=(novos:FiltrosDeAtualizacoes)=>router.setParams(paraSetParams(CHAVES_DO_ENDERECO,paraEndereco(novos)));
  const chips=chipsDosFiltros(filtros,nomeDe);
  const responsavelDaFila=pedido.filtro.responsavel&&typeof pedido.filtro.responsavel!=='string'?pedido.filtro.responsavel.join(','):undefined;
  const fila={situacao:filtro,meus:pedido.meus,...(responsavelDaFila?{responsavel:responsavelDaFila}:{}),...(pedido.filtro.de&&pedido.filtro.ate?{de:pedido.filtro.de,ate:pedido.filtro.ate}:{}),...(buscaAtrasada?{busca:buscaAtrasada}:{}),...(pedido.filtro.comAtencao?{comAtencao:true as const}:{}),...(ordemEscolhida?{ordem:ordemEscolhida}:{})};
  // A busca que vale é a que já foi à API (a lista na tela é dela).
  const filtrado=chips.length>0||!!buscaAtrasada;
  // Só o filtro de atenção ligado: o vazio diz o porquê e devolve a lista inteira.
  const soAtencao=!buscaAtrasada&&chips.length===1&&chips[0].chave==='atencao';
  return <Tela largura={LARGURA_LISTA} bordas={['top']}>
    <Cabecalho titulo="Atualizações" descricao="Revise os envios e acompanhe os prazos." mostrarMarca="celular" />
    <BarraDeFiltros alvo={ALVOS_DO_TUTORIAL.filtrosDasAtualizacoes} busca={{valor:busca,aoMudar:setBusca,placeholder:'Nome do aluno'}} valor={filtros} aoAplicar={aplicar} limpo={SEM_FILTROS}
      chips={chips} aoTirar={(chave)=>aplicar(semOFiltro(filtros,chave as ChaveDoFiltro))}
      painelLateral={{titulo:'Filtros de atualizações'}}
      // "Mostrar N atualizações": a mesma página 0 da aba em vigor, com o rascunho.
      resultado={{itens:{um:'atualização',varios:'atualizações'},total:lista.dadosDeOutraChave?undefined:lista.dados?.total,buscar:(r)=>{ const p=pedidoDaApi(r,buscaAtrasada,usuario?.id); return listarAtualizacoesPagina(filtro,0,p.meus,p.filtro).then(x=>x.total); }}}
      seletores={(atuais,mudar)=><>
        <GrupoDoPainel titulo="Identificação" primeiro>
          <SelecaoMultiplaSuspensa rotulo="Responsável" opcoes={opcoesDeResponsavel(responsaveis,usuario?.id)} marcados={new Set(atuais.responsaveis)} aoMudar={(m)=>mudar({...atuais,responsaveis:[...m]})} rotuloDeTodos="Todos" style={{alignSelf:'stretch'}} />
        </GrupoDoPainel>
        <GrupoDoPainel titulo="Datas">
          <CamposDePeriodo rotulo="Data da atualização" regra="PLANEJAMENTO" osDois maximoDias={MAXIMO_DIAS} valor={atuais.periodo} aoMudar={(periodo)=>mudar({...atuais,periodo})} />
        </GrupoDoPainel>
        {atencao?<GrupoDoPainel titulo="Regras de atenção">
          <CaixaSelecao rotulo={TEXTO_DO_FILTRO_DE_ATENCAO} ajuda="Envios que bateram em alguma regra sua." marcado={atuais.comAtencao===true}
            aoMudar={(marcado)=>mudar(marcado?{...atuais,comAtencao:true}:semOFiltro(atuais,'atencao'))} />
        </GrupoDoPainel>:null}
      </>}
      depois={ordem?<Escolha rotulo="Ordenar por" compacta={width<LARGURA_MENU_LATERAL} opcoes={ORDENS.map(({valor,rotulo})=>({valor,rotulo}))} valor={ordem.valor} aoMudar={(nova)=>router.setParams({ordem:nova===ORDENS[0].valor?undefined:nova})} />:undefined} />
    {/* A aba (situação) é um passo do histórico; os filtros da barra vão junto. */}
    <Abas abas={ABAS.map(a=>({...a,contagem:contagens[a.valor]}))} ativa={filtro} aoMudar={valor=>{ if(valor!==filtro) router.push({pathname:'/treinador/atualizacoes',params:{situacao:valor,...paraEndereco(filtros),...(parametros.ordem?{ordem:parametros.ordem}:{})}}); }} />
    {erroDosResponsaveis?<MensagemErro texto={`Não foi possível carregar a lista de responsáveis do filtro. ${textoDoErro(erroDosResponsaveis)}`} erro={erroDosResponsaveis} tentarDeNovo={listaDeResponsaveis.recarregar} />:null}
    {/* Falha não vira lista vazia: sem dados o vazio não aparece, só a mensagem com o tentar de novo. */}
    {lista.erro?<MensagemErro texto={`Não foi possível carregar as atualizações. ${textoDoErro(lista.erro)}`} erro={lista.erro} tentarDeNovo={recarregar} />:null}
    {lista.carregando?<Esqueleto />:null}
    {!lista.carregando && lista.dados && total===0?(filtrado
      ?soAtencao?<Vazio titulo="Nenhuma atualização com pontos de atenção" texto="Aparecem aqui os envios que bateram em alguma regra sua."
        acao={{rotulo:'Ver todas as atualizações',aoTocar:()=>aplicar(semOFiltro(filtros,'atencao'))}} />
      :<Vazio titulo={buscaAtrasada?`Nenhuma atualização para "${buscaAtrasada}"`:'Nenhuma atualização com esses filtros'} texto={!buscaAtrasada?'Tire algum filtro para ver mais atualizações.':chips.length?'Confira o nome ou tire algum filtro.':'Confira o nome ou limpe a busca.'}
        // "Limpar filtros" tira só os filtros (a busca é independente, D5); só com a busca, a saída é limpá-la.
        acao={chips.length?{rotulo:'Limpar filtros',aoTocar:()=>aplicar(SEM_FILTROS)}:{rotulo:'Limpar a busca',aoTocar:()=>setBusca('')}} />
      :<Vazio texto={VAZIO_DA_ABA[filtro]} />):null}
    {/* A aba já diz a lista: a faixa do cartão leva a contagem, não repete o nome da aba, e a
        ordem em vigor. Sem título o cartão não tinha faixa e a descrição nem aparecia. */}
    {itens.length?<Cartao titulo={`${total} ${total===1?'atualização':'atualizações'}`} descricao={ordem?.texto??TEXTO_DA_ORDEM_POR_DATA}>
      {/* As colunas saem da largura e valem para todas as linhas (21/12): cartões iguais, a sobra só no fim da última linha. */}
      <Grade gap={VAO_DA_LISTA} mesmaAltura colunas={(l)=>colunasDaListaDeAtualizacoes(l,fatorTexto)}>{itens.map(a=>{
        const status=statusAtualizacaoTreinador(a);const data=dataSemAnoCorrente(a.dataAtualizacao);
        // "Para revisar" inclui o envio de pasta anterior (10/12): a linha diz de qual período ele é.
        const meta=linhaDaAtualizacao(a);
        // Os pontos descritos (o mesmo texto do detalhe, `textoDoPonto`), em chips de atenção com a bandeira: os 2 primeiros e "+N".
        const chips=atencao?chipsDosPontos(a.atencao):{textos:[],mais:0};
        // O ponto "Poucos dias com treino" não ganha chip próprio: pinta o de treino.
        const daLinha=chipsDaAtualizacao(a,atencao?pontoDePoucosTreinos(a.atencao):null);
        // Enviada: a aba já diz "Para revisar"; no lugar do selo, há quanto tempo espera. Nas outras abas o selo diz o prazo.
        const espera=esperaDaAtualizacao(a);
        const selo=a.fase!=='ENVIADA'?{texto:status.curto,tipo:status.tipo,Icone:ICONE_DO_SELO[status.tipo]}
          :espera?{texto:espera.texto,tipo:espera.tom==='ambar'?'atencao' as const:'neutro' as const,dica:espera.dica}:null;
        // Com um responsável só na lista, repetir o avatar em todo cartão não diz nada.
        const responsavel=lista.dados?.variosResponsaveis&&a.responsavelId?nomeDe(a.responsavelId):null;
        const pontos=[...chips.textos,...(chips.mais?[`mais ${chips.mais} ${chips.mais===1?'ponto':'pontos'} de atenção`]:[]),
          ...daLinha.filter(c=>c.tom==='ambar').map(c=>`${c.texto}, poucos treinos registrados`)];
        return <CartaoDaAtualizacao key={a.id??a.pastaId} nome={a.nomeAluno??'Aluno'} selo={selo}
          chips={daLinha} atencao={chips} responsavel={responsavel}
          href={caminhoAtualizacaoTreinador(a,fila)} rotulo={[`Abrir atualização de ${a.nomeAluno??'aluno'}`,meta.texto||data,status.curto,...pontos,...(responsavel?[`responsável ${responsavel}`]:[])].join(', ')} />;
      })}</Grade>
      {total>TAMANHO_DA_PAGINA_DE_ATUALIZACOES?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:espaco(1),flexWrap:'wrap'}}>
        <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina===0} aoTocar={()=>irParaPagina(pagina-1)} />
        <Texto variante="suave">Página {pagina+1} de {paginas} · {total} atualizações</Texto>
        <Botao rotulo="Próxima" tipo="secundario" desabilitado={pagina+1>=paginas} aoTocar={()=>irParaPagina(pagina+1)} />
      </View>:null}
    </Cartao>:null}
  </Tela>;
}

