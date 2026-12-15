import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Atualizacao, ConteudoQuestionario } from '../api/tipos';
import { NAO_RESPONDEU, resumoDoTreinador } from '../dominio/atualizacaoQuestionario';
import { pontosDeAtencaoVisiveis } from '../dominio/atualizacao';
import { numeroParaTela } from '../dominio/formatos';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { baixarFotoDoTreinador, pesosDoAluno } from '../api/rotas';
import { tomDaVariacaoDoPeso } from '../dominio/corDaVariacaoDoPeso';
import { linhaDaMeta } from '../dominio/metaDoPesoNaFicha';
import { useSessao } from '../sessao/SessaoProvider';
import { useCarregar } from '../ui/useCarregar';
import { idsDeFotos } from '../dominio/fotosAtualizacao';
import { CampoFotos } from '../aluno/atualizacao/fotos/CampoFotos';
import { ALVO_DAS_FOTOS } from './revisao/RespostasDaRevisao';
import { AlvoDeRolagem } from '../ui/AlvoDeRolagem';
import { comDica } from '../ui/LinhaDaLista';
import { useFaixaDaTela } from '../ui/Tela';
import { LinhaDoCicloNaAtualizacao } from './ciclo/CicloNaFicha';
import { Cartao } from '../ui/Cartao';
import { Selo, type TipoSelo } from '../ui/Selo';
import { fundoPintado, superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';

/**
 * Resumo do período: peso e variação (se o questionário pergunta o peso), perguntas em destaque e dados do sistema. A
 * situação (selo com ícone) e o questionário em uso ficam na faixa do cartão, não soltos na tela; cada número é um
 * item do bloco (fundo `superficie2` e borda), como os blocos de número da ficha. A variação leva seta, sinal e a cor
 * da meta efetiva do aluno, que vem da lista de pesos (`GET /alunos/{id}/pesos`); sem ela, fica sem cor. A unidade fica no
 * rótulo ("Variação (kg)"), como no peso: o valor é só número, sem a palavra misturada à fonte dos números. `antes` entra no
 * topo do cartão (o "O que mudou" da revisão). Lote 2 de `docs/planos/atualizacoes-pontos-de-atencao.md`: o peso anterior fica
 * dentro do cartão do peso ("antes: 76,0 kg"), a meta num selo no da variação (a frase inteira na dica), os treinos do período
 * viram um número (âmbar quando foram ponto de atenção) e as fotos ficam só aqui, na seção "Fotos", um grupo por pergunta.
 */
export function ResumoDaAtualizacao({atualizacao:a,modelo,selo,descricao,antes,acaoDasFotos}: {atualizacao:Atualizacao;modelo:ConteudoQuestionario;selo?:{texto:string;tipo:TipoSelo;Icone?:LucideIcon}|null;descricao?:string;antes?:ReactNode;
  /** Na revisão, o atalho para comparar e "Gerar imagem" (o cartão Fotos da aba Evolução). */ acaoDasFotos?:ReactNode}) {
  const {cores,variante}=useTema();
  const {pode,regrasAtencaoHabilitada}=useSessao();
  const faixa=useFaixaDaTela();
  const resumo=resumoDoTreinador(modelo,a.respostas,a.resumo);
  // Com uma casa, como o número da tela: "0" nunca ganha seta nem cor.
  const variacao=resumo.peso?.variacao==null?null:Math.round(resumo.peso.variacao*10)/10;
  // A meta é só para a cor: falhou ou sem permissão, a variação fica sem cor e nada de erro na tela.
  const meta=useCarregar(variacao!==null&&pode('ALUNO_SENSIVEL_LER')?`meta-do-peso:${a.alunoId}`:null,
    ()=>pesosDoAluno(a.alunoId).then(l=>l.find(p=>p.metaDoPeso)?.metaDoPeso??null,()=>null)).dados??null;
  const tom=tomDaVariacaoDoPeso(variacao,meta);
  const corDaVariacao=tom==='positivo'?cores.sucesso:tom==='problema'?cores.perigo:undefined;
  // Cartão de indicador pintado (23/11): a caixa da variação com meta ganha a cor da situação (`ui/superficiePintada`).
  const pintar=(cor?:string)=>cor?superficiePintada(cor,cores.superficie2,variante,cores):null;
  const sinal=(valor:number)=>valor>0?`▲ +${pesoComCasas(valor)}`:valor<0?`▼ −${pesoComCasas(-valor)}`:pesoComCasas(0);
  // A meta explica a cor da variação: chip curto no cartão, a frase inteira na dica.
  const linha=variacao?linhaDaMeta(meta,'equipe'):null;
  const metaCurta=meta==='REDUZIR'?'meta: reduzir':meta==='AUMENTAR'?'meta: aumentar':null;
  // Os dias com treino viram um número como os outros; âmbar quando foram ponto de atenção do envio.
  const poucosTreinos=pontosDeAtencaoVisiveis(regrasAtencaoHabilitada,pode)&&(a.atencao??[]).some(f=>f.tipo==='POUCOS_TREINOS');
  const numeros:Numero[]=[
    ...(resumo.peso?[
      {rotulo:'Peso (kg)',valor:resumo.peso.valor==null?'—':pesoComCasas(resumo.peso.valor),
        extra:<Texto variante="pequeno" style={TABULAR}>{`antes: ${resumo.pesoAnterior==null?'—':`${pesoComCasas(resumo.pesoAnterior)} kg`}`}</Texto>},
      {rotulo:'Variação (kg)',valor:variacao==null?'—':sinal(variacao),cor:corDaVariacao,
        extra:linha&&metaCurta?<View ref={comDica(linha)} style={estilos.chip}><Selo texto={metaCurta} tipo="neutro" /></View>:undefined},
    ]:[]),
    {rotulo:'Treinos no período',valor:resumo.diasComTreino==null?'—':String(resumo.diasComTreino),cor:poucosTreinos?cores.atencao:undefined,
      extra:resumo.mediaDiasPorSemana!=null&&resumo.diasComTreino?<Texto variante="pequeno" style={TABULAR}>{`≈${numeroParaTela(resumo.mediaDiasPorSemana,1)} por semana`}</Texto>:undefined},
    ...resumo.destaques.map(d=>({rotulo:d.rotulo,valor:d.nota?.valor??d.texto,extra:d.nota?.escala?<Texto variante="pequeno">{d.nota.escala}</Texto>:undefined})),
  ];
  // Fotos da atualização (um grupo por pergunta FOTOS, até 6), só aqui: a pergunta de fotos das respostas leva a esta seção.
  const perguntasFotos=modelo.secoes.flatMap(s=>s.perguntas).filter(p=>p.tipo==='FOTOS');
  const grupos=perguntasFotos.map(p=>{
    const fotos=idsDeFotos(a.respostas?.[p.id]);
    const rotulo=perguntasFotos.length>1?(p.rotulo.trim()||'Fotos'):'Fotos';
    return <View key={p.id} style={estilos.grupoDeFotos}>
      {fotos.length&&a.id?<CampoFotos pergunta={p} valor={a.respostas?.[p.id]??null} rotulo={rotulo} miniatura={faixa==='compacta'?120:160}
        carregarDaEquipe={(foto)=>baixarFotoDoTreinador(a.id!,foto)} />
        :<><Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto><Texto variante="suave">{NAO_RESPONDEU}</Texto></>}
    </View>;
  });
  return <Cartao titulo="Resumo do período" descricao={descricao} acoes={selo?<Selo texto={selo.texto} tipo={selo.tipo} Icone={selo.Icone} />:undefined}>
    {antes}
    <View style={estilos.numeros}>
      {numeros.map(({rotulo,valor,cor,extra},i)=>{const p=pintar(cor);return <View key={`${i}:${rotulo}`} testID={`numero-do-resumo:${rotulo}`} style={[estilos.numero,{backgroundColor:cores.superficie2,borderColor:p?.borda??cores.borda},p?fundoPintado(p):null]}>
        <Texto variante="rotulo">{rotulo}</Texto><Texto variante="destaque" numerico cor={p?.texto}>{valor}</Texto>{extra??null}
      </View>;})}
    </View>
    <LinhaDoCicloNaAtualizacao alunoId={a.alunoId} pastaId={a.pastaId} data={a.dataAtualizacao} />
    {grupos.length?<AlvoDeRolagem chave={ALVO_DAS_FOTOS} style={estilos.fotos}>
      <View style={estilos.cabecaDasFotos}><Texto variante="secao" nivel={3}>Fotos</Texto>{acaoDasFotos??null}</View>
      {/* No estreito, os grupos num carrossel horizontal; com espaço, lado a lado quebrando a linha. */}
      {faixa==='compacta'?<ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={estilos.carrossel}>{grupos}</ScrollView>
        :<View style={estilos.gruposDeFotos}>{grupos}</View>}
    </AlvoDeRolagem>:null}
  </Cartao>;
}
interface Numero {rotulo:string;valor:string;cor?:string;extra?:ReactNode}
const TABULAR={fontVariant:['tabular-nums' as const]};
const estilos=StyleSheet.create({numeros:{flexDirection:'row',flexWrap:'wrap',gap:espaco(1.5)},numero:{flexGrow:1,flexBasis:130,minWidth:0,gap:espaco(0.5),borderWidth:1,borderRadius:RAIO,padding:espaco(1.5)},
  chip:{alignSelf:'flex-start'},cabecaDasFotos:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:espaco(1)},fotos:{gap:espaco(1)},gruposDeFotos:{flexDirection:'row',flexWrap:'wrap',gap:espaco(3)},carrossel:{gap:espaco(3)},grupoDeFotos:{gap:espaco(0.5)}});
