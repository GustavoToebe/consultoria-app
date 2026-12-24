import { FileDown, FileX2, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { aluno as buscarAluno, consultoria, relatorioDoAluno } from '../../api/rotas';
import type { RelatorioDoAluno } from '../../api/relatorioTipos';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataParaTela } from '../../dominio/formatos';
import {
  BLOCOS_DO_RELATORIO, montarRelatorio, periodoDoRelatorio, PERIODOS_DO_RELATORIO,
  type BlocoDoRelatorio, type FotoDoRelatorio, type PeriodoDoRelatorio,
} from '../../dominio/relatorioDoAluno';
import { SEM_AUTORIZACAO } from '../../fotos/criar/FolhaCriarImagem';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoRelatorioDoAluno } from '../../pdf/pdfRelatorioDoAluno';
import { contatoDaEquipe } from '../../pdf/secoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA, LARGURA_MENU_EXPANDIDO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Esqueleto } from '../../ui/Esqueleto';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { EscolhaComDatas, type PeriodoEscolhido } from '../evolucao/SeletorDePeriodo';
import { fotosDoRelatorio } from './fotosDoRelatorio';
import { LeituraDoRelatorio } from './LeituraDoRelatorio';
import { PreviaPaginada } from './PreviaPaginada';

const SOBRE_O_RELATORIO = 'O que o aluno registrou num período, com o previsto pelos planos publicados em cada data. O PDF leva exatamente o que está na tela.';
const NA_WEB = Platform.OS === 'web';

type Modo = 'pdf' | 'leitura';

async function marcaDoRelatorio() {
  const c = await consultoria();
  return { marca: c.marca, logoDataUri: await logoComoDataUri(c.marca), contato: contatoDaEquipe(c) };
}

/** O PDF do que está na tela: as mesmas seções, com a marca da consultoria. */
const documentoDe = (r: RelatorioDoAluno, secoes: ReturnType<typeof montarRelatorio>, aluno: string, m: Awaited<ReturnType<typeof marcaDoRelatorio>>) =>
  documentoRelatorioDoAluno({ ...m, aluno, de: r.de, ate: r.ate, secoes, geradoEm: new Date(r.geradoEm) });

/**
 * Relatório único do aluno (videos-plano-unico 2B, 23/12): uma consulta alimenta a leitura, a prévia e o PDF. Gerar consulta tudo de
 * novo: quem perdeu a permissão com a tela aberta não exporta, e o PDF sai com o dado do momento. Nada é publicado nem ganha link.
 */
export function TelaDoRelatorio({ alunoId }: { alunoId: string }) {
  const { pode, temFuncionalidade } = useSessao();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const telaLarga = useWindowDimensions().width >= LARGURA_MENU_EXPANDIDO;
  const hoje = hojeEmBrasilia();
  const comPdf = temFuncionalidade('PDF');
  const disponiveis = BLOCOS_DO_RELATORIO.filter(({ id }) => (id === 'MEDIDAS' ? pode('ALUNO_SENSIVEL_LER')
    : id === 'FOTOS' ? pode('ALUNO_SENSIVEL_LER') && pode('ATUALIZACAO_LER') : true));

  const [periodo, setPeriodo] = useState<PeriodoEscolhido<PeriodoDoRelatorio>>({ escolha: '30', periodo: periodoDoRelatorio('30', hoje) });
  const [marcados, setMarcados] = useState<ReadonlySet<BlocoDoRelatorio>>(new Set(disponiveis.filter((b) => b.padrao).map((b) => b.id)));
  const [omitirVazias, setOmitirVazias] = useState(true);
  const [modoEscolhido, setModo] = useState<Modo | null>(null);
  const [gerando, setGerando] = useState(false);
  // No PC a folha cabe legível; no celular ela viraria miniatura.
  const modo: Modo = !comPdf ? 'leitura' : modoEscolhido ?? (telaLarga ? 'pdf' : 'leitura');

  const { de, ate } = periodo.periodo;
  const chave = `${alunoId}:${de ?? ''}:${ate}`;
  const aluno = useCarregar(`aluno:${alunoId}`, () => buscarAluno(alunoId));
  const relatorio = useCarregar(chave, () => relatorioDoAluno(alunoId, de, ate));
  const marca = useCarregar(comPdf ? 'marca' : null, marcaDoRelatorio);
  // Foto do aluno só sai no relatório com a autorização dele, a mesma da comparação. Marcada antes de ele retirar, deixa de valer.
  const autorizouFotos = !!aluno.dados?.usoDeImagemAutorizadoEm;
  const motivoSemFotos = autorizouFotos ? undefined : aluno.dados ? SEM_AUTORIZACAO : aluno.erro ? 'O cadastro do aluno não carregou.' : 'Conferindo a autorização do aluno…';
  const escolhidos = new Set([...marcados].filter((b) => b !== 'FOTOS' || autorizouFotos));
  const comFotos = escolhidos.has('FOTOS');
  const fotos = useCarregar(comFotos ? chave : null, () => fotosDoRelatorio(alunoId, { de, ate }));
  // Enquanto as fotos não chegam a seção fica de fora: "nenhuma foto" ainda não é verdade.
  const fotosProntas = !!fotos.dados && !fotos.dadosDeOutraChave;

  const montar = (r: RelatorioDoAluno, lista: readonly FotoDoRelatorio[] | null) => montarRelatorio(r, {
    blocos: lista ? escolhidos : new Set([...escolhidos].filter((b) => b !== 'FOTOS')), omitirVazias, unidade, hoje, fotos: lista ?? [],
  });
  const r = relatorio.dados;
  const secoes = r ? montar(r, comFotos && fotosProntas ? fotos.dados ?? [] : null) : [];
  const nome = aluno.dados?.nome ?? '';

  const marcar = (id: BlocoDoRelatorio, sim: boolean) => {
    const novo = new Set(marcados);
    if (sim) novo.add(id);
    else novo.delete(id);
    setMarcados(novo);
  };

  const gerar = async () => {
    setGerando(true);
    try {
      const [novo, quem, m] = await Promise.all([relatorioDoAluno(alunoId, de, ate), buscarAluno(alunoId), marcaDoRelatorio()]);
      relatorio.definir(novo, chave);
      aluno.definir(quem, `aluno:${alunoId}`);
      if (comFotos && !quem.usoDeImagemAutorizadoEm) {
        avisar('O PDF não foi gerado: o aluno retirou a autorização de uso das fotos.', 'perigo');
        return;
      }
      // Só depois de tudo conferido: esta é a rota que registra quem baixou.
      const lista = comFotos ? await fotosDoRelatorio(alunoId, { de, ate }, true) : null;
      if (lista) fotos.definir(lista, chave);
      await imprimir(documentoDe(novo, montar(novo, lista), quem.nome, m));
    } catch (e) {
      avisar(`O PDF não foi gerado. ${textoDoErro(e)}`, 'perigo');
      // Perdeu o acesso com a tela aberta: a prévia e as fotos são conferidas de novo, e o erro ocupa o lugar delas.
      if (e instanceof ErroApi && (e.status === 403 || e.status === 404)) relatorio.recarregar();
      if (comFotos) fotos.recarregar();
    } finally {
      setGerando(false);
    }
  };

  const semSecao = escolhidos.size === 0;
  const semConteudo = !!r && secoes.length === 0 && !(comFotos && fotos.carregando);
  const motivo = semSecao ? 'Marque ao menos uma seção.' : semConteudo ? 'Não há dado neste período.' : relatorio.erro ? 'O relatório não carregou.' : undefined;

  const opcoes = (
    <>
      <Cartao titulo="Período">
        <View style={estilos.grupo}>
          <EscolhaComDatas descricao="Período do relatório" opcoes={PERIODOS_DO_RELATORIO} periodoDe={periodoDoRelatorio} valor={periodo} aoMudar={setPeriodo} />
          {comPdf ? (
            <View style={estilos.gerar}>
              <Botao cheio rotulo={NA_WEB ? 'Gerar PDF' : 'Compartilhar PDF'} Icone={NA_WEB ? FileDown : Share2} carregando={gerando}
                desabilitado={!!motivo} motivo={motivo} aoTocar={() => void gerar()} />
              <Texto variante="pequeno">{NA_WEB ? 'Abre a impressão do navegador, para salvar ou imprimir. ' : ''}O arquivo fica com você: nada é publicado e nenhum link é criado.</Texto>
            </View>
          ) : null}
        </View>
      </Cartao>
      <Cartao key={telaLarga ? 'aberto' : 'fechado'} titulo="O que entra" resumo={`${escolhidos.size} de ${disponiveis.length} seções`} recolhivel={!telaLarga}>
        <View style={estilos.grupo}>
          <View role="group" aria-label="Seções do relatório" style={estilos.caixas}>
            {disponiveis.map((b) => {
              const impede = b.id === 'FOTOS' ? motivoSemFotos : undefined;
              return <CaixaSelecao key={b.id} rotulo={b.rotulo} marcado={escolhidos.has(b.id)} desabilitado={!!impede} ajuda={impede} aoMudar={(sim) => marcar(b.id, sim)} />;
            })}
          </View>
          <CaixaSelecao rotulo="Esconder seções vazias" marcado={omitirVazias} aoMudar={setOmitirVazias} />
        </View>
      </Cartao>
    </>
  );

  const conteudo = () => {
    if (relatorio.erro) {
      return <MensagemErro texto={textoDoErro(relatorio.erro)} erro={relatorio.erro} tentarDeNovo={relatorio.recarregar} />;
    }
    if (!r) return <Esqueleto texto="Carregando o relatório" cartoes={3} />;
    if (semSecao) return <Vazio Icone={FileX2} titulo="Nenhuma seção marcada" texto="Marque em “O que entra” o que deve aparecer no relatório." />;
    if (semConteudo) {
      return (
        <Vazio Icone={FileX2} titulo="Nada para mostrar neste período" texto={`De ${dataParaTela(r.de)} a ${dataParaTela(r.ate)} não há dado nas seções marcadas.`}
          acao={periodo.escolha === 'INICIO' ? undefined : { rotulo: 'Ver desde o início', aoTocar: () => setPeriodo({ escolha: 'INICIO', periodo: periodoDoRelatorio('INICIO', hoje) }) }} />
      );
    }
    if (modo === 'leitura') return <LeituraDoRelatorio secoes={secoes} />;
    const falha = marca.erro ?? aluno.erro;
    if (falha) return <MensagemErro texto={textoDoErro(falha)} erro={falha} tentarDeNovo={() => { marca.recarregar(); aluno.recarregar(); }} />;
    if (!marca.dados || !aluno.dados) return <Esqueleto texto="Carregando a prévia" cartoes={2} />;
    return <PreviaPaginada documento={documentoDe(r, secoes, nome, marca.dados)} rotulo={`Prévia do PDF do relatório de ${nome}. O mesmo conteúdo está em Ler na tela.`} />;
  };

  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho titulo="Relatório do aluno" descricao={SOBRE_O_RELATORIO}
        subtitulo={r && !relatorio.dadosDeOutraChave ? `${nome ? `${nome}, ` : ''}${dataParaTela(r.de)} a ${dataParaTela(r.ate)}` : nome || undefined}
        voltar={`/treinador/alunos/${alunoId}?aba=evolucao`}
        trilha={[{ rotulo: 'Alunos', href: '/treinador/alunos' }, { rotulo: nome || 'Aluno', href: `/treinador/alunos/${alunoId}?aba=evolucao` }, { rotulo: 'Relatório' }]} />
      <PrincipalComApoio rotuloDoApoio="Opções do relatório" apoioAEsquerda apoioNoTopo apoio={opcoes} testID="relatorio"
        principal={(
          <>
            <View>
              {comPdf ? <Escolha descricao="Como ver o relatório" opcoes={[{ valor: 'pdf', rotulo: 'Prévia do PDF' }, { valor: 'leitura', rotulo: 'Ler na tela' }]} valor={modo} aoMudar={setModo} /> : null}
              <View role="status">
                {relatorio.dadosDeOutraChave && relatorio.carregando ? <Texto variante="suave" style={estilos.status}>Buscando o novo período…</Texto>
                  : comFotos && fotos.carregando ? <Texto variante="suave" style={estilos.status}>Carregando as fotos…</Texto> : null}
              </View>
            </View>
            {comFotos && fotos.erro ? <MensagemErro texto={`As fotos não carregaram. ${textoDoErro(fotos.erro)}`} erro={fotos.erro} tentarDeNovo={fotos.recarregar} /> : null}
            {conteudo()}
          </>
        )} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(2) },
  gerar: { gap: espaco(1) },
  status: { marginTop: espaco(1) },
  caixas: { gap: espaco(1) },
});
