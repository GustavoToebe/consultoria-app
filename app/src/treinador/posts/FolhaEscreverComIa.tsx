import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { consumoDaEscrita, escreverPostComIa, type DadosDoPost, type PedidoDeTexto, type TextoGerado } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { contagemDePaginas, LIMITES_DO_POST, PAGINAS_MAXIMAS, textoDoConsumo } from '../../dominio/post';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const PAGINAS = Array.from({ length: PAGINAS_MAXIMAS }, (_, i) => ({ valor: i + 1, rotulo: contagemDePaginas(i + 1) }));

/**
 * Rascunho de texto escrito com IA: mostra o consumo antes, devolve uma sugestão para revisar e só muda o post em "Usar no
 * post". A `chave` fica a mesma enquanto o pedido é o mesmo e não deu certo: repetir depois de cair a internet não cobra duas vezes.
 */
export function FolhaEscreverComIa({ visivel, garantir, rascunho, aoMudar, aoFechar, aoUsar }: {
  visivel: boolean;
  /** O id do post no servidor, que é criado agora se ainda não existe. */
  garantir: () => Promise<string>;
  rascunho: DadosDoPost;
  /** Objetivo e público são do post: ficam guardados com ele. */
  aoMudar: (mudanca: Pick<Partial<DadosDoPost>, 'objetivo' | 'publico'>) => void;
  aoFechar: () => void;
  aoUsar: (texto: TextoGerado) => void;
}) {
  const consumo = useCarregar(visivel ? 'consumo' : null, () => consumoDaEscrita());
  const [ideia, setIdeia] = useState('');
  const [paginas, setPaginas] = useState<number | null>(null);
  const [tentativa, setTentativa] = useState<{ chave: string; pedido: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [pronto, setPronto] = useState<{ sugestao: TextoGerado; creditos: number } | null>(null);

  // Até a pessoa mexer, vale o número de páginas do post.
  const pedido: Omit<PedidoDeTexto, 'chave'> = {
    ideia: ideia.trim(), objetivo: rascunho.objetivo?.trim() || null, publico: rascunho.publico?.trim() || null,
    paginas: paginas ?? rascunho.documento.paginas.length,
  };
  const campos: Record<string, string> = erro ? errosPorCampo(erro) : {};
  const geral = erro && Object.keys(campos).length === 0 ? textoDoErro(erro) : null;
  const saldo = consumo.dados;
  const semCredito = !!saldo && saldo.disponivel < saldo.minimo;
  const motivo = consumo.erro ? `O ${NOME_DO_AGENTE} não está disponível agora.`
    : !saldo ? 'Conferindo os créditos.'
      : semCredito ? 'A consultoria está sem créditos neste ciclo.'
        : !pedido.ideia ? 'Conte a ideia do post primeiro.' : null;

  const escrever = async () => {
    const texto = JSON.stringify(pedido);
    const chave = tentativa?.pedido === texto ? tentativa.chave : novoUid();
    setTentativa({ chave, pedido: texto });
    setGerando(true);
    setErro(null);
    try {
      setPronto(await escreverPostComIa(await garantir(), { ...pedido, chave }));
      setTentativa(null);
      consumo.recarregar();
    } catch (e) {
      setErro(e);
    } finally {
      setGerando(false);
    }
  };

  return (
    <Folha visivel={visivel} titulo={pronto ? 'Revise o texto' : `Escrever com o ${NOME_DO_AGENTE}`} aoFechar={aoFechar} telaCheiaNoCelular
      statusDoRodape={geral ? <Alerta tom="perigo" texto={`${geral}${codigoApi(erro) === 'CREDITOS_IA_ESGOTADOS' ? '' : ' Nenhum crédito foi gasto.'}`} />
        : pronto ? <Texto variante="suave">{pronto.creditos === 1 ? 'Gastou 1 crédito.' : `Gastou ${pronto.creditos} créditos.`}</Texto> : undefined}
      rodape={pronto ? (
        <>
          <Botao rotulo="Pedir outro texto" tipo="secundario" aoTocar={() => setPronto(null)} />
          <Botao rotulo="Usar no post" aoTocar={() => { aoUsar(pronto.sugestao); setPronto(null); }} />
        </>
      ) : <Botao rotulo="Escrever texto" carregando={gerando} desabilitado={motivo !== null} motivo={motivo ?? undefined} aoTocar={() => void escrever()} />}>
      {pronto ? <TextoParaRevisar texto={pronto.sugestao} /> : (
        <View style={estilos.corpo}>
          {consumo.erro ? (
            <Alerta tom="atencao" titulo={`O ${NOME_DO_AGENTE} não está disponível agora`} texto="Você pode escrever, ajustar e baixar o post normalmente sem ele.">
              <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={consumo.recarregar} />
            </Alerta>
          ) : null}
          <Campo rotulo="Ideia do post" valor={ideia} aoMudar={setIdeia} linhas={4} maxLength={LIMITES_DO_POST.ideia} erro={campos.ideia}
            ajuda="Não escreva nome, foto, resultado ou saúde de aluno: este texto vai para a IA." />
          <Campo rotulo="Objetivo (opcional)" valor={rascunho.objetivo ?? ''} aoMudar={(objetivo) => aoMudar({ objetivo })} maxLength={LIMITES_DO_POST.curto} erro={campos.objetivo} placeholder="Ex.: divulgar vagas" />
          <Campo rotulo="Público (opcional)" valor={rascunho.publico ?? ''} aoMudar={(publico) => aoMudar({ publico })} maxLength={LIMITES_DO_POST.curto} erro={campos.publico} placeholder="Ex.: quem ainda não é aluno" />
          <EscolhaSuspensa rotulo="Número de páginas" semBusca valor={pedido.paginas} opcoes={PAGINAS} aoMudar={setPaginas} />
          {saldo ? (
            <Texto>{`${textoDoConsumo(saldo)}. A consultoria tem ${saldo.disponivel}. Se a IA falhar, nada é cobrado.`}</Texto>
          ) : null}
          <Texto variante="suave">{`O ${NOME_DO_AGENTE} escreve um rascunho para você revisar. Ele não vê dados de alunos e não escreve treino, dieta nem orientação de saúde.`}</Texto>
        </View>
      )}
    </Folha>
  );
}

function TextoParaRevisar({ texto }: { texto: TextoGerado }) {
  const { cores } = useTema();
  return (
    <View style={estilos.corpo}>
      <Texto>Usar no post troca o texto das páginas e a legenda. As cores, a letra e as imagens ficam.</Texto>
      {texto.paginas.map((p, i) => (
        <View key={i} style={[estilos.pagina, { backgroundColor: cores.superficie2 }]}>
          <Texto variante="rotulo">{`Página ${i + 1}`}</Texto>
          {p.titulo ? <Texto variante="bloco">{p.titulo}</Texto> : null}
          {p.texto ? <Texto>{p.texto}</Texto> : null}
        </View>
      ))}
      {texto.legenda ? (
        <View style={[estilos.pagina, { backgroundColor: cores.superficie2 }]}>
          <Texto variante="rotulo">Legenda</Texto>
          <Texto>{texto.legenda}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  pagina: { gap: espaco(0.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
});
