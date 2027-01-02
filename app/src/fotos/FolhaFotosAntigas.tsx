import { Image } from 'expo-image';
import { CalendarDays, Check, CircleAlert, Clock, Eye, Images, MapPin, TrendingUp, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { escolherArquivosDeFoto, escolherFotos, FotoRecusada, prepararArquivosDeFoto, type FotoPronta, type FotosEscolhidas } from '../aluno/atualizacao/fotos/prepararFoto';
import { enviarFotoAntiga } from '../api/rotas';
import type { RegistroPeso } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { erroDoPeso, pesoDoDia } from '../dominio/blocosDeFotos';
import {
  COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, dataDaFotoParaCampo, dataSugeridaDaFoto, errosDaFotoAntiga, FORMATOS_DAS_FOTOS_ANTIGAS,
  LIMITE_DAS_FOTOS_ANTIGAS, MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ,
  perguntaDeSairSemEnviar, POSICOES_AO_ADICIONAR, resumoDoEnvioDasFotosAntigas, rotuloDoEnvio, type PosicaoDaFotoAntiga,
} from '../dominio/fotosAntigas';
import { dataDaTela } from '../dominio/formatos';
import { novoUid } from '../dominio/uid';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL, RAIO } from '../tema/tokens';
import { AreaDeEnvio, type ErroDoEnvio } from '../ui/AreaDeEnvio';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoData } from '../ui/Campos';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { AdicionarMais, GradeDeEnvio } from '../ui/GradeDeEnvio';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { CampoPesoDoDia, gravarPesoDoDia } from './PesoDoDia';

type Situacao = 'aguardando' | 'enviando' | 'enviada' | 'erro';

interface Item {
  id: string;
  grupo: string;
  foto: FotoPronta;
  posicao: PosicaoDaFotoAntiga | null;
  situacao: Situacao;
  erro: string | null;
}

/** As fotos de um mesmo dia: a data e o peso são do grupo, não de cada foto. */
interface Grupo {
  id: string;
  data: string;
  /** De onde veio a data sugerida; some quando a pessoa a muda. */
  origem: 'foto' | 'arquivo' | null;
  /** `undefined` = ninguém mexeu: vale o peso que já existe no dia. */
  peso: number | null | undefined;
  pesoValido: boolean;
  erroDoPeso: string | null;
}

const ICONES = [CalendarDays, MapPin, TrendingUp, Eye] as const;
const LIMITES = { lerDataOriginal: true };
const MOTIVO_DO_MAXIMO = `No máximo ${MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ} fotos por vez.`;
const DICA_DA_ORIGEM = { foto: 'Data lida da foto.', arquivo: 'Data do arquivo: confira.' } as const;
const SITUACAO = {
  aguardando: { texto: 'Aguardando envio', Icone: Clock, cor: 'textoSuave' },
  enviando: { texto: 'Enviando…', Icone: null, cor: 'textoSuave' },
  enviada: { texto: 'Enviada', Icone: Check, cor: 'sucesso' },
  erro: { texto: 'Não enviada', Icone: CircleAlert, cor: 'perigo' },
} as const satisfies Record<Situacao, unknown>;

/**
 * Adicionar fotos antigas do aluno (migração de outra plataforma; `FOTO_HISTORICA_ALTERAR`, quem abre confere). Várias de uma vez,
 * da galeria ou soltas na janela, agrupadas pelo dia em que foram tiradas (lido do original aqui no aparelho; o que sobe é
 * um JPEG novo, sem EXIF nem local). Cada grupo tem uma data e um peso opcional; cada foto, a posição. O envio sobe uma por
 * vez: a que falha fica na lista com o motivo e as que entraram não sobem de novo. Nada da foto, da data ou do peso vai a log.
 * `aoEnviar` roda quando algo entrou (o cartão recarrega a linha do tempo e, com `peso`, o peso).
 */
export function FolhaFotosAntigas({ alunoId, pesos, podeInformarPeso, aoFechar, aoEnviar }: {
  alunoId: string;
  pesos: readonly RegistroPeso[];
  podeInformarPeso: boolean;
  aoFechar: () => void;
  aoEnviar: (mudou: { peso: boolean }) => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const emDuas = width >= LARGURA_MENU_LATERAL;
  const [itens, setItens] = useState<Item[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [erros, setErros] = useState<ErroDoEnvio[]>([]);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const campos = useRef(new Map<string, { focus: () => void }>());
  const aguardando = itens.filter((i) => i.situacao !== 'enviada');
  const { fechar, aviso } = useFecharComAviso(true, aguardando.length > 0, aoFechar, perguntaDeSairSemEnviar(aguardando.length));
  const ocupado = lendo || enviando;
  const vagas = MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ - aguardando.length;

  const mudar = (id: string, parcial: Partial<Item>) => setItens((atual) => atual.map((i) => (i.id === id ? { ...i, ...parcial } : i)));
  const mudarGrupo = (id: string, parcial: Partial<Grupo>) => setGrupos((atual) => atual.map((g) => (g.id === id ? { ...g, ...parcial } : g)));
  const tirar = (item: Item) => {
    if (Platform.OS !== 'web') void apagarTemporaria(item.foto.uri);
    setItens((atual) => atual.filter((i) => i.id !== item.id));
  };
  const registrarCampo = (chave: string) => (campo: { focus: () => void } | null) => {
    if (campo) campos.current.set(chave, campo); else campos.current.delete(chave);
  };

  const receber = async (buscar: () => Promise<FotosEscolhidas>) => {
    setErros([]);
    setLendo(true);
    try {
      const { fotos, recusadas } = await buscar();
      setErros(recusadas ?? []);
      const novos: Grupo[] = [];
      const doGrupo = fotos.map((foto) => {
        const lida = dataDaFotoParaCampo(foto.tiradaEm);
        const data = lida || dataSugeridaDaFoto(foto.ultimaModificacao);
        const existente = [...grupos, ...novos].find((g) => g.data === data);
        if (existente) return existente.id;
        const grupo: Grupo = { id: novoUid(), data, origem: lida ? 'foto' : data ? 'arquivo' : null, peso: undefined, pesoValido: true, erroDoPeso: null };
        novos.push(grupo);
        return grupo.id;
      });
      setGrupos((atual) => [...atual, ...novos]);
      setItens((atual) => [...atual, ...fotos.map((foto, i): Item => ({ id: novoUid(), grupo: doGrupo[i], foto, posicao: null, situacao: 'aguardando', erro: null }))]);
    } catch (erro) {
      setErros([{ motivo: erro instanceof FotoRecusada ? erro.message : textoDoErro(erro) }]);
    } finally {
      setLendo(false);
    }
  };
  /** Web, clicando ou soltando: o mesmo caminho, com o nome de cada arquivo que não entrar. */
  const receberArquivos = (arquivos: File[]) => void receber(async () => {
    const r = await prepararArquivosDeFoto(arquivos.slice(0, vagas), LIMITES);
    return arquivos.length > vagas ? { ...r, recusadas: [{ nome: null, motivo: `${vagas === 1 ? 'Só 1 coube' : `Só ${vagas} couberam`}: ${MOTIVO_DO_MAXIMO.toLowerCase()}` }, ...(r.recusadas ?? [])] } : r;
  });
  const escolher = () => {
    if (Platform.OS === 'web') {
      setErros([]);
      void escolherArquivosDeFoto().then((arquivos) => { if (arquivos.length) receberArquivos(arquivos); },
        (e: unknown) => setErros([{ motivo: e instanceof FotoRecusada ? e.message : textoDoErro(e) }]));
    }
    else void receber(() => escolherFotos('galeria', vagas, LIMITES));
  };

  /** Só na tela: grupos vazios (as fotos saíram) somem. */
  const naTela = grupos.filter((g) => itens.some((i) => i.grupo === g.id));
  const separar = (item: Item) => {
    const grupo: Grupo = { id: novoUid(), data: '', origem: null, peso: undefined, pesoValido: true, erroDoPeso: null };
    setGrupos((atual) => [...atual, grupo]);
    mudar(item.id, { grupo: grupo.id });
  };
  const usarEmTodas = (grupo: Grupo) => setItens((atual) => atual.map((i) => (i.situacao === 'enviada' ? i : { ...i, grupo: grupo.id })));
  /** Dois grupos com a mesma data são o mesmo dia: o peso é o do primeiro. */
  const donoDoDia = (g: Grupo) => naTela.find((x) => x.data === g.data) === g || !dataDaTela(g.data);
  const pesoDoGrupo = (g: Grupo) => {
    const { registro, soLeitura } = pesoDoDia(pesos, dataDaTela(g.data) ?? null);
    const valor = g.peso === undefined ? (registro?.pesoKg ?? null) : g.peso;
    const mudou = podeInformarPeso && !soLeitura && donoDoDia(g) && valor !== null && valor !== registro?.pesoKg;
    return { registro, soLeitura, valor, mudou, problema: mudou && (!g.pesoValido || !!erroDoPeso(valor)) };
  };

  const errosDoItem = (i: Item) => errosDaFotoAntiga({ data: naTela.find((g) => g.id === i.grupo)?.data ?? '', posicao: i.posicao });
  const pesosParaGravar = naTela.filter((g) => pesoDoGrupo(g).mudou);

  const enviar = async () => {
    if (enviando) return;
    // Na ordem da tela: o foco vai ao primeiro que falta.
    for (const g of naTela) {
      const doGrupo = aguardando.filter((i) => i.grupo === g.id);
      const erroDaData = doGrupo.length ? errosDoItem(doGrupo[0]).data : undefined;
      const semPosicao = doGrupo.find((i) => !i.posicao);
      const alvo = erroDaData ? `data:${g.id}` : pesoDoGrupo(g).problema ? `peso:${g.id}` : semPosicao ? `posicao:${semPosicao.id}` : null;
      if (!alvo) continue;
      setMostrarErros(true);
      campos.current.get(alvo)?.focus();
      return;
    }
    setEnviando(true);
    const paraGravar = pesosParaGravar;
    const entraram = new Set(itens.filter((i) => i.situacao === 'enviada').map((i) => i.grupo));
    let enviadas = 0;
    for (const item of aguardando) {
      const data = dataDaTela(naTela.find((g) => g.id === item.grupo)?.data ?? '') ?? '';
      mudar(item.id, { situacao: 'enviando', erro: null });
      try {
        const dados = new FormData();
        await anexarFoto(dados, { uri: item.foto.uri, arquivo: item.foto.arquivo });
        dados.append('data', data);
        dados.append('posicao', item.posicao ?? '');
        await enviarFotoAntiga(alunoId, dados);
        if (Platform.OS !== 'web') void apagarTemporaria(item.foto.uri);
        mudar(item.id, { situacao: 'enviada' });
        entraram.add(item.grupo);
        enviadas += 1;
      } catch (erro) {
        mudar(item.id, { situacao: 'erro', erro: textoDoErro(erro) });
      }
    }
    // O peso só entra no dia em que alguma foto entrou.
    let pesosGravados = 0;
    let pesosComErro = 0;
    for (const g of paraGravar.filter((x) => entraram.has(x.id))) {
      const { registro, valor } = pesoDoGrupo(g);
      try {
        await gravarPesoDoDia(alunoId, dataDaTela(g.data) as string, valor as number, registro);
        pesosGravados += 1;
        mudarGrupo(g.id, { erroDoPeso: null, peso: undefined });
      } catch (erro) {
        pesosComErro += 1;
        mudarGrupo(g.id, { erroDoPeso: `O peso não foi salvo. ${textoDoErro(erro)}` });
      }
    }
    setEnviando(false);
    const falhou = enviadas < aguardando.length || pesosComErro > 0;
    if (aguardando.length) avisar(resumoDoEnvioDasFotosAntigas(enviadas, aguardando.length), !falhou ? 'sucesso' : enviadas > 0 ? 'atencao' : 'perigo');
    // Peso recusado também recarrega: o aluno pode ter informado o do dia enquanto a janela estava aberta (`PESO_DO_ALUNO`).
    const mexeuNoPeso = pesosGravados > 0 || pesosComErro > 0;
    if (enviadas > 0 || mexeuNoPeso) aoEnviar({ peso: mexeuNoPeso });
    if (!falhou) aoFechar();
  };

  const faltam = aguardando.some((i) => Object.keys(errosDoItem(i)).length > 0) || naTela.some((g) => pesoDoGrupo(g).problema);
  const soPeso = !aguardando.length && pesosParaGravar.length > 0;
  const nadaParaEnviar = !aguardando.length && !soPeso;
  const status = lendo ? 'Lendo as fotos.' : nadaParaEnviar ? 'Escolha as fotos.' : faltam && mostrarErros ? 'Confira o que falta em cada foto.' : undefined;

  return (
    <>
      <Folha visivel titulo="Adicionar fotos antigas" largura={LARGURA_FOLHA_LARGA} aoFechar={fechar}
        statusDoRodape={status ? <Texto variante="pequeno" aria-live="polite">{status}</Texto> : undefined}
        rodape={<>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={soPeso ? 'Salvar peso' : rotuloDoEnvio(aguardando.length)} aoTocar={() => void enviar()} carregando={enviando}
            desabilitado={nadaParaEnviar || lendo} />
        </>}>
        {naTela.length ? (
          <GradeDeEnvio rotulo="Fotos escolhidas" testID="grade-das-fotos-antigas" aoSoltar={receberArquivos} travada={ocupado || vagas <= 0} erros={erros}>
            {(porCima) => naTela.map((g) => {
              const doGrupo = itens.filter((i) => i.grupo === g.id);
              const fechado = enviando || doGrupo.every((i) => i.situacao === 'enviada');
              const travada = enviando || doGrupo.some((i) => i.situacao === 'enviada');
              const peso = pesoDoGrupo(g);
              const ultimoGrupo = g === naTela.at(-1);
              /** Número ímpar em duas colunas: no último grupo a metade que sobra é do "Adicionar mais"; nos outros a última foto ocupa a linha. */
              const sobraUma = emDuas && doGrupo.length % 2 === 1;
              return (
                <View key={g.id} role="group" aria-label={g.data ? `Fotos de ${g.data}` : 'Fotos sem data'} style={[estilos.grupo, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
                  <View style={estilos.cabecalho}>
                    <View style={estilos.data}>
                      <CampoData ref={registrarCampo(`data:${g.id}`)} rotulo="Data das fotos" valor={g.data} aoMudar={(data) => mudarGrupo(g.id, { data, origem: null })}
                        erro={mostrarErros && !fechado ? errosDaFotoAntiga({ data: g.data, posicao: 'LIVRE' }).data : undefined} desabilitado={travada} regra="REGISTRO" />
                      {g.origem ? <Texto variante="pequeno">{DICA_DA_ORIGEM[g.origem]}</Texto> : null}
                    </View>
                    {podeInformarPeso ? (
                      <View style={estilos.peso}>
                        {donoDoDia(g) ? (
                          <CampoPesoDoDia ref={registrarCampo(`peso:${g.id}`)} registro={peso.registro} soLeitura={peso.soLeitura} valor={peso.valor}
                            aoMudar={(kg) => mudarGrupo(g.id, { peso: kg, erroDoPeso: null })} aoValidade={(pesoValido) => mudarGrupo(g.id, { pesoValido })} />
                        ) : <Texto variante="pequeno">Mesmo dia do grupo acima: o peso é um só.</Texto>}
                      </View>
                    ) : null}
                    {naTela.length > 1 && !fechado && dataDaTela(g.data) ? (
                      <View style={estilos.emTodas}><Botao rotulo="Usar esta data em todas" tipo="fantasma" tamanho="pequeno" aoTocar={() => usarEmTodas(g)} /></View>
                    ) : null}
                  </View>
                  {g.erroDoPeso ? <Texto cor={cores.perigo} role="alert">{g.erroDoPeso}</Texto> : null}
                  <View style={estilos.grade}>
                    {doGrupo.map((item, i) => (
                      <View key={item.id} style={[estilos.celula, emDuas && !(sobraUma && !ultimoGrupo && i === doGrupo.length - 1) && estilos.meia]}>
                        <CartaoDaFoto item={item} numero={i + 1} enviando={enviando} registrar={registrarCampo(`posicao:${item.id}`)}
                          erroDaPosicao={mostrarErros ? errosDoItem(item).posicao : undefined} aoEscolher={(posicao) => mudar(item.id, { posicao })}
                          aoTirar={() => tirar(item)} aoMudarData={doGrupo.length > 1 ? () => separar(item) : undefined} />
                      </View>
                    ))}
                    {ultimoGrupo ? (
                      <View style={[estilos.celula, sobraUma && estilos.meia]}>
                        <AdicionarMais rotulo="Adicionar mais fotos" detalhe="Cada foto entra no dia dela." faixa={!sobraUma} aoTocar={escolher} lendo={lendo} porCima={porCima} motivo={enviando ? 'Aguarde o envio terminar.' : vagas <= 0 ? MOTIVO_DO_MAXIMO : undefined} />
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </GradeDeEnvio>
        ) : (
          <AreaDeEnvio Icone={Images} oQue="as fotos" botao="Escolher fotos" formatos={FORMATOS_DAS_FOTOS_ANTIGAS} limite={LIMITE_DAS_FOTOS_ANTIGAS} varios
            aoEscolher={escolher} aoSoltar={receberArquivos} carregando={lendo} erros={erros} />
        )}
        <ListaComIcones itens={comIcones(COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, ICONES)} compacta />
      </Folha>
      {aviso}
    </>
  );
}

/** Uma foto da lista: a prévia na altura das três linhas (número e X, posição, situação e "Mudar data"). */
function CartaoDaFoto({ item, numero, enviando, registrar, erroDaPosicao, aoEscolher, aoTirar, aoMudarData }: {
  item: Item; numero: number; enviando: boolean; registrar: (campo: { focus: () => void } | null) => void; erroDaPosicao?: string;
  aoEscolher: (posicao: PosicaoDaFotoAntiga | null) => void; aoTirar: () => void;
  /** Só quando o dia tem mais de uma foto. */
  aoMudarData?: () => void;
}) {
  const { cores, fatorTexto } = useTema();
  const { texto, Icone, cor } = SITUACAO[item.situacao];
  const enviada = item.situacao === 'enviada';
  // Travados em vez de sumir: o cartão não muda de tamanho durante o envio, e a situação ao lado diz o porquê.
  const travada = enviada || enviando;
  return (
    <View testID="cartao-da-foto-antiga" style={[estilos.quadro, { borderColor: cores.divisor }]}>
      <Image source={{ uri: item.foto.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel={`Prévia da foto ${numero}`} style={estilos.miniatura} />
      <View style={estilos.dados}>
        <View style={estilos.titulo}>
          <Texto variante="rotulo" cor={cores.texto}>{`Foto ${numero}`}</Texto>
          {travada ? null : <View style={estilos.naBorda}><IconeBotao Icone={X} rotulo={`Tirar a foto ${numero} da lista`} cor={cores.textoSuave} aoTocar={aoTirar} /></View>}
        </View>
        <EscolhaSuspensa<PosicaoDaFotoAntiga | null> ref={registrar} rotulo="Posição" rotuloAcessivel={`Posição da foto ${numero}`} semBusca semEscolha="Escolher"
          opcoes={POSICOES_AO_ADICIONAR} valor={item.posicao} aoMudar={aoEscolher} erro={erroDaPosicao}
          desabilitado={travada} motivo={enviada ? 'Esta foto já foi enviada.' : 'Aguarde o envio terminar.'} />
        <View style={[estilos.rodape, item.erro ? estilos.rodapeComErro : null]}>
          <View style={[estilos.situacao, { minWidth: LARGURA_DA_SITUACAO * fatorTexto }]}>
            {Icone ? <Icone size={14} color={cores[cor]} strokeWidth={2.5} aria-hidden /> : <ActivityIndicator size={14} color={cores[cor]} />}
            <Texto variante="pequeno" cor={cores[cor]} numberOfLines={1} style={estilos.textoDaSituacao}>{texto}</Texto>
          </View>
          {aoMudarData ? <Botao rotulo="Mudar data" rotuloAcessivel={`Mudar data da foto ${numero}`} Icone={CalendarDays} tipo="fantasma" tamanho="pequeno" desabilitado={travada} aoTocar={aoMudarData} style={estilos.mudarData} /> : null}
        </View>
        {item.erro ? <Texto variante="pequeno" cor={cores.perigo} aria-live="polite">{item.erro}</Texto> : null}
      </View>
    </View>
  );
}

/** A de "Aguardando envio", a maior: trocar a situação não muda onde "Mudar data" cabe. */
const LARGURA_DA_SITUACAO = 120;
const SANGRIA = 6;

const estilos = StyleSheet.create({
  grupo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1) },
  data: { width: 190, gap: espaco(0.5) },
  peso: { width: 180, justifyContent: 'flex-start' },
  emTodas: { justifyContent: 'center' },
  // O vão entre as colunas mora na célula: a foto sozinha na linha tem a mesma largura das outras.
  grade: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -espaco(1), rowGap: espaco(2) },
  celula: { width: '100%', paddingHorizontal: espaco(1) },
  meia: { width: '50%' },
  quadro: { flexGrow: 1, flexDirection: 'row', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, padding: espaco(1) },
  // 128 com as três linhas de sempre; estica junto quando a coluna cresce (erro, texto maior), sem sobra embaixo.
  miniatura: { width: 96, minHeight: 128, alignSelf: 'stretch', borderRadius: espaco(1) },
  dados: { flex: 1, minWidth: 0 },
  // As linhas de cima e de baixo têm o alvo de 44 e avançam 6 px no respiro do cartão: com o campo de 52, somam os 128 da foto.
  titulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: ALVO_TOQUE, marginTop: -SANGRIA },
  naBorda: { marginRight: -espaco(1) },
  // Sem largura para as duas coisas (celular estreito, texto maior), "Mudar data" desce uma linha; a situação nunca quebra.
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: ALVO_TOQUE, marginTop: 'auto', marginBottom: -SANGRIA },
  rodapeComErro: { marginBottom: 0 },
  situacao: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 28 },
  textoDaSituacao: { fontSize: 12, lineHeight: 16 },
  // O respiro do próprio botão conta como vão: com a barra de rolagem da janela, as duas coisas pedem 222 dos 228 px da coluna.
  mudarData: { marginHorizontal: -espaco(1) },
});
