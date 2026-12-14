import { FileText, PenLine } from 'lucide-react-native';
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
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PreviaFolhaDocumento } from '../../ui/editor/EditorDocumentoRico';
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
  aoCarregarTitulo?: (titulo: string) => void;
}

/**
 * Detalhe completo de um contrato da equipe: metadados, evidências jurídicas, ações e documento/PDF embutido
 * (`<VisualizadorPdf>` quando `origem === 'PDF'` e `paginasPdf > 0`, ou `<PreviaFolhaDocumento>` quando `origem === 'MODELO'`).
 * Usado tanto na coluna de detalhe do mestre-detalhe (`CartaoContratos` em telas largas) quanto no modal (`FolhaDoContrato`).
 */
export function ConteudoDoContrato({
  contratoId, alunoNome, geracao = 0, aoGerarNovoLink, aoProrrogar, aoCancelar,
}: ConteudoDoContratoProps) {
  const carga = useCarregar(`contrato-da-equipe:${contratoId}:${geracao}`, () => obterContrato(contratoId));
  const comprovante = useComprovanteDaEquipe(alunoNome);
  const { offline, marca } = useSessao();
  const pdf = useAbrirPdf(() => baixarArquivoDoContrato(contratoId));
  const d = carga.dados;
  const selo = d ? seloDoContrato(d) : null;
  const a = d?.situacao === 'ASSINADO' ? d.assinatura : null;
  const temAcoesBarra = !!(aoProrrogar || aoCancelar || (d?.situacao === 'PENDENTE' && aoGerarNovoLink) || a);

  return (
    <View style={estilos.corpo}>
      {carga.erro && !d ? (
        <MensagemErro texto={erroDeConexao(carga.erro) ? 'Confira a internet e tente de novo.' : textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
      ) : null}
      {!d && !carga.erro ? <Esqueleto texto="Carregando o contrato" cartoes={2} /> : null}
      {d && selo ? (
        <>
          <ListaDeDados>
            <LinhaDeDado rotulo="Situação" valor={selo.texto} conteudo={<Selo texto={selo.texto} tipo={selo.tipo} />} />
            <LinhaDeDado rotulo="Quem assina" valor={d.signatario === 'RESPONSAVEL' ? 'Responsável, pelo link' : 'Aluno, no app'}
              nota={d.grupoId ? 'O aluno e o responsável assinam (de 16 a 17 anos): cada um tem o seu contrato.' : undefined} />
            {d.situacao === 'PENDENTE' && d.link ? (
              <LinhaDeDado rotulo="Link do responsável" valor={`Válido até ${dataParaTela(dataEmBrasilia(d.link.expiraEm))}`} numerico
                acoes={aoGerarNovoLink ? <Botao rotulo="Gerar novo link" rotuloAcessivel="Gerar novo link do responsável" tipo="secundario" tamanho="pequeno" aoTocar={aoGerarNovoLink} /> : undefined} />
            ) : null}
            <LinhaDeDado rotulo="Gerado em" valor={instante(d.geradoEm)} numerico nota={d.geradoPorNome ? `por ${d.geradoPorNome}` : undefined} />
            {d.prazoAte ? <LinhaDeDado rotulo="Prazo para assinar" valor={dataParaTela(dataEmBrasilia(d.prazoAte))} numerico /> : null}
            {d.canceladoEm ? <LinhaDeDado rotulo="Cancelado em" valor={instante(d.canceladoEm)} numerico /> : null}
            {d.canceladoEm ? <LinhaDeDado rotulo="Motivo" valor={d.motivoCancelamento} /> : null}
          </ListaDeDados>

          {temAcoesBarra ? (
            <View style={estilos.barraAcoes}>
              {a ? (
                <Botao rotulo="Baixar comprovante" tipo="secundario" carregando={comprovante.baixando} desabilitado={!comprovante.pronto}
                  motivo="Aguarde a marca da consultoria carregar." aoTocar={() => comprovante.baixar(d)} />
              ) : null}
              {d.situacao === 'PENDENTE' && aoProrrogar ? (
                <Botao rotulo="Prorrogar prazo" tipo="secundario" aoTocar={aoProrrogar} />
              ) : null}
              {d.situacao === 'PENDENTE' && aoGerarNovoLink && !d.link ? (
                <Botao rotulo="Gerar novo link do responsável" tipo="secundario" aoTocar={aoGerarNovoLink} />
              ) : null}
              {d.situacao === 'PENDENTE' && aoCancelar ? (
                <Botao rotulo="Cancelar contrato" tipo="perigoTexto" aoTocar={aoCancelar} />
              ) : null}
            </View>
          ) : null}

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

          {d.origem === 'PDF' ? (
            <View style={estilos.bloco}>
              <Texto variante="bloco" nivel={3}>Documento</Texto>
              {d.paginasPdf && d.paginasPdf > 0 ? (
                <VisualizadorPdf
                  key={`${d.id}:${d.sha256}`}
                  totalPaginas={d.paginasPdf}
                  carregarPagina={(pagina) => baixarPaginaDoContrato(d.id, pagina)}
                  aoBaixarPdf={pdf.abrir}
                  semInternet={offline}
                  baixandoPdf={pdf.abrindo}
                  titulo={d.titulo}
                />
              ) : (
                <>
                  <ListaComIcones itens={[
                    { icone: FileText, texto: 'O contrato é o PDF enviado pela equipe.' },
                    { icone: PenLine, texto: 'O aluno abre o mesmo arquivo para assinar.' },
                  ]} />
                  <Botao rotulo={ROTULO_DO_PDF} tipo="secundario" carregando={pdf.abrindo} desabilitado={offline}
                    motivo="Sem internet: conecte-se para abrir o PDF." style={estilos.botao} aoTocar={pdf.abrir} />
                </>
              )}
            </View>
          ) : (
            <View style={estilos.bloco}>
              <Texto variante="bloco" nivel={3}>Texto do contrato</Texto>
              <PreviaFolhaDocumento conteudo={d.texto ?? ''} formato={d.formato} titulo={d.titulo} consultoriaNome={marca?.nome} selecionavel permitirLinks={false} />
            </View>
          )}
        </>
      ) : null}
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
      />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  bloco: { gap: espaco(1.5), alignItems: 'stretch' },
  barraAcoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  codigo: { fontSize: 13 },
  botao: { alignSelf: 'flex-start' },
});
