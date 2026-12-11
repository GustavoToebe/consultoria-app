import { Check, Ellipsis, FilePlus, FileSignature } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { listarContratosDoAluno, renovarLinkDoContrato, type ContratoDetalhe, type ContratoResumo, type LinkDoResponsavel } from '../../api/contratos';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { acoesDoContrato, rotuloDoSignatario, seloDoContrato } from '../../dominio/contratos';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ConteudoDoContrato, FolhaDoContrato, useComprovanteDaEquipe } from './FolhaDoContrato';
import { FolhaGerarContrato } from './FolhaGerarContrato';
import { FolhaLinkDoResponsavel, PainelCancelarContrato, PainelProrrogarContrato } from './PaineisDoContrato';

const SEM_INTERNET = 'Confira a internet e tente de novo.';
const LARGURA_DA_LISTA = 360;
const VAO_MESTRE_DETALHE = espaco(3);
/** Menor coluna de detalhe em que o documento A4 e as ações do contrato ainda se leem bem. */
const MINIMO_DO_DETALHE = 560;
/** Mestre-detalhe pela ÁREA do cartão (na ficha ela é mais estreita que a janela), nunca pela janela. */
const AREA_MESTRE_DETALHE = LARGURA_DA_LISTA + VAO_MESTRE_DETALHE + MINIMO_DO_DETALHE;
const dia = (iso: string) => dataParaTela(dataEmBrasilia(iso));
const metadados = (c: ContratoResumo) => [
  // O par de 16 a 17 anos são duas linhas (S1): quem assina cada uma.
  ...(c.signatario === 'RESPONSAVEL' || c.grupoId ? [rotuloDoSignatario(c.signatario)] : []),
  `Gerado em ${dia(c.geradoEm)}`,
  ...(c.situacao === 'PENDENTE' && c.linkExpiraEm ? [`Link válido até ${dia(c.linkExpiraEm)}`] : []),
  ...(c.assinadoEm ? [`Assinado em ${dia(c.assinadoEm)}`] : []),
  ...(c.canceladoEm ? [`Cancelado em ${dia(c.canceladoEm)}`] : []),
].join(' · ');

/**
 * Contratos do aluno na aba Contratos da ficha (`CONTRATO_LER` e a chave ligada).
 * Com área do cartão `>= AREA_MESTRE_DETALHE` (medida nele, não na janela), mestre-detalhe: lista de contratos à
 * esquerda (o aberto com a seleção neutra: `sobre` + `bordaCampo` + ✓ e `aria-current`) e o detalhe com o documento à
 * direita. Abaixo, lista com abertura em `FolhaDoContrato`.
 */
export function CartaoContratos({ alunoId, alunoNome, ativo, anonimizado, dataNascimento, pedidoDeGeracao }: {
  alunoId: string;
  alunoNome: string;
  ativo: boolean;
  anonimizado: boolean;
  /** Da ficha, para a nota de quem assina no menor; ausente = só a nota geral. */
  dataNascimento?: string | null;
  /** Pedido externo (ex.: `?gerarContrato=1` vindo da contratação) para abrir a folha de geração. */
  pedidoDeGeracao?: { vez: number; contratacaoId: string | null };
}) {
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const mestreDetalhe = largura >= AREA_MESTRE_DETALHE;
  const lista = useCarregar(`contratos-do-aluno:${alunoId}`, () => listarContratosDoAluno(alunoId));
  const desligado = codigoApi(lista.erro) === 'CONTRATOS_INDISPONIVEL';
  // Mais novo primeiro; no par, o do aluno antes do do responsável.
  const contratos = [...(lista.dados ?? [])].sort((a, b) => b.geradoEm.localeCompare(a.geradoEm) || a.signatario.localeCompare(b.signatario));
  const [gerar, setGerar] = useState(false);
  const [contratacaoInicialId, setContratacaoInicialId] = useState<string | null>(null);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [geracaoDetalhe, setGeracaoDetalhe] = useState(0);
  const [ver, setVer] = useState<ContratoResumo | null>(null);
  const [menu, setMenu] = useState<ContratoResumo | null>(null);
  const [cancelar, setCancelar] = useState<ContratoResumo | null>(null);
  const [prorrogar, setProrrogar] = useState<ContratoResumo | null>(null);
  const [link, setLink] = useState<LinkDoResponsavel | null>(null);
  const [renovando, setRenovando] = useState(false);
  const comprovante = useComprovanteDaEquipe(alunoNome);
  const podeGerar = pode('CONTRATO_ALTERAR') && !anonimizado && !desligado;

  // Abre a folha de geração automaticamente quando pedido externamente (`?gerarContrato=1`).
  const vezVista = useRef(0);
  useEffect(() => {
    if (!pedidoDeGeracao || pedidoDeGeracao.vez === 0 || pedidoDeGeracao.vez === vezVista.current) return;
    vezVista.current = pedidoDeGeracao.vez;
    if (!podeGerar || !ativo) return;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      setContratacaoInicialId(pedidoDeGeracao.contratacaoId ?? null);
      setGerar(true);
    });
    return () => { vivo = false; };
  }, [pedidoDeGeracao, podeGerar, ativo]);

  const selecionado = contratos.find((c) => c.id === selecionadoId) ?? contratos[0] ?? null;

  const recarregarTudo = () => {
    lista.recarregar();
    setGeracaoDetalhe((g) => g + 1);
  };

  /** Troca o código (o anterior deixa de valer) e o mostra uma vez. */
  const renovarLink = (contratoId: string) => {
    if (renovando) return;
    setRenovando(true);
    renovarLinkDoContrato(contratoId).then(
      (novo) => { setRenovando(false); recarregarTudo(); depoisDeFecharAsFolhas(() => setLink(novo)); },
      (e: unknown) => {
        setRenovando(false);
        const codigo = codigoApi(e);
        if (codigo === 'CONTRATO_SEM_LINK' || codigo === 'CONTRATO_NAO_PENDENTE') { recarregarTudo(); avisar(textoDoErro(e), 'atencao'); return; }
        avisar(erroDeConexao(e) ? SEM_INTERNET : textoDoErro(e), 'perigo');
      },
    );
  };

  const aoGerado = (c: ContratoDetalhe) => {
    setGerar(false);
    setContratacaoInicialId(null);
    setSelecionadoId(c.id);
    recarregarTudo();
    if (!c.link) { avisar('Contrato gerado. O aluno já pode assinar no app.', 'sucesso'); return; }
    const novo = c.link;
    depoisDeFecharAsFolhas(() => setLink(novo));
    avisar(c.grupoId ? 'Contrato gerado. O aluno assina no app; envie o link ao responsável.' : 'Contrato gerado. Envie o link ao responsável.', 'sucesso');
  };

  const acaoDoMenu = (c: ContratoResumo, id: string) => {
    if (id === 'novoLink') renovarLink(c.id);
    else if (id === 'comprovante') comprovante.baixar(c.id);
    else if (id === 'prorrogar') setProrrogar(c);
    else if (id === 'cancelar') setCancelar(c);
  };

  const abrirGeracao = () => {
    setContratacaoInicialId(null);
    setGerar(true);
  };

  const botaoGerar = podeGerar ? (
    <Botao rotulo="Gerar contrato" tipo="acao" Icone={FilePlus} desabilitado={!ativo} motivo="Aluno inativo. Reative para gerar um contrato." aoTocar={abrirGeracao} />
  ) : undefined;

  const paineis = (
    <>
      {gerar ? (
        <FolhaGerarContrato
          alunoId={alunoId}
          dataNascimento={dataNascimento}
          contratacaoInicialId={contratacaoInicialId}
          aoFechar={() => { setGerar(false); setContratacaoInicialId(null); }}
          aoGerado={aoGerado}
        />
      ) : null}
      {ver ? (
        <FolhaDoContrato
          contratoId={ver.id}
          titulo={ver.titulo}
          alunoNome={alunoNome}
          aoFechar={() => setVer(null)}
          aoGerarNovoLink={acoesDoContrato(ver, pode).some((a) => a.id === 'novoLink') ? () => { const id = ver.id; setVer(null); renovarLink(id); } : undefined}
          aoProrrogar={acoesDoContrato(ver, pode).some((a) => a.id === 'prorrogar') ? () => { const c = ver; setVer(null); setProrrogar(c); } : undefined}
          aoCancelar={acoesDoContrato(ver, pode).some((a) => a.id === 'cancelar') ? () => { const c = ver; setVer(null); setCancelar(c); } : undefined}
        />
      ) : null}
      {link ? (
        <FolhaLinkDoResponsavel
          link={link}
          aoFechar={() => setLink(null)}
          aoGerarNovo={link.codigo ? undefined : () => { const id = link.contratoId; setLink(null); renovarLink(id); }}
        />
      ) : null}
      {menu ? (
        <FolhaDeAcoes
          titulo={menu.titulo}
          aoFechar={() => setMenu(null)}
          acoes={acoesDoContrato(menu, pode).map((a) => ({ rotulo: a.rotulo, perigo: a.perigo, aoTocar: () => acaoDoMenu(menu, a.id) }))}
        />
      ) : null}
      {cancelar ? <PainelCancelarContrato contrato={cancelar} aoFechar={() => setCancelar(null)} aoMudar={recarregarTudo} /> : null}
      {prorrogar ? <PainelProrrogarContrato contrato={prorrogar} aoFechar={() => setProrrogar(null)} aoMudar={recarregarTudo} /> : null}
    </>
  );

  // Toda variação passa pela mesma caixa medida: a decisão do mestre-detalhe vem da área real do cartão.
  const medido = (filho: ReactNode) => <View onLayout={aoMedir}>{filho}</View>;

  if (desligado) {
    return medido(
      <Cartao titulo="Contratos">
        <Vazio Icone={FileSignature} texto="Nenhum contrato gerado." />
        {paineis}
      </Cartao>
    );
  }

  if (lista.erro && !lista.dados) {
    return medido(
      <Cartao titulo="Contratos" acoes={botaoGerar}>
        <MensagemErro texto={erroDeConexao(lista.erro) ? SEM_INTERNET : textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />
        {paineis}
      </Cartao>
    );
  }

  if (!lista.dados) {
    return medido(
      <Cartao titulo="Contratos" acoes={botaoGerar}>
        <Esqueleto texto="Carregando os contratos" cartoes={1} />
        {paineis}
      </Cartao>
    );
  }

  if (contratos.length === 0) {
    return medido(
      <Cartao titulo="Contratos" acoes={botaoGerar}>
        <Vazio Icone={FileSignature} texto="Nenhum contrato gerado para este aluno." />
        {paineis}
      </Cartao>
    );
  }

  if (mestreDetalhe && selecionado) {
    const acoesSel = acoesDoContrato(selecionado, pode);
    return medido(
      <View style={estilos.mestreDetalhe}>
        <View style={estilos.colunaLista}>
          <Cartao titulo={`Contratos (${contratos.length})`} acoes={botaoGerar} style={estilos.esticar}>
            <View style={estilos.listaMestre}>
              {contratos.map((c) => {
                const ativoItem = c.id === selecionado.id;
                const selo = seloDoContrato(c);
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="button"
                    // `aria-selected` não vale em botão: o aberto é dito por `aria-current` (web) e ", aberto" no nome
                    // (o leitor do celular não lê o `aria-current`).
                    aria-current={ativoItem ? 'true' : undefined}
                    aria-label={`${c.titulo}, ${selo.texto}, ${metadados(c)}${ativoItem ? ', aberto' : ''}`}
                    onPress={() => setSelecionadoId(c.id)}
                    style={(estado) => [
                      estilos.itemMestre,
                      // Seleção neutra: `sobre` + `bordaCampo` + ✓; nunca a cor da marca. Hover e apertado usam o mesmo `sobre`.
                      ativoItem
                        ? { backgroundColor: coresDaSelecao(cores, true).fundo, borderColor: cores.bordaCampo }
                        : { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderColor: cores.divisor },
                    ]}
                  >
                    <View style={estilos.topoItem}>
                      {ativoItem ? <Check size={16} color={cores.texto} strokeWidth={2.5} aria-hidden /> : null}
                      <Texto variante="rotulo" numberOfLines={2} style={estilos.tituloItem}>{c.titulo}</Texto>
                      <Selo texto={selo.texto} tipo={selo.tipo} />
                    </View>
                    <Texto variante="pequeno" numberOfLines={2}>{metadados(c)}</Texto>
                  </Pressable>
                );
              })}
            </View>
          </Cartao>
        </View>
        <View style={estilos.colunaDetalhe}>
          <Cartao titulo={selecionado.titulo} style={estilos.esticar}>
            <ConteudoDoContrato
              contratoId={selecionado.id}
              alunoNome={alunoNome}
              geracao={geracaoDetalhe}
              aoGerarNovoLink={acoesSel.some((a) => a.id === 'novoLink') ? () => renovarLink(selecionado.id) : undefined}
              aoProrrogar={acoesSel.some((a) => a.id === 'prorrogar') ? () => setProrrogar(selecionado) : undefined}
              aoCancelar={acoesSel.some((a) => a.id === 'cancelar') ? () => setCancelar(selecionado) : undefined}
            />
          </Cartao>
        </View>
        {paineis}
      </View>
    );
  }

  return medido(
    <Cartao titulo="Contratos" acoes={botaoGerar}>
      <ListaDeLinhas>
        {contratos.map((c) => {
          const selo = seloDoContrato(c);
          const acoes = acoesDoContrato(c, pode);
          return (
            <LinhaDaLista
              key={c.id}
              titulo={c.titulo}
              metadados={metadados(c)}
              selos={[selo]}
              acoes={(
                <View style={estilos.acoes}>
                  <Botao rotulo="Ver" rotuloAcessivel={`Ver contrato ${c.titulo}`} tipo="secundario" aoTocar={() => setVer(c)} />
                  {acoes.length ? <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações do contrato ${c.titulo}`} aoTocar={() => setMenu(c)} /> : null}
                </View>
              )}
            />
          );
        })}
      </ListaDeLinhas>
      {paineis}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // As duas colunas terminam juntas (11/12, regra "sem faixa vazia embaixo das colunas"): a linha estica e cada cartão cresce até a base, com o conteúdo no topo.
  mestreDetalhe: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_MESTRE_DETALHE },
  colunaLista: { width: LARGURA_DA_LISTA, flexShrink: 0 },
  colunaDetalhe: { flex: 1, minWidth: 0 },
  esticar: { flexGrow: 1 },
  listaMestre: { gap: espaco(1) },
  itemMestre: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.75) },
  topoItem: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  tituloItem: { flex: 1, minWidth: 0 },
});
