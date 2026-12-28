import { Ellipsis, FileText, PenLine } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { baixarArquivoDoContrato, baixarPaginaDoContrato, obterContrato, type ContratoDetalhe } from '../../api/contratos';
import { baixarComprovanteDaEquipe } from '../../contratos/comprovante';
import { ROTULO_DO_PDF } from '../../contratos/abrirPdf';
import { useAbrirPdf } from '../../contratos/useAbrirPdf';
import { VisualizadorPdf } from '../../contratos/VisualizadorPdf';
import { dataEmBrasilia, horaEmBrasilia } from '../../dominio/agendaPresencial';
import { linhasDeEvidencia, seloDoContrato } from '../../dominio/contratos';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { NUMERICO } from '../../ui/tipografia';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';

const instante = (iso: string) => `${dataParaTela(dataEmBrasilia(iso))} às ${horaEmBrasilia(iso)}`;

/** Busca o detalhe e imprime o comprovante da equipe (com IP, aparelho e quem gerou). */
export function useComprovanteDaEquipe(alunoNome: string) {
  const { marca } = useSessao();
  const { avisar } = useAviso();
  const [baixando, setBaixando] = useState(false);
  const baixar = (contrato: ContratoDetalhe | string) => {
    if (!marca || baixando) return;
    setBaixando(true);
    (typeof contrato === 'string' ? obterContrato(contrato) : Promise.resolve(contrato))
      .then((d) => baixarComprovanteDaEquipe(d, marca, alunoNome))
      .then(
        () => setBaixando(false),
        (e: unknown) => { setBaixando(false); avisar(erroDeConexao(e) ? 'Confira a internet e tente de novo.' : textoDoErro(e), 'perigo'); },
      );
  };
  return { baixar, baixando, pronto: !!marca };
}

export interface ConteudoDoContratoProps {
  contratoId: string;
  alunoNome: string;
  /** Incrementar força recarregar após prorrogar/cancelar/renovar link. */
  geracao?: number;
  aoGerarNovoLink?: () => void;
  aoProrrogar?: () => void;
  aoCancelar?: () => void;
  /** Falso dentro da `FolhaDoContrato`, que já tem o título no topo. */
  comTitulo?: boolean;
}

/**
 * Detalhe de um contrato da equipe (14/12, `docs/planos/contratos-telas-14-12.md`), na coluna da direita da ficha (telas
 * largas) e na `FolhaDoContrato`:
 * 1. cabeçalho: título, selo e a linha suave (gerado em/por, quem assina, prazo, link do responsável); à direita, o ⋯ com as
 *    ações que existem (comprovante, novo link, prorrogar e "Cancelar contrato" em vermelho, com a confirmação de sempre);
 * 2. linha do tempo curta: Gerado → Assinado, Cancelado ou "Aguardando assinatura", só com os eventos que a API guarda;
 * 3. evidências da assinatura (assinado);
 * 4. o documento no `VisualizadorPdf` na largura toda, com o único "Baixar PDF" na barra dele: o arquivo (origem PDF) ou o
 *    comprovante (assinado). Pendente de modelo não tem PDF, então não tem o botão.
 */
export function ConteudoDoContrato({
  contratoId, alunoNome, geracao = 0, aoGerarNovoLink, aoProrrogar, aoCancelar, comTitulo = true,
}: ConteudoDoContratoProps) {
  const carga = useCarregar(`contrato-da-equipe:${contratoId}:${geracao}`, () => obterContrato(contratoId));
  const comprovante = useComprovanteDaEquipe(alunoNome);
  const { offline, marca } = useSessao();
  const pdf = useAbrirPdf(() => baixarArquivoDoContrato(contratoId));
  const [menuAberto, setMenuAberto] = useState(false);
  const d = carga.dados;
  const selo = d ? seloDoContrato(d) : null;
  const a = d?.situacao === 'ASSINADO' ? d.assinatura : null;
  const pendente = d?.situacao === 'PENDENTE';
  // No modelo o "Baixar PDF" da barra já é o comprovante: o ⋯ só o repete na origem PDF (lá o botão baixa o arquivo).
  const acoes: AcaoDoMenu[] = d ? [
    ...(a && d.origem === 'PDF' ? [{ rotulo: 'Baixar comprovante', aoTocar: () => comprovante.baixar(d) }] : []),
    ...(pendente && aoGerarNovoLink ? [{ rotulo: 'Gerar novo link do responsável', aoTocar: aoGerarNovoLink }] : []),
    ...(pendente && aoProrrogar && d.prazoAte ? [{ rotulo: 'Prorrogar prazo', aoTocar: aoProrrogar }] : []),
    ...(pendente && aoCancelar ? [{ rotulo: 'Cancelar contrato', perigo: true, aoTocar: aoCancelar }] : []),
  ] : [];

  return (
    <View testID="detalhe-do-contrato" style={estilos.corpo}>
      {carga.erro && !d ? (
        <MensagemErro texto={erroDeConexao(carga.erro) ? 'Confira a internet e tente de novo.' : textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
      ) : null}
      {!d && !carga.erro ? <Esqueleto texto="Carregando o contrato" cartoes={2} /> : null}
      {d && selo ? (
        <>
          <View style={estilos.cabecalho}>
            <View style={estilos.identidade}>
              <View style={estilos.linhaDoTitulo}>
                {comTitulo ? <Texto variante="bloco" nivel={2} style={estilos.titulo}>{d.titulo}</Texto> : null}
                <Selo texto={selo.texto} tipo={selo.tipo} />
              </View>
              <Texto variante="suave" numerico>{linhaDoContrato(d)}</Texto>
              {d.grupoId ? <Texto variante="pequeno">O aluno e o responsável assinam (de 16 a 17 anos): cada um tem o seu contrato.</Texto> : null}
            </View>
            {acoes.length ? (
              <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações do contrato ${d.titulo}`} aoTocar={() => setMenuAberto(true)} />
            ) : null}
          </View>

          <LinhaDoTempoDoContrato contrato={d} />

          {a ? (
            <View style={estilos.bloco}>
              <Texto variante="bloco" nivel={3}>Evidências da assinatura</Texto>
              <ListaDeDados>
                {linhasDeEvidencia({ nome: a.nome, assinadoEm: a.assinadoEm, sha256: d.sha256, ip: a.ip, agente: a.agente, responsavelLegal: a.declarouResponsavel === true }).map((l) => (
                  <LinhaDeDado key={l.rotulo} rotulo={l.rotulo} valor={l.valor}
                    conteudo={l.rotulo.startsWith('Código') ? <Texto selectable style={[NUMERICO, estilos.codigo]}>{l.valor}</Texto> : undefined} />
                ))}
              </ListaDeDados>
            </View>
          ) : null}

          {d.apagadoEm ? (
            <View style={estilos.bloco}>
              <Texto variante="bloco" nivel={3}>Documento</Texto>
              <Texto variante="suave" numerico>{`Texto e evidências apagados em ${dataParaTela(dataEmBrasilia(d.apagadoEm))}.`}</Texto>
            </View>
          ) : d.origem === 'PDF' && !(d.paginasPdf && d.paginasPdf > 0) ? (
            <View style={estilos.bloco}>
              <Texto variante="bloco" nivel={3}>Documento</Texto>
              <ListaComIcones itens={[
                { icone: FileText, texto: 'O contrato é o PDF enviado pela equipe.' },
                { icone: PenLine, texto: 'O aluno abre o mesmo arquivo para assinar.' },
              ]} />
              <Botao rotulo={ROTULO_DO_PDF} tipo="secundario" carregando={pdf.abrindo} desabilitado={offline}
                motivo="Sem internet: conecte-se para abrir o PDF." style={estilos.botao} aoTocar={pdf.abrir} />
            </View>
          ) : d.origem === 'PDF' ? (
            <VisualizadorPdf
              key={`${d.id}:${d.sha256}`}
              titulo="Documento"
              totalPaginas={d.paginasPdf ?? 0}
              carregarPagina={(pagina) => baixarPaginaDoContrato(d.id, pagina)}
              aoBaixarPdf={pdf.abrir}
              semInternet={offline}
              baixandoPdf={pdf.abrindo}
            />
          ) : (
            <VisualizadorPdf
              key={`${d.id}:${d.sha256}`}
              titulo="Documento"
              texto={{ conteudo: d.texto ?? '', formato: d.formato, consultoriaNome: marca?.nome }}
              aoBaixarPdf={a && comprovante.pronto ? () => comprovante.baixar(d) : undefined}
              baixandoPdf={comprovante.baixando}
            />
          )}
          {menuAberto ? <FolhaDeAcoes titulo={d.titulo} acoes={acoes} aoFechar={() => setMenuAberto(false)} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** "Gerado em 12/12/2026 às 14:42 por Saraiva · Assina: aluno, no app · Prazo: 19/12/2026 · Link válido até 15/01/2027". */
function linhaDoContrato(d: ContratoDetalhe): string {
  return [
    `Gerado em ${instante(d.geradoEm)}${d.geradoPorNome ? ` por ${d.geradoPorNome}` : ''}`,
    d.signatario === 'RESPONSAVEL' ? 'Assina: responsável, pelo link' : 'Assina: aluno, no app',
    ...(d.prazoAte ? [`Prazo: ${dataParaTela(dataEmBrasilia(d.prazoAte))}`] : []),
    ...(d.situacao === 'PENDENTE' && d.link ? [`Link válido até ${dataParaTela(dataEmBrasilia(d.link.expiraEm))}`] : []),
  ].join(' · ');
}

type PassoDoTempo = { titulo: string; quando: string; detalhe?: string | null; cor: string; vazado?: boolean };

/**
 * Linha do tempo curta do contrato, na horizontal (quebra de linha no estreito): só os eventos que a API guarda. Não existe
 * "visualizado pelo aluno" nem quem cancelou; o motivo do cancelamento (só a equipe vê) vai embaixo do passo.
 */
function LinhaDoTempoDoContrato({ contrato: d }: { contrato: ContratoDetalhe }) {
  const { cores } = useTema();
  const passos: PassoDoTempo[] = [
    { titulo: 'Gerado', quando: instante(d.geradoEm), detalhe: d.geradoPorNome ? `por ${d.geradoPorNome}` : null, cor: cores.textoSuave },
    d.situacao === 'ASSINADO' && d.assinatura
      ? { titulo: 'Assinado', quando: instante(d.assinatura.assinadoEm), detalhe: `por ${d.assinatura.nome}`, cor: cores.sucesso }
      // Apagado pela guarda: continua assinado, sem a data nem o nome.
      : d.situacao === 'ASSINADO'
        ? { titulo: 'Assinado', quando: '—', cor: cores.sucesso }
        : d.situacao === 'CANCELADO' && d.canceladoEm
        ? { titulo: 'Cancelado', quando: instante(d.canceladoEm), detalhe: d.motivoCancelamento ? `Motivo: ${d.motivoCancelamento}` : null, cor: cores.textoSuave }
        : {
          titulo: 'Aguardando assinatura',
          quando: d.prazoAte ? `${d.vencido ? 'Prazo vencido em' : 'Prazo:'} ${dataParaTela(dataEmBrasilia(d.prazoAte))}` : 'Sem prazo para assinar',
          cor: d.vencido ? cores.perigo : cores.atencao,
          vazado: true,
        },
  ];
  return (
    <View role="list" accessibilityLabel="Linha do tempo do contrato" testID="linha-do-tempo-do-contrato" style={estilos.linhaDoTempo}>
      {passos.map((p, i) => (
        <View key={p.titulo} style={estilos.passoComLigacao}>
          {i > 0 ? <View aria-hidden style={[estilos.ligacao, { backgroundColor: cores.divisor }]} /> : null}
          <View role="listitem" style={estilos.passo}>
            <View aria-hidden style={[estilos.ponto, p.vazado ? { borderColor: p.cor, borderWidth: 2 } : { backgroundColor: p.cor }]} />
            <View style={estilos.textosDoPasso}>
              <Texto variante="rotulo">{p.titulo}</Texto>
              <Texto variante="pequeno" numerico>{p.quando}</Texto>
              {p.detalhe ? <Texto variante="pequeno">{p.detalhe}</Texto> : null}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * O contrato gerado, visto pela equipe em modal (celular ou fallback).
 */
export function FolhaDoContrato({ contratoId, titulo, alunoNome, aoFechar, aoGerarNovoLink, aoProrrogar, aoCancelar }: {
  contratoId: string;
  titulo?: string;
  alunoNome: string;
  aoFechar: () => void;
  /** Só no RESPONSAVEL pendente e com permissão: fecha esta folha e mostra o link novo. */
  aoGerarNovoLink?: () => void;
  aoProrrogar?: () => void;
  aoCancelar?: () => void;
}) {
  return (
    <Folha visivel titulo={titulo || 'Contrato'} aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular>
      <ConteudoDoContrato
        contratoId={contratoId}
        alunoNome={alunoNome}
        aoGerarNovoLink={aoGerarNovoLink}
        aoProrrogar={aoProrrogar}
        aoCancelar={aoCancelar}
        comTitulo={false}
      />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  bloco: { gap: espaco(1.5), alignItems: 'stretch' },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1.5) },
  identidade: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  linhaDoTitulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  titulo: { flexShrink: 1 },
  linhaDoTempo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', rowGap: espaco(1.5) },
  passoComLigacao: { flexDirection: 'row', alignItems: 'flex-start' },
  ligacao: { width: espaco(6), height: 2, marginTop: 7, marginHorizontal: espaco(1.5) },
  passo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  ponto: { width: 16, height: 16, borderRadius: 8 },
  textosDoPasso: { gap: 2 },
  codigo: { fontSize: 13 },
  botao: { alignSelf: 'flex-start' },
});
