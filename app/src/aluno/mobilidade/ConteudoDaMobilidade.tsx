import { router, type Href } from 'expo-router';
import { FileDown } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { dataCurta } from '../../dominio/formatos';
import { normalizarMobilidade } from '../../dominio/mobilidade';
import { colunasMedidas, numeroDeColunasMedidas } from '../../dominio/colunasMedidas';
import { contagemDoDia, dataInicialDaMobilidade } from '../../dominio/mobilidadeFeita';
import { alturaDoBloco, type PassoDaMobilidade } from '../../dominio/mobilidadePassoAPasso';
import { colunasDaGradeDoAluno } from '../../dominio/telaLargaDoAluno';
import { tituloDoPlano } from '../../dominio/tituloDoPlano';
import { useAluno } from '../../offline/AlunoProvider';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoMobilidade } from '../../pdf/pdfMobilidade';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { BotaoMarcar } from '../../ui/BotaoMarcar';
import { Cartao } from '../../ui/Cartao';
import { ColunasLivres } from '../../ui/ColunasLivres';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { NoPlano } from '../../ui/NoPlano';
import { Texto } from '../../ui/Texto';
import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade, type SecaoDaMobilidade } from '../PecasDaMobilidade';
import { useContatoDoPdf } from '../useContatoDoPdf';
import { CartaoDoDia } from './CartaoDoDia';
import { PassoAPasso } from './PassoAPasso';
import { useBlocosRecolhidos } from './useBlocosRecolhidos';
import { useMobilidadeDoDia, type VersaoDaMobilidade } from './useMobilidadeDoDia';
import { useOrientacoesDaVersao } from './useOrientacoesDaVersao';
import { useTreinoDeHoje } from './useTreinoDeHoje';
import { VideoDaMobilidade } from './VideoDaMobilidade';

const VAO = espaco(2);
/** Alturas aproximadas do cartão do dia e das orientações fechadas (com o começo do texto), para repartir as colunas do computador. */
const ALTURA_DO_DIA = 216;
const ALTURA_DAS_ORIENTACOES = 116;
/** Diferença aceita entre o fim das colunas para usar uma a mais. */
const SOBRA_ACEITA = 120;

/**
 * A mobilidade de uma versão: o dia, as orientações, os blocos e o PDF, em `/aluno/mobilidade` e, no computador, na aba
 * Treino (`noTreino`: lá o botão cheio da tela é o do treino). As colunas saem da largura medida. Sem poder marcar (plano
 * antigo, pasta concluída, fora do período, recurso fora do plano) é só consulta: sem caixas e sem passo a passo.
 */
export function ConteudoDaMobilidade({ versao, noTreino = false }: { versao: VersaoDaMobilidade; noTreino?: boolean }) {
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const contato = useContatoDoPdf();
  const { pacote } = useAluno();
  const { hoje, datas, podeMarcar, motivo, feitosEm, marcar } = useMobilidadeDoDia(versao);
  const treinoDeHoje = useTreinoDeHoje();
  const orientacoes = useOrientacoesDaVersao(versao.id, !!versao.conteudo.orientacoes?.trim());
  const [gerando, setGerando] = useState(false);
  const [largura, setLargura] = useState(0);
  const [dataEscolhida, setDataEscolhida] = useState<string | null>(null);
  // O dia do passo a passo é o que estava aberto ao começar: virar a meia-noite no meio não troca o dia que se marca.
  const [passo, setPasso] = useState<{ data: string; inicio?: string } | null>(null);
  const [video, setVideo] = useState<{ url: string; nome: string } | null>(null);
  const marcandoTodos = useRef(false);

  const c = versao.conteudo;
  const data = dataEscolhida && datas.includes(dataEscolhida) ? dataEscolhida : dataInicialDaMobilidade(datas, hoje);
  const feitos = podeMarcar && data ? feitosEm(data) : undefined;
  const comAlgoFeito = (d: string) => feitosEm(d).size > 0;
  const chave = `${versao.id}|${data}`;
  // Em colunas, o dia, as orientações e os blocos se repartem para acabar perto um do outro, e o bloco já concluído pesa uma
  // linha. Da primeira marca nesta tela em diante a repartição congela: nenhum bloco troca de coluna ao ser concluído.
  const prontosAgora = c.secoes.filter((s) => feitos && s.itens.length > 0 && s.itens.every((i) => feitos.has(i.uid))).map((s) => s.uid);
  const [congelados, setCongelados] = useState<{ chave: string; uids: readonly string[] } | null>(null);
  const prontos = congelados?.chave === chave ? congelados.uids : prontosAgora;
  const marcarAqui = (item: PassoOuItem, dia: string, feito: boolean) => {
    if (congelados?.chave !== chave) setCongelados({ chave, uids: prontosAgora });
    return marcar(item, dia, feito);
  };
  const pecas: readonly (SecaoDaMobilidade | 'dia' | 'orientacoes')[] = ['dia', ...(c.orientacoes?.trim() ? ['orientacoes' as const] : []), ...c.secoes];
  const alturas = pecas.map((p) => (p === 'dia' ? ALTURA_DO_DIA : p === 'orientacoes' ? ALTURA_DAS_ORIENTACOES : alturaDoBloco(p.itens, prontos.includes(p.uid))));
  // Os pendentes seguem a ordem do treinador de cima para baixo; o concluído só fecha a coluna.
  const regras = pecas.map((p) => (p === 'dia' ? { coluna: 0 } : p === 'orientacoes' || prontos.includes(p.uid) ? undefined : { emOrdem: true }));
  const cabem = Math.min(pecas.length, colunasDaGradeDoAluno(largura, pecas.length, VAO));
  const colunas = numeroDeColunasMedidas(alturas, cabem, Math.min(2, cabem), VAO, regras, SOBRA_ACEITA);
  const blocos = useBlocosRecolhidos(chave, colunas === 1);

  const marcarTodos = async (secao: SecaoDaMobilidade) => {
    if (!data || !feitos || marcandoTodos.current) return;
    marcandoTodos.current = true;
    const marcados: PassoOuItem[] = [];
    const faltam = secao.itens.filter((i) => !feitos.has(i.uid));
    for (const item of faltam) {
      const alvo = { uid: item.uid, secaoUid: secao.uid };
      // Antes da última marca, como no toque num item só: o bloco não recolhe e reabre no meio.
      if (item === faltam.at(-1)) blocos.concluiu(secao.uid);
      if (!await marcarAqui(alvo, data, true)) break;
      marcados.push(alvo);
    }
    marcandoTodos.current = false;
    if (!marcados.length) return;
    // Só o que este toque marcou volta, no dia em que ele foi dado, mesmo que o aluno já esteja vendo outro.
    avisar(marcados.length === 1 ? '1 item marcado.' : `${marcados.length} itens marcados.`, 'sucesso', {
      rotulo: 'Desfazer',
      aoTocar: () => void (async () => { for (const alvo of marcados) await marcar(alvo, data, false); })(),
    });
  };

  const pdf = async () => {
    if (!pacote) return;
    setGerando(true);
    try {
      const marca = pacote.pacote.marca;
      await imprimir(
        documentoMobilidade({
          marca,
          logoDataUri: await logoComoDataUri(marca),
          aluno: pacote.pacote.aluno.nome,
          titulo: versao.titulo,
          versao: versao.numero,
          conteudo: normalizarMobilidade(c),
          rodapePdf: null,
          emitidoEm: new Date(),
          contato,
        }),
      );
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGerando(false);
    }
  };
  const sairPara = (href: Href) => {
    setPasso(null);
    depoisDeFecharAsFolhas(() => router.navigate(href));
  };

  const bloco = (secao: SecaoDaMobilidade) => (
    <View ref={blocos.guardar(secao.uid)} collapsable={false} testID={`mobilidade-bloco-${secao.uid}`}>
      <CartaoDaSecaoDaMobilidade
        secao={secao}
        aoVerVideo={(url, nome) => setVideo({ url, nome })}
        feitos={feitos}
        aberto={blocos.aberto(secao.uid)}
        aoAlternar={feitos ? () => blocos.alternar(secao.uid) : undefined}
        aoAbrirItem={feitos && data ? (item) => setPasso({ data, inicio: item.uid }) : undefined}
        aoMarcarTodos={feitos ? () => void marcarTodos(secao) : undefined}
        marcar={feitos && data ? (item, completaOBloco) => {
          const feito = feitos.has(item.uid);
          return (
            <BotaoMarcar compacto feito={feito} agora={feito} ultimaDoExercicio={completaOBloco}
              rotulo={`${item.nome}: ${feito ? 'feito' : 'não feito'} em ${data === hoje ? 'hoje' : dataCurta(data)}`}
              aoTocar={() => {
                if (completaOBloco) blocos.concluiu(secao.uid);
                void marcarAqui({ uid: item.uid, secaoUid: secao.uid }, data, !feito);
              }} />
          );
        } : undefined}
      />
    </View>
  );
  const nomeDoPlano = tituloDoPlano(versao.titulo, 'mobilidade', pacote?.pacote.aluno.nome);
  const periodo = versao.inicio && versao.fim ? `${dataCurta(versao.inicio)} a ${dataCurta(versao.fim)}` : undefined;
  const topo = feitos && data ? (
    <CartaoDoDia datas={datas} hoje={hoje} data={data} contagem={contagemDoDia(c, feitos)} comAlgoFeito={comAlgoFeito}
      aoAbrirDia={setDataEscolhida} aoComecar={() => setPasso({ data })} secundario={noTreino} />
  ) : <Cartao titulo={nomeDoPlano} descricao={periodo}><Texto>{motivo}</Texto></Cartao>;

  return (
    <View style={estilos.pilha} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <ColunasLivres itens={pecas} chave={(p) => (typeof p === 'string' ? p : p.uid)} coluna={colunasMedidas(alturas, colunas, VAO, regras)} colunas={colunas} vao={VAO}>
        {(p) => (p === 'dia' ? topo : p === 'orientacoes'
          ? <CartaoDasOrientacoesDaMobilidade texto={c.orientacoes ?? ''} aberta={orientacoes.abertas} aoAlternar={orientacoes.alternar} />
          : bloco(p))}
      </ColunasLivres>
      <View style={estilos.fim}>
        {feitos ? <Texto variante="suave" numerico>{[nomeDoPlano, periodo].filter(Boolean).join(' · ')}</Texto> : null}
        <NoPlano funcionalidade="PDF"><Botao rotulo="Baixar PDF da mobilidade" tipo="secundario" cheio={!noTreino && width < LARGURA_MENU_LATERAL} Icone={FileDown} carregando={gerando} aoTocar={() => void pdf()} /></NoPlano>
      </View>
      {video ? <Folha visivel titulo={video.nome} aoFechar={() => setVideo(null)}><VideoDaMobilidade url={video.url} nome={video.nome} /></Folha> : null}
      {passo && podeMarcar ? (
        <PassoAPasso conteudo={c} data={passo.data} inicio={passo.inicio} hoje={hoje} datas={datas} feitos={feitosEm(passo.data)} comAlgoFeito={comAlgoFeito}
          marcar={(item: PassoDaMobilidade, feito) => marcarAqui(item, passo.data, feito)}
          temTreino={!!treinoDeHoje} aoSair={() => sairPara(treinoDeHoje ?? '/aluno')} aoFechar={() => setPasso(null)} />
      ) : null}
    </View>
  );
}

type PassoOuItem = Pick<PassoDaMobilidade, 'uid' | 'secaoUid'>;

const estilos = StyleSheet.create({
  pilha: { gap: VAO },
  fim: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: VAO, rowGap: espaco(1) },
});
