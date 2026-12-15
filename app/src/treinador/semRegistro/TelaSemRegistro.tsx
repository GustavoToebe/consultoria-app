import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ChevronRight, Download, Info, X } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { telaSemRegistro, type AlunoSemRegistroCompleto } from '../../api/semRegistro';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import { dataCurta } from '../../dominio/formatos';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { OPCOES_DIAS_SEM_REGISTRO } from '../../dominio/preferencias';
import { fraseDoAvisoEnviado } from '../../dominio/reengajamento';
import {
  AJUDA_DO_SEM_REGISTRO, csvDoSemRegistro, faixaDosDias, faixasDoSemRegistro, FILTROS_VAZIOS, filtrando, itensDaTela, linkDoLembrete,
  linhasDoSemRegistro, MOTIVO_SEM_TELEFONE, rotuloDoLembrete, NENHUM_RESPONSAVEL, ORDENS_DO_SEM_REGISTRO, regraDoSemRegistro, textoDoUltimo, TITULO_DO_SEM_REGISTRO,
  vazioDoSemRegistro, type AvisoDoFiltro, type FiltrosDoSemRegistro, type OrdemDoSemRegistro,
} from '../../dominio/semRegistro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { BORDA_DA_LINHA, ESPACO_ENTRE_COLUNAS, estiloDaColuna, LARGURA_DA_SETA, RECUO_DA_LINHA, type ColunaDaLista } from '../../ui/colunasDaLista';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { IconeBotao } from '../../ui/IconeBotao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { CaixaDaLinha, LARGURA_DAS_COLUNAS } from '../../ui/LinhaDaLista';
import { LinkTexto } from '../../ui/LinkTexto';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { baixarCsv } from '../financeiro/baixarCsv';
import { ICONES_DA_AJUDA } from '../painel/CartaoSemRegistro';
import { useCoresDasFaixas } from './coresDasFaixas';

type Aba = 'parados' | 'voltaram';
const TODOS = '';
/** As colunas de dentro do link da linha; a caixa (à esquerda) e o WhatsApp (à direita) ficam fora dele. */
const COLUNAS: readonly ColunaDaLista[] = [
  { chave: 'aluno', rotulo: 'Aluno', peso: 2, minima: 200 },
  { chave: 'dias', rotulo: 'Sem registro', peso: 0.9, minima: 120 },
  { chave: 'ultimo', rotulo: 'Último treino', peso: 1.6 },
  { chave: 'pasta', rotulo: 'Pasta', peso: 1.2 },
  { chave: 'aviso', rotulo: 'Aviso automático', peso: 1.1 },
  { chave: 'responsavel', rotulo: 'Responsável', peso: 1 },
];
const LADO = 44;

/** O cabeçalho da tabela com a mesma geometria da linha (caixa, colunas do link com a seta, WhatsApp). */
function CabecalhoDaTabela() {
  const { cores } = useTema();
  return (
    <View aria-hidden style={[estilos.item, estilos.colunas, { borderBottomColor: cores.divisor }]}>
      <View style={{ width: LADO }} />
      <View style={[estilos.flex, estilos.colunas, { paddingHorizontal: RECUO_DA_LINHA }]}>
        {COLUNAS.map((c) => <View key={c.chave} style={estiloDaColuna(c)}><Texto variante="rotulo" numberOfLines={1}>{c.rotulo}</Texto></View>)}
        <View style={{ width: LARGURA_DA_SETA }} />
      </View>
      <View style={{ width: LADO }}><Texto variante="rotulo" numberOfLines={1}>Ações</Texto></View>
    </View>
  );
}

/**
 * Tela "Sem registro" (pedido B do Gustavo, 14/12): a lista inteira de `GET /painel/sem-registro`, a mesma regra do cartão do
 * Início, do quadro do Treinos e do selo do menu. No topo, os números (total, um por faixa, "Voltaram a registrar" e "Aviso
 * automático enviado" nos 7 dias), que filtram a lista; filtros por faixa, tag, responsável e aviso; ordem por dias, nome ou
 * último treino; seleção com "Lembrar no WhatsApp" (um por vez, na ordem da lista) e "Exportar". No PC, tabela; no celular,
 * cartões. A aba "Voltaram a registrar" mostra quem voltou e quando. Guarda e API: `PAINEL_VER` + `REGISTRO_LER` + `ALUNO_LER`.
 */
export function TelaSemRegistro() {
  const parametros = useLocalSearchParams<{ meus?: string }>();
  const { perfilEquipe } = useSessao();
  const { preferencias, escolherPreferencia } = useTema();
  const { avisar } = useAviso();
  const corDa = useCoresDasFaixas();
  const meus = parametros.meus ? parametros.meus === 'true' : !perfilEquipe?.acessoTotal;
  const dias = preferencias.diasSemRegistro;
  const hoje = hojeEmBrasilia();
  const carga = useCarregar(`sem-registro:${meus}:${dias}`, () => telaSemRegistro(meus, dias));
  const tags = useCarregar('tags-de-alunos', () => listarTagsDeAlunos());
  const largo = useWindowDimensions().width >= LARGURA_DAS_COLUNAS;
  const [aba, setAba] = useState<Aba>('parados');
  const [f, setF] = useState<FiltrosDoSemRegistro>(FILTROS_VAZIOS);
  const [ajuda, setAjuda] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [fila, setFila] = useState<AlunoSemRegistroCompleto[] | null>(null);
  const faixas = faixasDoSemRegistro(dias);
  const t = carga.dados && !carga.dadosDeOutraChave ? carga.dados : null;
  const mudar = (novo: Partial<FiltrosDoSemRegistro>) => { setF((x) => ({ ...x, ...novo })); setMarcados(new Set()); };
  const lista = t ? itensDaTela(t.itens, f, faixas) : [];
  const escolhidos = lista.filter((a) => marcados.has(a.id));
  const alternar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const exportar = async (itens: readonly AlunoSemRegistroCompleto[]) => {
    try { await baixarCsv(`sem-registro-${hoje}.csv`, csvDoSemRegistro(itens)); } catch (e) { avisar(textoDoErro(e), 'perigo'); }
  };

  const responsaveis = new Map<string, string>();
  t?.itens.forEach((a) => { if (a.responsavel) responsaveis.set(a.responsavel.id, a.responsavel.nome); });
  const opcoesDeResponsavel = [{ valor: TODOS, rotulo: 'Todos' }, ...[...responsaveis].map(([valor, rotulo]) => ({ valor, rotulo })),
    { valor: NENHUM_RESPONSAVEL, rotulo: 'Sem responsável' }];
  const opcoesDeTag = [{ valor: TODOS, rotulo: 'Todas as tags' }, ...(tags.dados ?? []).map((x) => ({ valor: x.id, rotulo: x.nome }))];

  const numeros = t ? (
    <GradeDeIndicadores minimo={180}>
      {/* O total tira os filtros dos números (faixa e aviso): volta à lista inteira. */}
      <Indicador rotulo="Sem registro" valor={t.total} ativo={aba === 'parados' && !f.faixa && !f.aviso} tom="atencao"
        aoTocar={() => { setAba('parados'); mudar({ faixa: null, aviso: null }); }} />
      {faixas.map((fx) => (
        <Indicador key={fx.id} rotulo={fx.rotulo} valor={t.itens.filter((a) => faixaDosDias(a.dias, faixas)?.id === fx.id).length}
          corDeCategoria={corDa(fx.tom).cor} ativo={aba === 'parados' && f.faixa === fx.id}
          aoTocar={() => { setAba('parados'); mudar({ faixa: fx.id }); }} />
      ))}
      <Indicador rotulo="Voltaram a registrar (7 dias)" valor={t.voltaram.length} tom="sucesso" ativo={aba === 'voltaram'} aoTocar={() => setAba('voltaram')} />
      <Indicador rotulo="Aviso automático enviado (7 dias)" valor={t.avisosEnviados7Dias} ativo={aba === 'parados' && f.aviso === 'enviado'}
        aoTocar={() => { setAba('parados'); mudar({ aviso: f.aviso === 'enviado' ? null : 'enviado' }); }} />
    </GradeDeIndicadores>
  ) : null;

  const filtros = (
    <View style={estilos.filtros}>
      <ChipsDeUmaOpcao rotulo="Faixa" valor={f.faixa ?? TODOS} aoMudar={(v) => mudar({ faixa: v || null })}
        opcoes={[{ valor: TODOS, rotulo: 'Todas' }, ...faixas.map((fx) => ({ valor: fx.id, rotulo: fx.rotulo, cor: corDa(fx.tom).cor }))]} />
      <View style={estilos.escolhas}>
        <EscolhaSuspensa rotulo="Tag do aluno" valor={f.tag ?? TODOS} opcoes={opcoesDeTag} rotuloDaBusca="Buscar tag" textoVazio="Nenhuma tag encontrada."
          aoMudar={(v) => mudar({ tag: v || null })} style={estilos.escolha} />
        <EscolhaSuspensa rotulo="Responsável" valor={f.responsavel ?? TODOS} opcoes={opcoesDeResponsavel} semBusca
          aoMudar={(v) => mudar({ responsavel: v || null })} style={estilos.escolha} />
        <EscolhaSuspensa rotulo="Aviso automático" valor={f.aviso ?? TODOS} semBusca
          opcoes={[{ valor: TODOS, rotulo: 'Todos' }, { valor: 'enviado', rotulo: 'Já enviado' }, { valor: 'nao', rotulo: 'Não enviado' }]}
          aoMudar={(v) => mudar({ aviso: (v || null) as AvisoDoFiltro | null })} style={estilos.escolha} />
        <EscolhaSuspensa rotulo="Dias sem registro" valor={dias} semBusca opcoes={OPCOES_DIAS_SEM_REGISTRO.map((n) => ({ valor: n, rotulo: `Mais de ${n} dias` }))}
          aoMudar={(n) => { mudar({ faixa: null }); escolherPreferencia({ diasSemRegistro: n }); }} style={estilos.escolha} />
        <EscolhaSuspensa rotulo="Ordenar por" valor={f.ordem} semBusca opcoes={ORDENS_DO_SEM_REGISTRO}
          aoMudar={(v) => mudar({ ordem: v as OrdemDoSemRegistro })} style={estilos.escolha} />
      </View>
    </View>
  );

  const corpoDosParados = () => {
    if (!t) return null;
    if (t.total === 0) return <Vazio texto={vazioDoSemRegistro(dias)} nivel={3} />;
    if (lista.length === 0) return <Vazio texto="Nenhum aluno com esses filtros." acao={{ rotulo: 'Limpar filtros', aoTocar: () => mudar({ ...FILTROS_VAZIOS, ordem: f.ordem }) }} nivel={3} />;
    const linhas = linhasDoSemRegistro(lista, { hoje, faixas });
    return (
      <>
        {largo ? <CabecalhoDaTabela /> : null}
        <View role="list" aria-label="Alunos sem registro">
          {lista.map((a, i) => (
            <LinhaDaTela key={a.id} aluno={a} linha={linhas[i]} largo={largo} marcado={marcados.has(a.id)} aoMarcar={() => alternar(a.id)}
              link={linkDoLembrete(a, t.mensagem)} hoje={hoje} />
          ))}
        </View>
      </>
    );
  };

  const corpo = () => {
    if (carga.erro) return <MensagemErro texto={`Não foi possível carregar a lista. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    if (!t) return <Esqueleto texto="Carregando os alunos sem registro" cartoes={2} />;
    return (
      <Abas<Aba> ativa={aba} aoMudar={setAba} ativacao="manual"
        abas={[{ valor: 'parados', rotulo: 'Sem registro', contagem: t.total }, { valor: 'voltaram', rotulo: 'Voltaram a registrar', contagem: t.voltaram.length }]}>
        {aba === 'parados' ? (
          <View style={estilos.coluna}>
            {filtros}
            {lista.length > 0 ? (
              <View style={estilos.lote}>
                <CaixaDaLinha rotulo={escolhidos.length === lista.length ? 'Desmarcar todos' : 'Marcar todos da lista'} marcado={escolhidos.length === lista.length && lista.length > 0}
                  aoMudar={() => setMarcados(escolhidos.length === lista.length ? new Set() : new Set(lista.map((a) => a.id)))} />
                <Texto variante="suave" numerico style={estilos.flex}>
                  {escolhidos.length ? `${escolhidos.length} de ${lista.length} selecionados` : `${lista.length} ${lista.length === 1 ? 'aluno' : 'alunos'}${filtrando(f) ? ' com os filtros' : ''}`}
                </Texto>
                {escolhidos.length ? (
                  <>
                    <Botao rotulo="Lembrar no WhatsApp" tipo="acao" Icone={iconeWhatsApp(true)} aoTocar={() => setFila(escolhidos)} />
                    <Botao rotulo="Exportar" tipo="secundario" Icone={Download} aoTocar={() => void exportar(escolhidos)} />
                    <IconeBotao Icone={X} rotulo="Limpar seleção" aoTocar={() => setMarcados(new Set())} />
                  </>
                ) : null}
              </View>
            ) : null}
            {corpoDosParados()}
          </View>
        ) : (
          <Voltaram itens={t.voltaram} />
        )}
      </Abas>
    );
  };

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo={TITULO_DO_SEM_REGISTRO} voltar="/treinador" trilha={[{ rotulo: 'Início', href: '/treinador' }, { rotulo: TITULO_DO_SEM_REGISTRO }]}
        subtitulo={regraDoSemRegistro(dias)} />
      <Cartao>
        <View style={estilos.topo}>
          <Texto variante="suave" style={estilos.flex}>{meus ? 'Só os meus alunos' : 'Todos os alunos'}</Texto>
          <IconeBotao Icone={Info} rotulo={ajuda ? 'Fechar: como funciona o Sem registro' : 'Como funciona o Sem registro'} aoTocar={() => setAjuda((a) => !a)} />
        </View>
        {ajuda ? (
          <View style={estilos.coluna}>
            <ListaComIcones itens={comIcones(AJUDA_DO_SEM_REGISTRO, ICONES_DA_AJUDA)} />
            <LinkTexto href={'/treinador/configuracoes/reengajamento' as Href} texto="Abrir o Aviso para quem sumiu" />
          </View>
        ) : null}
        {numeros}
      </Cartao>
      <Cartao>{corpo()}</Cartao>
      {fila ? <FilaDoLembrete alunos={fila} mensagem={t?.mensagem ?? ''} aoFechar={() => setFila(null)} /> : null}
    </Tela>
  );
}

function Indicador({ rotulo, valor, ativo, aoTocar, tom, corDeCategoria }: {
  rotulo: string; valor: number; ativo: boolean; aoTocar: () => void; tom?: 'atencao' | 'sucesso'; corDeCategoria?: string;
}) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: ativo }} accessibilityLabel={`${rotulo}: ${valor}. Filtrar a lista`} onPress={aoTocar}
      style={[estilos.indicador, { borderColor: ativo ? cores.texto : 'transparent' }]}>
      <CartaoDeIndicador rotulo={rotulo} valor={String(valor)} tom={valor > 0 ? tom ?? 'neutro' : 'neutro'} corDeCategoria={valor > 0 ? corDeCategoria : null} />
    </Pressable>
  );
}

function LinhaDaTela({ aluno: a, linha, largo, marcado, aoMarcar, link, hoje }: {
  aluno: AlunoSemRegistroCompleto; linha: ReturnType<typeof linhasDoSemRegistro>[number]; largo: boolean; marcado: boolean; aoMarcar: () => void;
  link: string | null; hoje: string;
}) {
  const { cores } = useTema();
  const corDa = useCoresDasFaixas();
  const { avisar } = useAviso();
  const href = linha.href as Href;
  const cor = linha.faixa ? corDa(linha.faixa.tom) : null;
  const dias = cor ? <Selo texto={linha.diasTexto} categoria={cor} forte /> : <Texto numerico>{linha.diasTexto}</Texto>;
  const aviso = fraseDoAvisoEnviado(a.avisoEnviadoEm, hoje);
  const seloDoAviso = aviso ? <Selo texto={aviso.replace('Aviso enviado em', 'Enviado')} pilula /> : <Texto variante="suave">Não enviado</Texto>;
  const caixa = <CaixaDaLinha rotulo={`Selecionar ${a.nome}`} marcado={marcado} aoMudar={aoMarcar} />;
  const whatsapp = (
    <IconeBotao Icone={iconeWhatsApp(!!link)} rotulo={rotuloDoLembrete(a.nome, !!link)} desabilitado={!link} motivo={MOTIVO_SEM_TELEFONE}
      aoTocar={() => { if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); }} />
  );
  const nome = (
    <View style={estilos.aluno}>
      <IniciaisDePerfil nome={a.nome} tamanho={36} />
      <Texto variante="bloco" numberOfLines={2} style={estilos.flex}>{a.nome}</Texto>
    </View>
  );
  const abrir = (filho: React.ReactNode) => (
    <Pressable accessibilityRole="link" accessibilityLabel={linha.falado} {...propsDeLink(href, () => router.push(href))}
      style={(e) => [estilos.alvo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>{filho}</Pressable>
  );
  if (largo) {
    return (
      <View role="listitem" style={[estilos.item, estilos.colunas, { borderBottomColor: cores.divisor }]}>
        <View style={[estilos.celula, { width: LADO }]}>{caixa}</View>
        <View style={[estilos.flex, estilos.celulaLink]}>
          {abrir(
            <View style={estilos.colunas}>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[0])]}>{nome}</View>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[1])]}>{dias}</View>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[2])]}><Texto numerico numberOfLines={2}>{textoDoUltimo(a).replace('Último treino: ', '')}</Texto></View>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[3])]}><Texto numberOfLines={2}>{a.pasta?.titulo ?? '—'}</Texto></View>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[4])]}>{seloDoAviso}</View>
              <View style={[estilos.celula, estiloDaColuna(COLUNAS[5])]}><Texto numberOfLines={1}>{a.responsavel?.nome ?? '—'}</Texto></View>
              <ChevronRight size={LARGURA_DA_SETA} color={cores.textoSuave} aria-hidden />
            </View>,
          )}
        </View>
        <View style={[estilos.celula, { width: LADO }]}>{whatsapp}</View>
      </View>
    );
  }
  return (
    <View role="listitem" style={[estilos.item, { borderBottomColor: cores.divisor }]}>
      <View style={estilos.cartao}>
        {caixa}
        <View style={estilos.flex}>
          {abrir(
            <View style={estilos.empilhado}>
              <View style={estilos.topo}>{nome}{dias}</View>
              <Texto variante="suave" numerico>{textoDoUltimo(a)}</Texto>
              {a.pasta ? <Texto variante="pequeno">{`Pasta: ${a.pasta.titulo}`}</Texto> : null}
              {a.responsavel ? <Texto variante="pequeno">{`Responsável: ${a.responsavel.nome}`}</Texto> : null}
              {aviso ? <Selo texto={aviso} pilula /> : null}
            </View>,
          )}
        </View>
        {whatsapp}
      </View>
    </View>
  );
}

function Voltaram({ itens }: { itens: readonly { id: string; nome: string; voltouEm: string; diasParado: number }[] }) {
  const { cores } = useTema();
  if (itens.length === 0) return <Vazio texto="Ninguém voltou a registrar nos últimos 7 dias." nivel={3} />;
  return (
    <View role="list" aria-label="Voltaram a registrar">
      {itens.map((v) => {
        const href = `/treinador/alunos/${v.id}` as Href;
        const texto = `Voltou em ${dataCurta(v.voltouEm)} · depois de ${v.diasParado} dias sem registro`;
        return (
          <View key={v.id} role="listitem" style={[estilos.item, { borderBottomColor: cores.divisor }]}>
            <Pressable accessibilityRole="link" accessibilityLabel={`${v.nome}. ${texto}. Abrir a ficha`} {...propsDeLink(href, () => router.push(href))}
              style={(e) => [estilos.alvo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <View style={estilos.colunas}>
                <View style={[estilos.aluno, estilos.flex]}>
                  <IniciaisDePerfil nome={v.nome} tamanho={36} />
                  <View style={estilos.flex}>
                    <Texto variante="bloco" numberOfLines={1}>{v.nome}</Texto>
                    <Texto variante="suave" numerico>{texto}</Texto>
                  </View>
                </View>
                <Selo texto="Voltou" tipo="sucesso" />
                <ChevronRight size={LARGURA_DA_SETA} color={cores.textoSuave} aria-hidden />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/**
 * "Lembrar no WhatsApp" em lote: um WhatsApp por vez, na ordem da lista, com o texto do "Aviso para quem sumiu" (editável lá).
 * Quem não tem telefone é pulado com o motivo. Nada fica registrado como enviado (quem envia é o treinador).
 */
function FilaDoLembrete({ alunos, mensagem, aoFechar }: { alunos: readonly AlunoSemRegistroCompleto[]; mensagem: string; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const passos = alunos.map((a) => ({ aluno: a, link: linkDoLembrete(a, mensagem) }));
  const [feitos, setFeitos] = useState<ReadonlySet<string>>(new Set());
  const proximo = passos.find((p) => p.link && !feitos.has(p.aluno.id));
  const comTelefone = passos.filter((p) => p.link).length;
  const abrir = () => {
    if (!proximo?.link) return;
    Linking.openURL(proximo.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
    setFeitos((s) => new Set(s).add(proximo.aluno.id));
  };
  const rodape = proximo
    ? <Botao rotulo={`Abrir WhatsApp de ${proximo.aluno.nome}`} Icone={iconeWhatsApp(true)} aoTocar={abrir} />
    : <Botao rotulo="Fechar" aoTocar={aoFechar} />;
  return (
    <Folha visivel titulo="Lembrar no WhatsApp" aoFechar={aoFechar} rodape={rodape}>
      <View style={estilos.coluna}>
        <Texto aria-live="polite" variante="rotulo">{`Abertos: ${feitos.size} de ${comTelefone}${comTelefone < passos.length ? ` · Sem telefone: ${passos.length - comTelefone}` : ''}`}</Texto>
        <Texto variante="suave">O WhatsApp abre um por vez, na ordem da lista, com o texto do Aviso para quem sumiu. Você envia e volta aqui para o próximo.</Texto>
        <View role="list" aria-label="Fila dos lembretes">
          {passos.map((p) => (
            <View key={p.aluno.id} role="listitem" style={estilos.passo}>
              <Texto variante="bloco" numberOfLines={1} style={estilos.flex}>{p.aluno.nome}</Texto>
              {!p.link ? <Selo texto="Sem telefone" /> : feitos.has(p.aluno.id) ? <Selo texto="Aberto" tipo="sucesso" />
                : p === proximo ? <Selo texto="Agora" tipo="atencao" /> : <Selo texto="Na fila" />}
            </View>
          ))}
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap', justifyContent: 'space-between' },
  flex: { flex: 1, minWidth: 0 },
  filtros: { gap: espaco(2) },
  escolhas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  escolha: { flexGrow: 1, flexBasis: 220 },
  lote: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  indicador: { borderWidth: 2, borderRadius: 14 },
  item: { borderWidth: BORDA_DA_LINHA, borderColor: 'transparent' },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: ESPACO_ENTRE_COLUNAS },
  celula: { justifyContent: 'center' },
  celulaLink: { minWidth: 0 },
  alvo: { padding: RECUO_DA_LINHA, justifyContent: 'center', minHeight: 56, borderRadius: 8 },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minWidth: 0 },
  cartao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), paddingVertical: espaco(1) },
  empilhado: { gap: espaco(0.75) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
});
