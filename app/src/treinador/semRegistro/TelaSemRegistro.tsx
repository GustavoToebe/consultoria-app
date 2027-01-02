import { router, useLocalSearchParams, type Href } from 'expo-router';
import { BellRing, CalendarClock, Download, Layers } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { responsaveisEquipe } from '../../api/rotas';
import { telaSemRegistro, type AlunoSemRegistroCompleto, type MotivoSemRegistro, type VoltouARegistrar } from '../../api/semRegistro';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import { chipsDosFiltros, MEUS, SEM_FILTROS, type FiltrosDeAlunos } from '../../dominio/filtrosDeAlunos';
import { dataCurta, SEM_DADO } from '../../dominio/formatos';
import { primeiroNome, ultimoRegistroDaLinha } from '../../dominio/gruposDeAlunos';
import { textoDaSelecao } from '../../dominio/loteDeAlunos';
import { fraseDoAvisoEnviado } from '../../dominio/reengajamento';
import {
  ajudaDaTela, AVISOS_DO_FILTRO, contagemPorMotivo, csvDoSemRegistro, doMotivo, faixasDoSemRegistro, FILTROS_VAZIOS, gruposDoSemRegistro, itensDaTela, linkDoLembrete,
  linhasDoSemRegistro, MOTIVO_SEM_TELEFONE, ORDENS_DO_SEM_REGISTRO, regraDoSemRegistro, rotuloDoLembrete, soOsMeus, TITULO_DO_SEM_REGISTRO,
  vazioDoSemRegistro, voltaramDaTela, type AvisoDoFiltro, type FiltrosDoSemRegistro, type OrdemDoSemRegistro,
} from '../../dominio/semRegistro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros } from '../../ui/BarraDeFiltros';
import { BarraDeLote } from '../../ui/BarraDeLote';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { CabecalhoDasColunas, LinhaDaLista, ListaDeLinhas, type ColunaDaLista } from '../../ui/LinhaDaLista';
import { comIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { baixarCsv } from '../financeiro/baixarCsv';
import { SegmentoDoFiltro } from '../filtrosDeAlunos/SegmentoDoFiltro';
import { BolinhaDoGrupo, CelulaDoAluno, estiloDoUltimo, GradeDeGrupos } from '../GruposDaLista';
import { SeletoresDosFiltrosDeAlunos } from '../SeletoresDosFiltrosDeAlunos';
import { useCoresDasFaixas } from './coresDasFaixas';

type Aba = 'parados' | 'voltaram';

/** As mesmas medidas das colunas de Alunos (Aluno com 2 e mínimo de 220; o resto de 1 a 1,5). */
const COLUNAS: readonly ColunaDaLista[] = [
  { chave: 'aluno', rotulo: 'Aluno', peso: 2, minima: 220 },
  { chave: 'dias', rotulo: 'Sem registro', peso: 1 },
  { chave: 'ultimo', rotulo: 'Último treino', peso: 1.2 },
  { chave: 'pasta', rotulo: 'Pasta', peso: 1.3 },
  { chave: 'aviso', rotulo: 'Aviso automático', peso: 1.3 },
  { chave: 'responsavel', rotulo: 'Responsável', peso: 1 },
];
const COLUNAS_DE_QUEM_VOLTOU: readonly ColunaDaLista[] = [
  { chave: 'aluno', rotulo: 'Aluno', peso: 2, minima: 220 },
  { chave: 'voltou', rotulo: 'Voltou em', peso: 1 },
  { chave: 'parado', rotulo: 'Ficou sem registro', peso: 1 },
];
const ICONES_DO_SOBRE = [CalendarClock, Layers, BellRing] as const;
/** O filtro de responsável e o de tag são os do painel de Alunos (mesmos controles e chips). */
const FILTROS_DO_PAINEL = ['responsavel', 'tag'] as const;
const paraAlunos = (f: FiltrosDoSemRegistro): FiltrosDeAlunos => ({ ...SEM_FILTROS, responsaveis: f.responsaveis, tags: f.tags });

/**
 * Tela "Sem registro" (`/treinador/sem-registro`; 15/12: o mesmo desenho da lista de Alunos). A lista inteira de
 * `GET /painel/sem-registro` (a regra do cartão do Início e do selo do menu), em cartões de grupo por faixa de dias, do mais
 * urgente; a barra de Alunos (busca, "Filtros" com responsável, tag e aviso, "Ordenar por"); a linha de Alunos com o WhatsApp
 * ao lado da seta; e o "Selecionar" de Alunos (barra de lote embaixo com "Lembrar no WhatsApp" e "Exportar"). A aba "Voltaram
 * a registrar" usa o mesmo cartão e a mesma linha. Guarda e API: `PAINEL_VER` + `REGISTRO_LER` + `ALUNO_LER`.
 */
export function TelaSemRegistro() {
  const hoje = useHojeEmBrasilia();
  const parametros = useLocalSearchParams<{ meus?: string }>();
  const { perfilEquipe, usuario, soAlunosProprios } = useSessao();
  const { preferencias } = useTema();
  const { avisar } = useAviso();
  const corDa = useCoresDasFaixas();
  const dias = preferencias.diasSemRegistro;
  const comecaEmMeus = parametros.meus ? parametros.meus === 'true' : !perfilEquipe?.acessoTotal;
  const [f, setF] = useState<FiltrosDoSemRegistro>({ ...FILTROS_VAZIOS, responsaveis: comecaEmMeus && !soAlunosProprios ? [MEUS] : [] });
  // Só "Meus alunos" (ou a trava da equipe) vai à API como `meus=true`, a mesma conta do Início e do selo do menu; o resto filtra aqui.
  const meus = soAlunosProprios || soOsMeus(f);
  // Os mesmos caches da lista de Alunos (só em memória, da conta).
  const responsaveis = useCarregarDaSessao(`responsaveis-da-lista:${usuario?.id}`, () => responsaveisEquipe().catch((): ResponsavelEquipe[] => []), { validade: 0 }).dados ?? [];
  const tags = useCarregarDaSessao(`tags-da-lista-de-alunos:${usuario?.id}`, () => listarTagsDeAlunos(), { validade: 0 });
  const [aba, setAba] = useState<Aba>('parados');
  const [busca, setBusca] = useState('');
  const [motivo, setMotivo] = useState<MotivoSemRegistro | ''>('');
  const [ordem, setOrdem] = useState<OrdemDoSemRegistro>('dias');
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [fila, setFila] = useState<AlunoSemRegistroCompleto[] | null>(null);
  const carga = useCarregar(`sem-registro:${meus}:${dias}`, () => telaSemRegistro(meus, dias), { aoVoltar: !selecionando && !fila });
  const faixas = faixasDoSemRegistro(dias);
  const t = carga.dados && !carga.dadosDeOutraChave ? carga.dados : null;
  const filtrados = t ? itensDaTela(t.itens, f, { ordem, busca, usuarioId: usuario?.id }) : [];
  const lista = doMotivo(filtrados, motivo);
  const grupos = gruposDoSemRegistro(lista, faixas);
  const escolhidos = lista.filter((a) => marcados.has(a.id));
  const nomeCompleto = (id: string) => responsaveis.find((r) => r.id === id)?.nome ?? null;
  const nomeDaTag = (id: string) => tags.dados?.find((x) => x.id === id)?.nome ?? null;
  const rotuloDoAviso = (v: AvisoDoFiltro) => AVISOS_DO_FILTRO.find((o) => o.valor === v)?.rotulo ?? v;
  const chips = [...chipsDosFiltros(paraAlunos(f), nomeCompleto, nomeDaTag),
    ...(f.aviso ? [{ chave: 'aviso', texto: `Aviso automático: ${rotuloDoAviso(f.aviso)}` }] : [])];

  // A lista mudou: a seleção é limpa (como em Alunos) e a pessoa é avisada, só se havia algo marcado.
  const limparSelecao = () => {
    if (marcados.size > 0) avisar('A seleção de alunos foi limpa porque a lista mudou.', 'neutro');
    setMarcados(new Set());
  };
  const aplicar = (novos: FiltrosDoSemRegistro) => { limparSelecao(); setF(novos); };
  const alternar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const sairDaSelecao = () => { setSelecionando(false); setMarcados(new Set()); };
  const exportar = async (itens: readonly AlunoSemRegistroCompleto[]) => {
    try { await baixarCsv(`sem-registro-${hoje}.csv`, csvDoSemRegistro(itens)); } catch (e) { avisar(textoDoErro(e), 'perigo'); }
  };

  const ordenar = <Escolha rotulo="Ordenar por" opcoes={[...ORDENS_DO_SEM_REGISTRO]} valor={ordem} aoMudar={(o) => { limparSelecao(); setOrdem(o); }} />;
  const campoDeBusca = { valor: busca, aoMudar: (texto: string) => { limparSelecao(); setBusca(texto); }, rotulo: 'Buscar nome do aluno' };
  const barra = aba === 'parados' ? (
    <BarraDeFiltros
      busca={campoDeBusca}
      valor={f}
      aoAplicar={aplicar}
      limpo={FILTROS_VAZIOS}
      chips={chips}
      aoTirar={(chave) => aplicar(chave === 'responsavel' ? { ...f, responsaveis: [] } : chave === 'tag' ? { ...f, tags: [] } : { ...f, aviso: null })}
      painelLateral={{ titulo: 'Filtros de alunos sem registro', rodape: 'limparEMostrar' }}
      resultado={{ itens: { um: 'aluno', varios: 'alunos' }, contar: (r) => (t ? doMotivo(itensDaTela(t.itens, r, { ordem, busca, usuarioId: usuario?.id }), motivo).length : null) }}
      seletores={(r, mudar) => (
        <SeletoresDosFiltrosDeAlunos
          visiveis={FILTROS_DO_PAINEL.filter((c) => !soAlunosProprios || c !== 'responsavel')}
          filtros={paraAlunos(r)} aoMudar={(x) => mudar({ ...r, responsaveis: x.responsaveis, tags: x.tags })}
          responsaveis={responsaveis} usuarioId={usuario?.id} tags={tags.dados ?? null} tagsFalharam={!!tags.erro} nomeDe={nomeCompleto} nomeDaTag={nomeDaTag}
          secaoExtra={{
            chave: 'aviso', titulo: 'Aviso automático', ativos: r.aviso ? 1 : 0,
            conteudo: <SegmentoDoFiltro<AvisoDoFiltro | 'todos'> rotulo="Aviso automático" opcoes={AVISOS_DO_FILTRO} valor={r.aviso ?? 'todos'}
              aoMudar={(v) => mudar({ ...r, aviso: v === 'todos' ? null : v })} />,
          }} />
      )}
      depois={ordenar}
    />
  ) : (
    // "Voltaram a registrar" só tem nome e datas (a API não traz responsável, tag nem aviso): a mesma barra, sem o "Filtros".
    <BarraDeFiltros busca={campoDeBusca} valor={FILTROS_VAZIOS} aoAplicar={() => undefined} limpo={FILTROS_VAZIOS} chips={[]} aoTirar={() => undefined}
      painelLateral={{ titulo: 'Filtros' }} naFolha={{ abrir: () => undefined, fixo: true }} seletores={() => null} depois={ordenar} />
  );

  const cartaoDoGrupo = (gi: number, ultimoDaColuna: boolean) => {
    const g = grupos[gi];
    const cor = corDa(g.faixa.tom);
    const linhas = linhasDoSemRegistro(g.itens, { hoje, faixas });
    return (
      <Cartao key={g.faixa.id} style={estiloDoUltimo(ultimoDaColuna)} titulo={g.faixa.rotulo} descricao={g.resumo} marcador={<BolinhaDoGrupo cor={cor.cor} />}>
        <CabecalhoDasColunas colunas={COLUNAS} marcar={selecionando} aoLado={!selecionando} />
        <ListaDeLinhas emColunas>
          {g.itens.map((a, i) => (
            <LinhaParada key={a.id} aluno={a} falado={linhas[i].falado} cor={cor} hoje={hoje} link={linkDoLembrete(a, t?.mensagem ?? '')}
              selecionando={selecionando} marcado={marcados.has(a.id)} aoMarcar={() => alternar(a.id)} />
          ))}
        </ListaDeLinhas>
      </Cartao>
    );
  };

  const corpoDosParados = () => {
    if (!t) return null;
    if (t.total === 0) return <Cartao><Vazio texto={vazioDoSemRegistro(dias)} nivel={3} /></Cartao>;
    if (lista.length === 0) return <Cartao><Vazio texto="Nenhum aluno com essa busca ou esses filtros." acao={{ rotulo: 'Limpar filtros', aoTocar: () => { aplicar(FILTROS_VAZIOS); setBusca(''); setMotivo(''); } }} nivel={3} /></Cartao>;
    return <GradeDeGrupos linhas={grupos.map((g) => g.itens.length)} cartao={cartaoDoGrupo} />;
  };

  const corpo = () => {
    if (carga.erro) return <MensagemErro texto={`Não foi possível carregar a lista. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    if (!t) return <Esqueleto texto="Carregando os alunos sem registro" cartoes={2} />;
    return (
      <Abas<Aba> ativa={aba} aoMudar={(a) => { sairDaSelecao(); setAba(a); }} ativacao="manual"
        abas={[{ valor: 'parados', rotulo: 'Sem registro', contagem: t.total }, { valor: 'voltaram', rotulo: 'Voltaram a registrar', contagem: t.voltaram.length }]}>
        <View style={estilos.coluna}>
          {/* Aba sem ninguém: nada a buscar nem filtrar, fica só o vazio (na largura da lista, como os cartões). */}
          {(aba === 'parados' ? t.total : t.voltaram.length) > 0 ? barra : null}
          {aba === 'parados' && t.total > 0 ? (
            <ChipsDeUmaOpcao rotulo="Motivo" rotuloVisivel={false} valor={motivo} aoMudar={(m) => { limparSelecao(); setMotivo(m as MotivoSemRegistro | ''); }}
              opcoes={contagemPorMotivo(filtrados)} />
          ) : null}
          {aba === 'parados' ? corpoDosParados() : <Voltaram itens={voltaramDaTela(t.voltaram, { ordem, busca })} total={t.voltaram.length} />}
        </View>
      </Abas>
    );
  };

  return (
    <View style={estilos.raiz}>
      <Tela bordas={['top']} largura={LARGURA_LISTA}>
        <Cabecalho titulo={TITULO_DO_SEM_REGISTRO} voltar="/treinador" trilha={[{ rotulo: 'Início', href: '/treinador' }, { rotulo: TITULO_DO_SEM_REGISTRO }]}
          descricao={`${regraDoSemRegistro(dias)}.`} descricaoEmLista={comIcones(ajudaDaTela(faixas), ICONES_DO_SOBRE)}
          // Como em Alunos, o "Selecionar" fica no topo mesmo com a lista vazia (desabilitado, com o motivo).
          acoes={aba === 'parados' && t ? (
            <Botao rotulo={selecionando ? 'Sair da seleção' : 'Selecionar'} tipo="secundario" desabilitado={!selecionando && lista.length === 0}
              motivo="Nenhum aluno na lista para selecionar." aoTocar={() => (selecionando ? sairDaSelecao() : setSelecionando(true))} />
          ) : undefined} />
        {corpo()}
      </Tela>
      {/* O "Selecionar" de Alunos: a barra fica fixa embaixo; as ações em massa só aparecem com alguém marcado. */}
      {selecionando ? (
        <BarraDeLote texto={textoDaSelecao(escolhidos.length)}>
          <Botao rotulo="Marcar visíveis" tipo="secundario" desabilitado={lista.length === 0} aoTocar={() => setMarcados(new Set(lista.map((a) => a.id)))} />
          {escolhidos.length > 0 ? (
            <>
              <Botao rotulo="Limpar marcação" tipo="fantasma" aoTocar={() => setMarcados(new Set())} />
              <Botao rotulo="Exportar" tipo="secundario" Icone={Download} aoTocar={() => void exportar(escolhidos)} />
              <Botao rotulo="Lembrar no WhatsApp" Icone={iconeWhatsApp(true)} aoTocar={() => setFila(escolhidos)} />
            </>
          ) : null}
        </BarraDeLote>
      ) : null}
      {fila ? <FilaDoLembrete alunos={fila} mensagem={t?.mensagem ?? ''} aoFechar={() => setFila(null)} /> : null}
    </View>
  );
}

/** Uma linha: a `LinhaDaLista` em colunas de Alunos; o WhatsApp ao lado da seta (como o lápis de Alunos); no Selecionar, a linha marca. */
function LinhaParada({ aluno: a, falado, cor, hoje, link, selecionando, marcado, aoMarcar }: {
  aluno: AlunoSemRegistroCompleto; falado: string; cor: { cor: string; fundo: string }; hoje: string; link: string | null;
  selecionando: boolean; marcado: boolean; aoMarcar: () => void;
}) {
  const { avisar } = useAviso();
  const ultimo = ultimoRegistroDaLinha(a.ultimoRegistro, hoje);
  // Quem não parou: o motivo no lugar da data.
  const textoDoMotivo = a.motivo === 'NUNCA_ENTROU' ? 'Nunca entrou no app' : 'Entrou, nunca registrou';
  const aviso = fraseDoAvisoEnviado(a.avisoEnviadoEm, hoje);
  const diasTexto = `${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`;
  const celulas = {
    aluno: <CelulaDoAluno nome={a.nome} />,
    dias: <View style={estilos.chip}><BolinhaDoGrupo cor={cor.cor} /><Selo texto={diasTexto} categoria={cor} forte /></View>,
    ultimo: <View style={estilos.chip}>{a.motivo === 'PAROU' ? <Selo texto={ultimo.texto} pilula /> : <Texto variante="suave" numberOfLines={2}>{textoDoMotivo}</Texto>}</View>,
    pasta: <Texto numberOfLines={2} cor={a.pasta ? undefined : 'suave'}>{a.pasta?.titulo ?? SEM_DADO}</Texto>,
    aviso: <View style={estilos.chip}>{aviso ? <Selo texto={aviso.replace('Aviso enviado', 'Enviado')} tipo="sucesso" /> : <Selo texto="Não enviado" pilula />}</View>,
    responsavel: <Texto numberOfLines={1} cor={a.responsavel ? undefined : 'suave'}>{a.responsavel ? primeiroNome(a.responsavel.nome) : SEM_DADO}</Texto>,
  };
  const metadados = [`Sem registro há ${diasTexto}`, a.motivo === 'PAROU' && a.ultimoRegistro ? `Último treino ${dataCurta(a.ultimoRegistro)}` : textoDoMotivo, a.responsavel?.nome].filter(Boolean).join(' · ');
  const colunas = { definicao: COLUNAS, celulas };
  if (selecionando) return <LinhaDaLista titulo={a.nome} metadados={metadados} colunas={colunas} rotulo={a.nome} marcar={{ marcado, aoMudar: aoMarcar }} />;
  const ficha = `/treinador/alunos/${a.id}` as Href;
  return (
    <LinhaDaLista titulo={a.nome} metadados={metadados} colunas={colunas} href={ficha} aoAbrir={() => router.push(ficha)} rotulo={falado}
      aoLado={(
        <IconeBotao moldura Icone={iconeWhatsApp(!!link)} rotulo={rotuloDoLembrete(a.nome, !!link)} desabilitado={!link} motivo={MOTIVO_SEM_TELEFONE}
          aoTocar={() => { if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); }} />
      )} />
  );
}

/** "Voltaram a registrar": o mesmo cartão e a mesma linha, um grupo só. */
function Voltaram({ itens, total }: { itens: readonly VoltouARegistrar[]; total: number }) {
  const { cores } = useTema();
  if (total === 0) return <Cartao><Vazio texto="Ninguém voltou a registrar nos últimos 7 dias." nivel={3} /></Cartao>;
  if (itens.length === 0) return <Cartao><Vazio texto="Nenhum aluno com essa busca." nivel={3} /></Cartao>;
  return (
    <Cartao titulo="Voltaram nos últimos 7 dias" descricao={`${itens.length} ${itens.length === 1 ? 'aluno' : 'alunos'} · Registraram treino de novo.`}
      marcador={<BolinhaDoGrupo cor={cores.sucesso} />}>
      <CabecalhoDasColunas colunas={COLUNAS_DE_QUEM_VOLTOU} />
      <ListaDeLinhas emColunas>
        {itens.map((v) => {
          const href = `/treinador/alunos/${v.id}` as Href;
          const parado = `${v.diasParado} ${v.diasParado === 1 ? 'dia' : 'dias'}`;
          const texto = `Voltou em ${dataCurta(v.voltouEm)} · depois de ${parado} sem registro`;
          return (
            <LinhaDaLista key={v.id} titulo={v.nome} metadados={texto} href={href} aoAbrir={() => router.push(href)} rotulo={`${v.nome}. ${texto}. Abrir a ficha`}
              colunas={{
                definicao: COLUNAS_DE_QUEM_VOLTOU,
                celulas: {
                  aluno: <CelulaDoAluno nome={v.nome} />,
                  voltou: <View style={estilos.chip}><Selo texto={dataCurta(v.voltouEm)} tipo="sucesso" /></View>,
                  parado: <Texto numerico>{parado}</Texto>,
                },
              }} />
          );
        })}
      </ListaDeLinhas>
    </Cartao>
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
        <Texto aria-live="polite" variante="rotulo" numerico>{`Abertos: ${feitos.size} de ${comTelefone}${comTelefone < passos.length ? ` · Sem telefone: ${passos.length - comTelefone}` : ''}`}</Texto>
        <Texto variante="suave">O WhatsApp abre um por vez, na ordem da lista, com o texto do motivo de cada um. Você envia e volta aqui para o próximo.</Texto>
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
  raiz: { flex: 1 },
  coluna: { gap: espaco(3) },
  flex: { flex: 1, minWidth: 0 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
});
