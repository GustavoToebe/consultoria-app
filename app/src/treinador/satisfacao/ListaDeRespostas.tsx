import { AlertTriangle, MessageSquareOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { LayoutDeEnvio } from '../../api/layouts';
import { respostasDaSatisfacao, type FiltroDasRespostas, type PeriodoDaSatisfacao, type RespostaDaLista } from '../../api/satisfacao';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataParaTela, plural } from '../../dominio/formatos';
import { primeiroNome } from '../../dominio/inscricoes';
import { paginar, TAMANHO_DA_PAGINA, textoDaPagina } from '../../dominio/paginacao';
import { FILTROS_DA_LISTA, linkDoWhatsAppDaResposta, rotuloDaFaixaDoNps, SELO_SEM_CONTATO } from '../../dominio/satisfacao';
import { montarLinkWaMe, renderizarTags } from '../../dominio/tagsDeLayout';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinkTexto } from '../../ui/LinkTexto';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ICONE_DO_SELO } from '../iconesDosSelos';
import { useLayoutsAtivos } from '../layouts/useLayoutsAtivos';

const ALVO = 'inicio-das-respostas';

/**
 * As respostas do período (`GET /satisfacao/respostas`, paginada no servidor: a página da tela começa em 1, a da API em 0).
 * Filtros em chips de uma escolha ("Todas" à vista, como os atalhos da Auditoria). Trocar o filtro ou a página mantém a
 * lista anterior esmaecida até a nova chegar (`useCarregar` descarta a resposta de uma chave que já saiu).
 */
export function ListaDeRespostas({ periodo, filtro, pagina, aoMudarFiltro, aoMudarPagina }: {
  periodo: PeriodoDaSatisfacao;
  filtro: FiltroDasRespostas;
  pagina: number;
  aoMudarFiltro: (f: FiltroDasRespostas) => void;
  aoMudarPagina: (p: number) => void;
}) {
  const chave = JSON.stringify({ ...periodo, filtro, pagina });
  const carga = useCarregar(chave, () => respostasDaSatisfacao(periodo, filtro, pagina - 1, TAMANHO_DA_PAGINA));
  const { padrao: layoutSatisfacao, carregando: carregandoLayout = false } = useLayoutsAtivos('SATISFACAO', 'WHATSAPP');
  const dados = carga.dados;
  const velha = carga.dadosDeOutraChave;
  const p = paginar(dados?.total ?? 0, pagina);
  const rotuloDoFiltro = FILTROS_DA_LISTA.find((f) => f.valor === filtro)?.rotulo ?? 'Todas';

  const corpo = () => {
    if (carga.erro) return <MensagemErro texto={`Não foi possível carregar as respostas. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    if (!dados) return <Esqueleto texto="Carregando as respostas" cartoes={2} />;
    if (dados.itens.length === 0 && !velha) {
      if (pagina > 1 && dados.total > 0) return <Vazio titulo="Esta página ficou vazia" texto="As respostas mudaram desde que você abriu a lista." acao={{ rotulo: 'Ir para a primeira página', aoTocar: () => aoMudarPagina(1) }} nivel={3} />;
      return filtro === 'TODAS'
        ? <Vazio titulo="Nenhuma resposta no período" texto="Escolha um período maior ou peça uma avaliação aos alunos." nivel={3} />
        : <Vazio titulo={`Nenhuma resposta em “${rotuloDoFiltro}”`} texto="Neste período ninguém se encaixa neste filtro." acao={{ rotulo: 'Ver todas', aoTocar: () => aoMudarFiltro('TODAS') }} nivel={3} />;
    }
    return (
      <View style={velha ? estilos.esmaecido : null} pointerEvents={velha ? 'none' : 'auto'}>
        <InicioDaPaginacao chave={ALVO} texto={p.totalDePaginas > 1 ? `Respostas, ${textoDaPagina(p).toLowerCase()}` : null}>
          <View role="list" style={estilos.lista}>
            {dados.itens.map((r, i) => <LinhaDaResposta key={r.id} resposta={r} ultima={i === dados.itens.length - 1} layoutPadrao={layoutSatisfacao} carregandoLayout={carregandoLayout} />)}
          </View>
        </InicioDaPaginacao>
      </View>
    );
  };

  return (
    <Cartao titulo="Respostas" descricao={dados && !velha && dados.total > 0 ? `${plural(dados.total, 'resposta', 'respostas')} neste filtro` : undefined}>
      <ChipsDeUmaOpcao<FiltroDasRespostas> rotulo="Mostrar" rotuloVisivel={false} opcoes={FILTROS_DA_LISTA} valor={filtro} aoMudar={aoMudarFiltro} />
      {corpo()}
      {dados && !velha ? <Paginacao total={dados.total} pagina={pagina} aoMudar={aoMudarPagina} rotulo="Paginação das respostas" alvo={ALVO} /> : null}
    </Cartao>
  );
}

/**
 * Uma resposta: a nota numa caixa neutra com a faixa em texto, o nome (link para a ficha; anonimizado sem link), a data, os
 * selos, o motivo e o relato (texto do aluno, como texto simples, quebrando linha) e as notas por área. O WhatsApp só existe
 * com a autorização e o telefone (a API só manda o telefone nesse caso); o número nunca aparece na tela.
 */
export function LinhaDaResposta({ resposta: r, ultima, layoutPadrao, carregandoLayout }: {
  resposta: RespostaDaLista;
  ultima: boolean;
  layoutPadrao: LayoutDeEnvio | null;
  /** O layout ainda não chegou: o botão espera (a mensagem fixa só vale quando a consultoria não tem layout). */
  carregandoLayout: boolean;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const faixa = rotuloDaFaixaDoNps(r.notaGeral);
  const nome = r.alunoAnonimizado || !r.alunoNome ? null : r.alunoNome;
  const consultoria = useSessao().marca?.nome;
  const whatsappPadrao = linkDoWhatsAppDaResposta(r);
  const whatsapp = carregandoLayout ? null : layoutPadrao && whatsappPadrao
    ? (montarLinkWaMe(r.telefoneContato, mensagemDaResposta(layoutPadrao, nome, consultoria)) ?? whatsappPadrao)
    : whatsappPadrao;
  const areas = r.areas.map((a) => `${a.nome} ${a.naoSeAplica || a.nota === null ? 'N/A' : a.nota}`).join(' · ');
  return (
    <View role="listitem" style={[estilos.item, ultima ? null : { borderBottomWidth: 1, borderBottomColor: cores.divisor }]}>
      <View accessibilityLabel={`Nota ${r.notaGeral} de 10, ${faixa.toLowerCase()}`}
        style={[estilos.nota, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto variante="numero" numerico aria-hidden>{r.notaGeral}</Texto>
      </View>
      <View style={estilos.conteudo}>
        <View style={estilos.topo}>
          <View style={estilos.nome}>
            {nome ? <LinkTexto href={`/treinador/alunos/${r.alunoId}`} texto={nome} /> : <Texto style={estilos.semLink}>Aluno anonimizado</Texto>}
          </View>
          <Texto variante="pequeno" numerico>{dataParaTela(hojeEmBrasilia(new Date(r.criadoEm)))}</Texto>
        </View>
        <View style={estilos.selos}>
          <Texto variante="pequeno" cor={cores.texto}>{faixa}</Texto>
          {r.atencao ? <Selo texto="Precisa de atenção" tipo="atencao" Icone={ICONE_DO_SELO.atencao} /> : null}
          {r.teveProblema ? <Selo texto="Teve problema" tipo="neutro" Icone={AlertTriangle} /> : null}
          {!r.autorizaContato ? <Selo texto={SELO_SEM_CONTATO} tipo="neutro" Icone={MessageSquareOff} /> : null}
        </View>
        {r.motivo ? <TextoDoAluno rotulo="Motivo" texto={r.motivo} /> : null}
        {r.relatoProblema ? <TextoDoAluno rotulo="Problema relatado" texto={r.relatoProblema} /> : null}
        {areas ? <Texto variante="pequeno">{areas}</Texto> : null}
        {whatsappPadrao ? (
          <View style={estilos.acao}>
            <Botao rotulo="Conversar no WhatsApp" rotuloAcessivel={`Conversar no WhatsApp com ${nome ?? 'o aluno'}`} tipo="secundario" tamanho="pequeno"
              Icone={IconeWhatsApp} desabilitado={!whatsapp} motivo="Carregando a mensagem…"
              aoTocar={() => { if (whatsapp) void abrirLinkExterno(whatsapp).then((ok) => { if (!ok) avisar('Não foi possível abrir o WhatsApp.', 'perigo'); }); }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** O layout `SATISFACAO` com as tags do catálogo da API (a nota não tem tag: a mensagem não leva nada da resposta). */
export const mensagemDaResposta = (layout: LayoutDeEnvio, nome: string | null, consultoria: string | null | undefined): string =>
  renderizarTags(layout.conteudo, {
    '#PESSOA.PRIMEIRO_NOME#': primeiroNome(nome),
    '#PESSOA.NOME#': nome ?? '',
    '#CONSULTORIA.NOME#': consultoria ?? '',
  });

/** Texto livre do aluno: só texto, quebrando linha, com o rótulo acima (nunca vai a log nem a aviso). */
function TextoDoAluno({ rotulo, texto }: { rotulo: string; texto: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.textoDoAluno}>
      <Texto variante="pequeno">{rotulo}</Texto>
      <Texto cor={cores.texto} style={estilos.quebra}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { marginVertical: -espaco(1) },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2), paddingVertical: espaco(2) },
  nota: { width: 44, height: 44, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  conteudo: { flex: 1, minWidth: 0, gap: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2), marginTop: -espaco(1) },
  nome: { flexShrink: 1, minWidth: 0 },
  semLink: { paddingVertical: 11 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  textoDoAluno: { gap: 2 },
  quebra: { flexShrink: 1 },
  acao: { alignItems: 'flex-start' },
  esmaecido: { opacity: 0.6 },
});
