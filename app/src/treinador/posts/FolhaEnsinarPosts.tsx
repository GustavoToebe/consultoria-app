import { router } from 'expo-router';
import { CircleCheck, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { aprenderComPosts, previsaoDoAprendizado } from '../../api/posts';
import { comoEuTrabalho, salvarSecaoDoMetodo } from '../../api/rotas';
import { escolherFotos, FotoRecusada, prepararArquivosDeFoto, type FotoPronta, type FotosEscolhidas } from '../../aluno/atualizacao/fotos/prepararFoto';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import {
  bytesPorPrint, caracteresDasLegendas, comCampoLivre, erroDoEnvio, gruposDaSecaoDosPosts, itemDoErro, legendasEscritas, LINHAS_DA_LEITURA, linhasQueCabem, MAXIMO_DE_POSTS,
  textoDaSecaoDosPosts, type GrupoDoAprendizado, type GruposDoAprendizado as Grupos,
} from '../../dominio/aprenderComPosts';
import { comSecao, erroComALinha, erroDaSecao, linhasDoTexto, usoDosCombinados } from '../../dominio/comoEuTrabalho';
import { inteiroComMilhar, plural } from '../../dominio/formatos';
import { textoDoConsumo } from '../../dominio/post';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import type { ErroDoEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ehConflito, useDesligou } from '../agente/agente';
import { TextoGuardado } from '../agente/trabalho/EditorDaSecao';
import { GruposDoAprendizado } from './GruposDoAprendizado';
import { PassoDosPosts } from './PassoDosPosts';
import { descartarPrints, postsParaLer } from './postsParaLer';

const COMO_EU_TRABALHO = '/treinador/configuracoes/assistente-de-ia?aba=trabalho';
const CHAVE_DO_METODO = 'ensinar-posts-metodo';
const LENDO = 'Espere a leitura terminar.';
/** O que é guardado: sem linha vazia nem repetida, como a API confere. */
const paraGuardar = (g: Grupos) => linhasDoTexto(textoDaSecaoDosPosts(g)).join('\n');

type Erro = { texto: string; causa?: unknown; item?: { grupo: GrupoDoAprendizado; indice: number } | null } | null;

/**
 * "Ensinar com os seus posts": a pessoa cola legendas ou envia prints, vê o previsto e confirma; o que a leitura achou abre em
 * quatro grupos para ajustar e só "Usar nos meus posts" guarda, na seção `POSTS` do "Como eu trabalho". Com a seção já preenchida,
 * abre nela. A leitura é paga e não fica no servidor: sair antes de usar pergunta. Nada daqui vai a endereço, log ou aparelho.
 */
export function FolhaEnsinarPosts({ aoFechar }: { aoFechar: () => void }) {
  const metodo = useCarregar(CHAVE_DO_METODO, comoEuTrabalho);
  const inicial = useCarregar('ensinar-posts-previsao', () => previsaoDoAprendizado(0, 0));
  const [legendas, setLegendas] = useState<string[]>(['']);
  const [prints, setPrints] = useState<FotoPronta[]>([]);
  const [errosDosPrints, setErrosDosPrints] = useState<ErroDoEnvio[]>([]);
  const [preparando, setPreparando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [lendo, setLendo] = useState(false);
  /** O que está nos campos; nulo = o que já vale, sem mudança. */
  const [editados, setEditados] = useState<Grupos | null>(null);
  /** Os créditos da leitura que ainda não foi guardada. */
  const [pago, setPago] = useState<number | null>(null);
  const [refazendo, setRefazendo] = useState(false);
  const [conflito, setConflito] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<Erro>(null);
  // Trocar de passo abre a folha do começo: rolagem no topo e foco no primeiro campo.
  const [passo, setPasso] = useState(0);
  const { avisar } = useAviso();
  const desligou = useDesligou();
  const aberta = useRef(true);
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);

  const m = metodo.dados;
  const secao = m?.secoes.find((s) => s.secao === 'POSTS');
  const vigentes = gruposDaSecaoDosPosts(secao?.texto ?? '');
  const grupos = editados ?? vigentes;
  const alterado = editados !== null && paraGuardar(editados) !== paraGuardar(vigentes);
  const noResultado = !refazendo && (editados !== null || !!secao?.texto);

  const caracteres = caracteresDasLegendas(legendas);
  const posts = legendasEscritas(legendas).length + prints.length;
  const previsto = useCarregar(confirmando ? `ensinar-posts-${caracteres}-${prints.length}` : null, () => previsaoDoAprendizado(caracteres, prints.length));
  const conta = previsto.dadosDeOutraChave ? undefined : previsto.dados;
  const cabem = m ? linhasQueCabem(m) : 0;
  const semCredito = !!inicial.dados && inicial.dados.disponivel < inicial.dados.minimo;
  const motivoDeNaoLer = semCredito ? 'Faltam créditos.'
    : !cabem ? 'Abra espaço no Como eu trabalho.'
      : preparando ? 'Espere os prints ficarem prontos.' : erroDoEnvio(legendas, prints.length);
  const pronto = !!secao && (noResultado || !!inicial.dados);
  const temItem = !!paraGuardar(grupos);

  const descartar = () => { descartarPrints(prints); aoFechar(); };
  const { fechar, aviso } = useFecharComAviso(true, pago !== null || alterado || posts > 0, descartar, pago !== null
    ? { titulo: 'Sair sem usar?', mensagem: 'Esta leitura já foi paga e se perde se você sair agora.', sair: 'Sair e perder a leitura', continuar: 'Continuar aqui' }
    : alterado ? undefined
      : { titulo: 'Sair sem ler?', mensagem: 'As legendas e os prints que você trouxe se perdem.', sair: 'Sair sem ler', continuar: 'Continuar aqui' });
  const irPara = (posts: boolean) => { setErro(null); setRefazendo(posts); setPasso((p) => p + 1); };

  const receber = async (escolher: () => Promise<FotosEscolhidas>, sobra?: string) => {
    setErrosDosPrints([]);
    setPreparando(true);
    try {
      const { fotos, recusadas = [] } = await escolher();
      if (!aberta.current) { descartarPrints(fotos); return; }
      setPrints((atuais) => [...atuais, ...fotos]);
      setErrosDosPrints([...recusadas, ...(sobra ? [{ motivo: sobra }] : [])]);
    } catch (e) {
      setErrosDosPrints([{ motivo: e instanceof FotoRecusada ? e.message : textoDoErro(e) }]);
    } finally {
      setPreparando(false);
    }
  };
  // Na escolha vale o teto de um print só; `postsParaLer` encolhe de novo quando são muitos.
  const limites = { bytesMaximo: bytesPorPrint(1) };
  const vagas = MAXIMO_DE_POSTS - posts;

  const ler = async () => {
    if (lendo) return;
    setConfirmando(false);
    setLendo(true);
    setErro(null);
    try {
      const { creditos, ...achados } = await aprenderComPosts(await postsParaLer(legendas, prints));
      if (!aberta.current) return;
      setEditados(achados);
      setPago(creditos);
      irPara(false);
    } catch (e) {
      if (!aberta.current) return;
      if (desligou(e)) { descartar(); return; }
      setErro({ texto: erroDeConexao(e) ? `${textoDoErro(e)} Se a leitura já tinha começado, ela pode ter sido cobrada: confira os créditos antes de repetir.` : textoDoErro(e), causa: e });
      if (codigoApi(e) === 'CREDITOS_IA_ESGOTADOS') inicial.recarregar();
    } finally {
      if (aberta.current) setLendo(false);
    }
  };

  /** Outra pessoa mudou a seção: relê, e o que está nos campos continua. */
  const reler = async () => {
    try {
      metodo.definir(await comoEuTrabalho(), CHAVE_DO_METODO);
      setConflito(true);
    } catch (e) {
      setErro({ texto: textoDoErro(e), causa: e });
    }
  };

  const usar = async () => {
    if (!m || !secao || salvando) return;
    const texto = paraGuardar(grupos);
    const recusa = (mensagem: string, causa?: unknown) => setErro({ texto: erroComALinha(mensagem, texto), causa, item: itemDoErro(mensagem, texto, grupos) });
    const problema = erroDaSecao(texto, secao, m);
    if (problema) { recusa(problema); return; }
    setSalvando(true);
    setErro(null);
    try {
      await salvarSecaoDoMetodo('POSTS', { texto, versao: secao.versao });
      avisar(`Guardado. O ${NOME_DO_AGENTE} já usa isto nos seus posts.`, 'sucesso');
      descartar();
    } catch (e) {
      if (desligou(e)) { descartar(); return; }
      if (ehConflito(e)) await reler();
      else recusa(textoDoErro(e), e);
      setSalvando(false);
    }
  };

  const apagar = async () => {
    if (!m || !secao || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      metodo.definir(comSecao(m, await salvarSecaoDoMetodo('POSTS', { texto: '', versao: secao.versao })), CHAVE_DO_METODO);
      setEditados(null);
      setConflito(false);
      irPara(false);
      avisar(`Apagado. O ${NOME_DO_AGENTE} não usa mais o que aprendeu com os seus posts.`, 'sucesso');
    } catch (e) {
      if (desligou(e)) { descartar(); return; }
      if (ehConflito(e)) await reler();
      else setErro({ texto: textoDoErro(e), causa: e });
    }
    setSalvando(false);
    setApagando(false);
  };

  const falha = metodo.erro ?? inicial.erro;
  const corpo = !m || !secao || (!noResultado && !inicial.dados)
    ? falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} tentarDeNovo={() => { metodo.recarregar(); inicial.recarregar(); }} /> : <Esqueleto texto={`Carregando o que o ${NOME_DO_AGENTE} já aprendeu`} />
    : noResultado ? (
      <View style={estilos.corpo}>
        {pago !== null ? (
          <Alerta tom="atencao" titulo="Ainda não está valendo" texto={`Ajuste o que quiser e toque em “Usar nos meus posts”. Sair antes perde esta leitura, que já gastou ${plural(pago, 'crédito', 'créditos')}.`} />
        ) : null}
        {conflito ? (
          <Alerta tom="atencao" titulo="Isto mudou em outro lugar">
            <Texto>{secao.texto ? 'Agora está guardado:' : 'Agora não há nada guardado.'}</Texto>
            {secao.texto ? <TextoGuardado texto={secao.texto} /> : null}
            <Texto>“Usar nos meus posts” troca o guardado pelo que está nos campos.</Texto>
          </Alerta>
        ) : null}
        <ListaComIcones compacta itens={[
          ...(pago === null && secao.texto ? [{ icone: CircleCheck, tom: 'sucesso' as const, texto: `O ${NOME_DO_AGENTE} já usa isto quando escreve os posts da consultoria.` }] : []),
          { icone: ShieldCheck, texto: 'Confira se não ficou nome, @ ou telefone de ninguém.' },
        ]} />
        <GruposDoAprendizado grupos={grupos} erro={erro?.item ? { ...erro.item, texto: erro.texto } : null} travado={salvando}
          aoMudar={(g) => { setErro(null); setEditados(g); }} />
        <LinhaDeAcoes>
          <Botao rotulo="Refazer com outros posts" tipo="secundario" Icone={RefreshCw} desabilitado={salvando} aoTocar={() => irPara(true)} />
          {secao.texto && pago === null ? <Botao rotulo="Apagar" rotuloAcessivel="Apagar o que o Over aprendeu" tipo="perigo" Icone={Trash2} desabilitado={salvando} aoTocar={() => { setErro(null); setApagando(true); }} /> : null}
        </LinhaDeAcoes>
      </View>
    ) : (
      <View style={estilos.corpo}>
        {semCredito ? <Alerta tom="atencao" titulo="Faltam créditos" texto={`Esta leitura gasta pelo menos ${plural(inicial.dados!.minimo, 'crédito', 'créditos')} e a consultoria tem ${inteiroComMilhar(inicial.dados!.disponivel)}.`} />
          : cabem < LINHAS_DA_LEITURA ? (
            <Alerta tom="atencao" titulo={cabem ? `${cabem === 1 ? 'Cabe' : 'Cabem'} só ${plural(cabem, 'item', 'itens')}` : 'O Como eu trabalho está cheio'}
              texto={`A consultoria usa ${usoDosCombinados(m)}, e a leitura traz até ${LINHAS_DA_LEITURA} itens. ${cabem ? 'Tire alguns antes de gastar créditos, ou escolha depois quais guardar.' : 'Tire alguns antes de gastar créditos.'}`}>
              <LinhaDeAcoes><Botao rotulo="Abrir Como eu trabalho" tipo="secundario" aoTocar={() => { descartar(); router.push(COMO_EU_TRABALHO); }} /></LinhaDeAcoes>
            </Alerta>
          ) : null}
        <PassoDosPosts legendas={legendas} prints={prints} vagas={vagas} leImagem={inicial.dados!.leImagem} travado={lendo} preparando={preparando} erros={errosDosPrints}
          aoMudarLegenda={(i, t) => { setErro(null); setLegendas(comCampoLivre(legendas.map((l, j) => (j === i ? t : l)), prints.length)); }}
          aoTirarLegenda={(i) => setLegendas(comCampoLivre(legendas.filter((_, j) => j !== i), prints.length))}
          aoEscolher={() => void receber(() => escolherFotos('galeria', vagas, limites))}
          aoSoltar={(arquivos) => void receber(() => prepararArquivosDeFoto(arquivos.slice(0, vagas), limites), arquivos.length > vagas ? `Só ${vagas} entraram: o limite é ${MAXIMO_DE_POSTS} posts.` : undefined)}
          aoTirarPrint={(i) => {
            descartarPrints([prints[i]]);
            setPrints(prints.filter((_, j) => j !== i));
            setLegendas(comCampoLivre(legendas, prints.length - 1));
          }} />
      </View>
    );

  return (
    <Folha key={passo} visivel titulo="Ensinar com os seus posts" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={lendo || salvando ? () => undefined : fechar}
      statusDoRodape={erro && !erro.item ? <MensagemErro texto={erro.texto} erro={erro.causa} />
        : lendo ? <Texto variante="suave" aria-live="polite">{`O ${NOME_DO_AGENTE} está lendo os seus posts. Pode levar até dois minutos.`}</Texto> : undefined}
      rodape={!pronto ? undefined : noResultado ? (
        <Botao rotulo="Usar nos meus posts" carregando={salvando && !apagando} desabilitado={!temItem || !(alterado || pago !== null)}
          motivo={temItem ? 'Já está valendo assim.' : 'Escreva pelo menos um item.'} aoTocar={() => void usar()} />
      ) : <>
        {editados !== null || secao?.texto ? <Botao rotulo="Voltar" tipo="secundario" desabilitado={lendo} motivo={LENDO} aoTocar={() => irPara(false)} /> : null}
        <Botao rotulo="Ler os posts" Icone={Sparkles} carregando={lendo} desabilitado={!!motivoDeNaoLer && !lendo} motivo={motivoDeNaoLer ?? undefined} aoTocar={() => { setErro(null); setConfirmando(true); }} />
      </>}>
      {corpo}
      <PainelConfirmacao visivel={confirmando} titulo={`Ler ${plural(posts, 'post', 'posts')}?`} rotuloConfirmar="Ler e gastar créditos"
        desabilitado={!conta || conta.disponivel < conta.minimo} motivo={previsto.erro ? undefined : conta ? 'Faltam créditos.' : 'Calculando os créditos.'}
        aoConfirmar={() => void ler()} aoCancelar={() => setConfirmando(false)}>
        {previsto.erro ? <MensagemErro texto={textoDoErro(previsto.erro)} erro={previsto.erro} tentarDeNovo={previsto.recarregar} />
          : conta ? <Texto numerico aria-live="polite">{`${textoDoConsumo(conta)}. A consultoria tem ${inteiroComMilhar(conta.disponivel)}. Se falhar, nada é cobrado.`}</Texto> : null}
        {pago !== null ? <Texto variante="suave">A leitura anterior, que você ainda não usou, é trocada por esta.</Texto>
          : secao?.texto ? <Texto variante="suave">O que já vale continua valendo até você usar o novo.</Texto> : null}
      </PainelConfirmacao>
      <PainelConfirmacao visivel={apagando} titulo="Apagar o que o Over aprendeu?" perigo carregando={salvando} rotuloConfirmar="Apagar"
        mensagem={`O ${NOME_DO_AGENTE} deixa de usar os quatro grupos nos próximos posts. Os posts já escritos não mudam. Não dá para desfazer.`}
        aoConfirmar={() => void apagar()} aoCancelar={() => setApagando(false)} />
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(2) } });
