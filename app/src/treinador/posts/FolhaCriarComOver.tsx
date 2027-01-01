import { Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { consumoDaEscrita, type DadosDoPost, type DocumentoDoPost, type PedidoDePost } from '../../api/posts';
import type { ForcaDoOver } from '../../api/tipos';
import { FORCAS_DO_OVER, NOME_DO_AGENTE, semCreditoNaForca } from '../../dominio/agente';
import { FORMATOS_DA_ARTE } from '../../dominio/arte';
import { ideiaDasRespostas, PAGINAS_DO_CARROSSEL, PERGUNTAS_SEM_IDEIA, temTexto } from '../../dominio/geracaoDoPost';
import { LIMITES_DO_POST, NOMES_DO_FORMATO, PAGINAS_MAXIMAS, PROPORCAO_DO_FORMATO, textosDoConsumo, type MarcaDoPost } from '../../dominio/post';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { codigoApi, focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { LinhaDosCreditos } from '../agente/LinhaDosCreditos';
import { EscolhaDoEstilo } from './EscolhaDoEstilo';

const PAGINAS = Array.from({ length: PAGINAS_MAXIMAS }, (_, i) => ({ valor: i + 1, rotulo: String(i + 1) }));
const SEM_RESPOSTAS: readonly (string | null)[] = PERGUNTAS_SEM_IDEIA.map(() => null);
const NA_TELA = ['ideia', 'objetivo', 'publico'];

export type PedidoDaFolha = Omit<PedidoDePost, 'versao'>;

/**
 * Do tema ao carrossel num passo só: ideia, páginas, força, aparência, o gasto previsto e Gerar. Formato, estilo, objetivo e público são do post e
 * ficam nele mesmo sem gerar. A `chave` fica a mesma enquanto o pedido é o mesmo e não deu certo: repetir depois de cair a
 * internet não cobra duas vezes.
 */
export function FolhaCriarComOver({ visivel, ideiaInicial = '', rascunho, marca, bloqueio, baixar, aoMudar, aoMudarDocumento, aoGerar, aoFechar }: {
  visivel: boolean;
  /** O tema de hoje que a pessoa escolheu na lista; ela pode mudar tudo. */
  ideiaInicial?: string;
  rascunho: DadosDoPost;
  marca: MarcaDoPost;
  /** Por que não dá para pedir agora, vindo do editor (a imagem ainda está subindo); `null` libera. */
  bloqueio: string | null;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Pick<Partial<DadosDoPost>, 'objetivo' | 'publico'>) => void;
  aoMudarDocumento: (mudanca: Partial<DocumentoDoPost>) => void;
  /** Salva o que falta e pede; o erro que se resolve aqui volta como exceção. */
  aoGerar: (pedido: PedidoDaFolha) => Promise<void>;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { documento } = rascunho;
  const [ideia, setIdeia] = useState(() => ideiaInicial.slice(0, LIMITES_DO_POST.ideia));
  const [respostas, setRespostas] = useState(SEM_RESPOSTAS);
  const [escolhidas, setEscolhidas] = useState<number | null>(null);
  const [detalhes, setDetalhes] = useState(false);
  // Nula = a da consultoria. A escolhida aqui vale só para este post.
  const [forca, setForca] = useState<ForcaDoOver | null>(null);
  const [tentativa, setTentativa] = useState<{ chave: string; pedido: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campoDaIdeia = useRef<TextInput>(null);
  const campoDoObjetivo = useRef<TextInput>(null);
  const campoDoPublico = useRef<TextInput>(null);

  // Depois de desenhar: o campo com erro pode estar na seção que acabou de abrir.
  useEffect(() => {
    if (erro) focarPrimeiroComErro(separarErros(erro, NA_TELA).campos, [['ideia', campoDaIdeia], ['objetivo', campoDoObjetivo], ['publico', campoDoPublico]]);
  }, [erro]);

  // Até a pessoa mexer, vale o tamanho do carrossel que já está no post.
  const paginas = escolhidas ?? (documento.paginas.length > 1 ? documento.paginas.length : PAGINAS_DO_CARROSSEL);
  const consumo = useCarregar(visivel ? `consumo-${paginas}-${forca ?? ''}` : null, () => consumoDaEscrita(paginas, forca ?? undefined));
  const pedido = { ideia: ideia.trim(), objetivo: rascunho.objetivo?.trim() || null, publico: rascunho.publico?.trim() || null, paginas, ...(forca && { forca }) };
  const { campos, geral } = erro ? separarErros(erro, NA_TELA) : { campos: {} as Record<string, string>, geral: null };
  // Enquanto a conta da força (ou das páginas) nova não chega, a faixa anterior não vale.
  const saldo = consumo.dadosDeOutraChave ? undefined : consumo.dados;
  const semCredito = !!saldo && saldo.disponivel < saldo.minimo;
  const faltaDaForca = semCredito ? semCreditoNaForca(saldo.forca) : null;
  const motivo = consumo.erro ? `O ${NOME_DO_AGENTE} não está disponível agora.`
    : !saldo ? 'Conferindo os créditos.'
      : semCredito ? faltaDaForca ?? `Faltam créditos. Peça menos páginas ou escreva sem o ${NOME_DO_AGENTE}.`
        : bloqueio ?? (pedido.ideia ? null : 'Conte a ideia do post primeiro.');

  // As respostas escrevem no próprio campo; quem mexe no texto fica com o dele, e as perguntas saem da frente.
  const montada = ideiaDasRespostas(respostas);
  const responder = (i: number, resposta: string | null) => {
    const novas = respostas.map((r, x) => (x === i ? resposta : r));
    setRespostas(novas);
    setIdeia(ideiaDasRespostas(novas));
  };

  const gerar = async () => {
    const texto = JSON.stringify(pedido);
    const chave = tentativa?.pedido === texto ? tentativa.chave : novoUid();
    setTentativa({ chave, pedido: texto });
    setGerando(true);
    setErro(null);
    try {
      await aoGerar({ ...pedido, chave });
      setTentativa(null);
    } catch (e) {
      setErro(e);
      const { campos: comErro } = separarErros(e, NA_TELA);
      if (comErro.objetivo || comErro.publico) setDetalhes(true);
      if (codigoApi(e)?.startsWith('CREDITOS_IA_')) consumo.recarregar();
    } finally {
      setGerando(false);
    }
  };

  const textos = saldo ? textosDoConsumo(saldo) : null;
  const creditos = !textos || consumo.erro ? null : <LinhaDosCreditos principal={textos.previsto} detalhe={textos.saldo} />;

  return (
    <Folha visivel={visivel} titulo={`Criar com o ${NOME_DO_AGENTE}`} largura={LARGURA_FOLHA_LARGA} aoFechar={aoFechar} telaCheiaNoCelular
      statusDoRodape={geral ? <Alerta tom="perigo" texto={geral} /> : creditos}
      rodape={<Botao rotulo="Gerar" rotuloAcessivel="Gerar post" Icone={Sparkles} carregando={gerando} desabilitado={motivo !== null} motivo={motivo ?? undefined} aoTocar={() => void gerar()} />}>
      <View style={estilos.corpo}>
        {consumo.erro ? (
          <Alerta tom="atencao" titulo={`O ${NOME_DO_AGENTE} não está disponível agora`} texto="Você pode escrever, ajustar e baixar o post normalmente sem ele.">
            <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={consumo.recarregar} />
          </Alerta>
        ) : null}
        {temTexto(rascunho) ? <Alerta tom="atencao" texto="Este post já tem texto. Gerar troca as páginas, a legenda e as hashtags; a aparência fica." /> : null}
        <View style={estilos.grupo}>
          <Campo ref={campoDaIdeia} rotulo="Tema ou ideia" valor={ideia} aoMudar={setIdeia} linhas={4} maxLength={LIMITES_DO_POST.ideia} erro={campos.ideia}
            ajuda="Não escreva nome, foto, resultado ou saúde de aluno: este texto vai para a IA." />
          {!ideia.trim() || ideia === montada ? (
            <SecaoRecolhivel titulo="Sem ideia?" resumo="Responda até 3 perguntas. Não gasta créditos.">
              <View style={estilos.perguntas}>
                {PERGUNTAS_SEM_IDEIA.map(({ pergunta, opcoes }, i) => (
                  <Escolha<string | null> key={pergunta} chips limpavel rotulo={pergunta} valor={respostas[i]} aoMudar={(r) => responder(i, r)}
                    opcoes={opcoes.map((o) => ({ valor: o, rotulo: o }))} />
                ))}
              </View>
            </SecaoRecolhivel>
          ) : null}
        </View>
        <View style={estilos.paginas}>
          <Texto variante="rotulo" cor={cores.texto} aria-hidden style={estilos.rotuloDasPaginas}>Páginas</Texto>
          <EscolhaSuspensa rotulo="Páginas" rotuloFora semBusca valor={paginas} opcoes={PAGINAS} aoMudar={setEscolhidas} style={estilos.numeroDePaginas} />
        </View>
        {consumo.dados ? (
          <View style={estilos.forca}>
            <Escolha rotulo="Força" distribuida="larguraToda" valor={forca ?? consumo.dados.forca} aoMudar={setForca} opcoes={FORCAS_DO_OVER.map((f) => ({ valor: f.valor, rotulo: f.rotulo }))} />
            <Texto variante="pequeno">Muda só neste post.</Texto>
          </View>
        ) : null}
        <Escolha rotulo="Formato" distribuida="larguraToda" valor={documento.formato} aoMudar={(formato) => aoMudarDocumento({ formato })}
          opcoes={FORMATOS_DA_ARTE.map((f) => ({ valor: f, rotulo: `${NOMES_DO_FORMATO[f]} ${PROPORCAO_DO_FORMATO[f]}` }))} />
        <EscolhaDoEstilo documento={documento} indice={0} marca={marca} baixar={baixar} aoMudar={aoMudarDocumento} />
        <SecaoRecolhivel titulo="Objetivo e público" resumo="Opcional" aberta={detalhes} aoMudar={setDetalhes}>
          <View style={estilos.grupo}>
            <Campo ref={campoDoObjetivo} rotulo="Objetivo (opcional)" valor={rascunho.objetivo ?? ''} aoMudar={(objetivo) => aoMudar({ objetivo })} maxLength={LIMITES_DO_POST.curto} erro={campos.objetivo} placeholder="Ex.: divulgar vagas" />
            <Campo ref={campoDoPublico} rotulo="Público (opcional)" valor={rascunho.publico ?? ''} aoMudar={(publico) => aoMudar({ publico })} maxLength={LIMITES_DO_POST.curto} erro={campos.publico} placeholder="Ex.: quem ainda não é aluno" />
          </View>
        </SecaoRecolhivel>
        <Texto variante="suave">{`O ${NOME_DO_AGENTE} escreve conteúdo geral de treino e alimentação. Não escreve prescrição, dose nem promessa de resultado, e não vê dados de alunos. Você confere tudo antes de baixar.`}</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1.5) },
  perguntas: { gap: espaco(2) },
  forca: { gap: espaco(0.5) },
  paginas: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  rotuloDasPaginas: { flex: 1, minWidth: 0 },
  numeroDePaginas: { width: 88, flexGrow: 0 },
});
