import { ChevronDown, ChevronUp, ChevronRight, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { adicionarAtualizacaoNaPasta, ocorrenciasDaPasta, opcoesDeQuestionario, removerAtualizacaoDaPasta, trocarQuestionarioDaAtualizacao } from '../api/rotas';
import type { ItemDeAtualizacao, OcorrenciaDaPasta, PastaResumo } from '../api/tipos';
import { dataDaAtualizacaoDaPasta, seloDaAtualizacaoDaPasta } from '../dominio/atualizacao';
import { hojeIso } from '../dominio/formatos';
import {
  comoAtualizacao, corpoDoItem, motivoParaNaoAdicionar, nomeDoItem, ocorrenciaEmFoco, ocorrenciasPorItem, textoDasDatas,
} from '../dominio/itensDeAtualizacao';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { ListaDeLinhas } from '../ui/LinhaDaLista';
import { MostrarMais, useMostrarMais } from '../ui/MostrarMais';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { FormItemDeAtualizacao, LinhaDoItemDeAtualizacao } from './atualizacoes/FormItemDeAtualizacao';
import { ICONE_DO_SELO } from './iconesDosSelos';

interface Props {
  pasta: PastaResumo;
  /** A atualização da pasta espera revisão e quem vê pode responder: o "Revisar atualização" é o primário da Folha. */
  destaque: boolean;
  /** Sobe quando outra parte da ficha mexeu nas pastas (período mudou): as datas buscam de novo. */
  geracao: number;
  /** Abre o detalhe da ocorrência pelo id (passa pela guarda de saída e fecha a Folha). */
  aoAbrir: (atualizacaoId: string) => void;
  /** Depois de adicionar, trocar ou remover: a lista de pastas e as atualizações da ficha buscam de novo. */
  aoMudar: () => void;
}

/**
 * Cartão "Atualizações" da Folha da pasta (passo 3 de `docs/planos/atualizacoes-recorrentes-11-12.md`), no lugar do
 * "Atualização do período": a lista de itens da pasta (frequência, questionário e o selo da próxima ou da atual) e, ao abrir
 * um item, as datas dele, cada uma levando ao detalhe pelo id. Os itens vêm no `PastaResumo` (sem dado sensível) e aparecem
 * para quem lê a pasta; as datas e os selos só com `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER` (a rota pede os dois). Adicionar,
 * trocar e remover pedem `PASTA_ALTERAR`; sem ela o cartão é só leitura. A resposta das escritas (o resumo da pasta) já
 * mostra a lista nova enquanto a ficha busca de novo, e as datas buscam de novo sem piscar.
 */
export function AtualizacoesDaPasta({ pasta, destaque, geracao, aoAbrir, aoMudar }: Props) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = pode('PASTA_ALTERAR');
  const verDatas = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  // A mesma regra do `SeletorDeQuestionario`: sem nenhuma destas nem se pergunta; 403 = sem nomes (o texto fica "—").
  const verOpcoes = pode('QUESTIONARIO_LER') || pode('ALUNO_ALTERAR') || podeAlterar;
  const opcoes = useCarregar(verOpcoes ? 'questionarios-opcoes' : null, () => opcoesDeQuestionario());
  const listaDeOpcoes = opcoes.dados ?? null;
  const [rodada, setRodada] = useState(0);
  const ocorrencias = useCarregar(verDatas ? `ocorrencias-da-pasta:${pasta.id}:${geracao}:${rodada}` : null, () => ocorrenciasDaPasta(pasta.id));
  // A resposta da escrita vale até a ficha trazer a pasta de novo (outro array em `pasta.atualizacoes`).
  const [daResposta, setDaResposta] = useState<{ de: ItemDeAtualizacao[] | undefined; itens: ItemDeAtualizacao[] } | null>(null);
  const itens = daResposta && daResposta.de === pasta.atualizacoes ? daResposta.itens : pasta.atualizacoes ?? [];
  const [adicionando, setAdicionando] = useState(false);
  const [remover, setRemover] = useState<ItemDeAtualizacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const motivo = motivoParaNaoAdicionar(itens);
  const { doItem, soltas } = ocorrenciasPorItem(ocorrencias.dados ?? [], itens);
  const semPeriodo = !pasta.inicio || !pasta.fim;
  // O primário da Folha (com `destaque`) é o "Revisar" do primeiro item com a enviada à espera; os outros ficam secundários.
  const focos = new Map(itens.map((i) => [i.id, ocorrenciaEmFoco(doItem(i.id))]));
  const primeiraEnviada = destaque ? itens.map((i) => focos.get(i.id)).find((o) => o?.fase === 'ENVIADA')?.id ?? null : null;

  const depoisDaEscrita = (resumo: PastaResumo) => {
    setDaResposta({ de: pasta.atualizacoes, itens: resumo.atualizacoes ?? [] });
    setRodada((n) => n + 1);
    aoMudar();
  };
  const falhou = (e: unknown) => {
    if (e instanceof ErroApi && e.codigo === 'QUESTIONARIO_INDISPONIVEL') opcoes.recarregar();
    // O item ou a pasta saiu em outra aba: a lista busca de novo para não oferecer o mesmo erro.
    if (e instanceof ErroApi && e.status === 404) aoMudar();
    avisar(textoDoErro(e), 'perigo');
  };
  const trocar = (item: ItemDeAtualizacao) => (questionarioId: string | null) =>
    trocarQuestionarioDaAtualizacao(pasta.id, item.id, questionarioId).then(
      (resumo) => { depoisDaEscrita(resumo); avisar('Questionário atualizado.', 'sucesso'); },
      falhou,
    );
  const confirmarRemocao = () => {
    if (!remover || ocupado) return;
    setOcupado(true);
    removerAtualizacaoDaPasta(pasta.id, remover.id).then(
      (resumo) => { setOcupado(false); setRemover(null); depoisDaEscrita(resumo); avisar('Atualização removida.', 'sucesso'); },
      (e: unknown) => { setOcupado(false); setRemover(null); falhou(e); },
    );
  };

  const adicionar = podeAlterar ? (
    <Botao rotulo="Adicionar atualização" tipo="acao" Icone={Plus} aoTocar={() => setAdicionando(true)} desabilitado={!!motivo} motivo={motivo ?? undefined} />
  ) : undefined;
  return (
    <Cartao titulo="Atualizações" descricao="O aluno responde cada uma na data dela." acoes={itens.length ? adicionar : undefined}>
      {itens.length === 0 ? (
        <Vazio titulo="Nenhuma atualização nesta pasta" texto="O aluno não tem questionário para responder neste período."
          acao={podeAlterar ? { rotulo: 'Adicionar atualização', aoTocar: () => setAdicionando(true) } : undefined} />
      ) : null}
      {ocorrencias.erro ? <MensagemErro texto={`Não foi possível carregar as datas. ${textoDoErro(ocorrencias.erro)}`} erro={ocorrencias.erro} tentarDeNovo={() => setRodada((n) => n + 1)} /> : null}
      {itens.length ? (
        <ListaDeLinhas>
          {itens.map((item) => {
            const datas = doItem(item.id);
            const foco = focos.get(item.id) ?? null;
            const selo = foco ? seloDaAtualizacaoDaPasta(foco) : null;
            const aberto = abertoId === item.id;
            const nome = nomeDoItem(item).toLowerCase();
            const metadados = !verDatas ? undefined
              : !ocorrencias.dados ? (ocorrencias.erro ? undefined : 'Carregando datas…')
                : foco ? `${dataDaAtualizacaoDaPasta(comoAtualizacao(foco))} · ${textoDasDatas(datas.length)}`
                  : semPeriodo ? 'Sem datas: a pasta ainda não tem período' : 'Sem datas neste período';
            return (
              <LinhaDoItemDeAtualizacao key={item.id} item={item} opcoes={listaDeOpcoes} metadados={metadados}
                selos={selo ? [{ texto: selo.texto, tipo: selo.tipo, Icone: ICONE_DO_SELO[selo.tipo], pilula: true }] : undefined}
                alterar={podeAlterar ? { aoTrocarQuestionario: trocar(item), aoRemover: () => setRemover(item), ocupado } : undefined}
                acoes={<>
                  {foco?.fase === 'ENVIADA' && pode('ATUALIZACAO_LER') ? (
                    <Botao rotulo="Revisar atualização" rotuloAcessivel={`Revisar ${nome}`} tipo={foco.id === primeiraEnviada ? 'primario' : 'secundario'} aoTocar={() => aoAbrir(foco.id)} />
                  ) : null}
                  {datas.length ? (
                    <Botao rotulo={aberto ? 'Ocultar datas' : 'Ver datas'} rotuloAcessivel={`${aberto ? 'Ocultar' : 'Ver'} as datas da ${nome}`} tipo="fantasma"
                      Icone={aberto ? ChevronUp : ChevronDown} aoTocar={() => setAbertoId(aberto ? null : item.id)} />
                  ) : null}
                </>}>
                {aberto && datas.length ? <DatasDoItem nome={nomeDoItem(item)} datas={datas} aoAbrir={aoAbrir} /> : null}
              </LinhaDoItemDeAtualizacao>
            );
          })}
        </ListaDeLinhas>
      ) : null}
      {soltas.length ? (
        <View style={estilos.soltas}>
          <Texto variante="pequeno">De atualizações removidas</Texto>
          <DatasDoItem nome="Atualização removida" datas={soltas} aoAbrir={aoAbrir} />
        </View>
      ) : null}
      {itens.length && semPeriodo ? <Texto variante="suave">As datas aparecem quando a pasta tiver início e fim.</Texto> : null}
      {adicionando ? (
        <FormItemDeAtualizacao contexto={{ tipo: 'pasta', inicio: pasta.inicio, fim: pasta.fim }} itens={itens} opcoes={listaDeOpcoes}
          aoFechar={() => setAdicionando(false)} aoQuestionarioIndisponivel={opcoes.recarregar}
          aoAdicionar={(r) => adicionarAtualizacaoNaPasta(pasta.id, corpoDoItem(r, hojeIso())).then((resumo) => {
            setAdicionando(false);
            depoisDaEscrita(resumo);
            avisar('Atualização adicionada.', 'sucesso');
          })} />
      ) : null}
      <PainelConfirmacao visivel={!!remover} titulo={remover ? `Remover a ${nomeDoItem(remover).toLowerCase()}?` : ''}
        mensagem="As datas que o aluno ainda não respondeu saem da pasta. As já enviadas continuam no histórico, e a com aviso de atraso continua respondível."
        rotuloConfirmar="Remover atualização" perigo carregando={ocupado} aoCancelar={() => setRemover(null)} aoConfirmar={confirmarRemocao} />
    </Cartao>
  );
}

/**
 * As datas de um item, abertas embaixo da linha: a data com quanto falta e o selo da fase de cada uma (a não enviada com o
 * prazo passado fica "Atrasada"). Cada uma abre o detalhe pelo id. Uma semanal de um ano tem ~52: 80 de cada vez.
 */
function DatasDoItem({ nome, datas, aoAbrir }: { nome: string; datas: readonly OcorrenciaDaPasta[]; aoAbrir: (id: string) => void }) {
  const { cores } = useTema();
  const [hoje] = useState(hojeIso);
  const { limite, mostrarMais } = useMostrarMais(`${nome}:${datas.length}`);
  return (
    <View style={[estilos.datas, { borderTopColor: cores.divisor }]}>
      {datas.slice(0, limite).map((o) => {
        const selo = seloDaAtualizacaoDaPasta(o);
        const quando = dataDaAtualizacaoDaPasta(comoAtualizacao(o), hoje);
        return (
          <Pressable key={o.id} accessibilityRole="link" accessibilityLabel={`${nome}, ${quando}, ${selo.texto}. Abrir.`} onPress={() => aoAbrir(o.id)}
            style={(estado) => [estilos.data, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
            <Texto numerico style={estilos.quando}>{quando}</Texto>
            {/* O Selo fixa alignSelf: flex-start; a caixa em volta é quem centraliza na linha da data. */}
            <View><Selo texto={selo.texto} tipo={selo.tipo} Icone={ICONE_DO_SELO[selo.tipo]} pilula /></View>
            <ChevronRight size={18} color={cores.textoSuave} />
          </Pressable>
        );
      })}
      <MostrarMais limite={limite} total={datas.length} aoMostrarMais={mostrarMais} />
    </View>
  );
}

const estilos = StyleSheet.create({
  datas: { borderTopWidth: 1, paddingHorizontal: espaco(1), paddingVertical: espaco(0.5) },
  data: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.5), borderRadius: RAIO_CONTROLE },
  quando: { flex: 1, minWidth: 0 },
  soltas: { gap: espaco(0.5) },
});
