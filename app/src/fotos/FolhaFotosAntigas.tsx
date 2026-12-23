import { Image } from 'expo-image';
import { CalendarDays, Images, UserCheck, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { escolherFotos, FotoRecusada, prepararArquivosSoltos, type FotoPronta, type FotosEscolhidas } from '../aluno/atualizacao/fotos/prepararFoto';
import { enviarFotoAntiga } from '../api/rotas';
import type { RegistroPeso } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { erroDoPeso, pesoDoDia } from '../dominio/blocosDeFotos';
import {
  COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, dataDaFotoParaCampo, dataSugeridaDaFoto, errosDaFotoAntiga, MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ,
  perguntaDeSairSemEnviar, POSICOES_AO_ADICIONAR, resumoDoEnvioDasFotosAntigas, type PosicaoDaFotoAntiga,
} from '../dominio/fotosAntigas';
import { dataDaTela } from '../dominio/formatos';
import { novoUid } from '../dominio/uid';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoData } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { useSoltarArquivos } from '../ui/useSoltarArquivos';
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

const ICONES = [Images, CalendarDays, UserCheck] as const;
const DICA_DA_ORIGEM = { foto: 'Data lida da foto.', arquivo: 'Data do arquivo: confira.' } as const;
const SITUACAO: Record<Situacao, string> = { aguardando: 'Aguardando envio', enviando: 'Enviando…', enviada: 'Enviada', erro: 'Não enviada' };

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
  const [itens, setItens] = useState<Item[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const area = useRef<View>(null);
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
    setRecusa(null);
    setLendo(true);
    try {
      const { fotos, recusa: motivo } = await buscar();
      if (motivo) setRecusa(motivo);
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
      setRecusa(erro instanceof FotoRecusada ? erro.message : textoDoErro(erro));
    } finally {
      setLendo(false);
    }
  };
  const limites = { lerDataOriginal: true };
  const sobreAArea = useSoltarArquivos(area, (arquivos) => void receber(async () => {
    const r = await prepararArquivosSoltos(arquivos.slice(0, vagas), limites);
    return arquivos.length > vagas ? { ...r, recusa: `Só ${vagas} couberam: no máximo ${MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ} fotos por vez.` } : r;
  }), ocupado || vagas <= 0);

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
  const motivo = nadaParaEnviar ? 'Escolha as fotos.' : faltam && mostrarErros ? 'Confira o que falta em cada foto.' : undefined;

  return (
    <>
      <Folha visivel titulo="Adicionar fotos antigas" largura={LARGURA_FOLHA_LARGA} aoFechar={fechar}
        rodape={<>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={soPeso ? 'Salvar peso' : aguardando.length > 1 ? `Enviar ${aguardando.length} fotos` : 'Enviar foto'} aoTocar={() => void enviar()} carregando={enviando}
            desabilitado={nadaParaEnviar || lendo} motivo={lendo ? 'Lendo as fotos.' : motivo} />
        </>}>
        <ListaComIcones itens={comIcones(COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, ICONES)} compacta />
        <View ref={area} collapsable={false} testID="soltar-fotos-antigas"
          style={[estilos.area, { borderColor: sobreAArea ? cores.acao : cores.bordaCampo, backgroundColor: sobreAArea ? cores.acaoSuave : cores.superficie2 }]}>
          <Botao rotulo={itens.length ? 'Escolher mais fotos' : 'Escolher fotos da galeria'} tipo="secundario" Icone={Images} carregando={lendo}
            aoTocar={() => void receber(() => escolherFotos('galeria', Math.max(1, vagas), limites))} desabilitado={enviando || vagas <= 0}
            motivo={vagas <= 0 ? `No máximo ${MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ} fotos por vez.` : undefined} />
          {Platform.OS === 'web' ? <Texto variante="pequeno" aria-live="polite">{sobreAArea ? 'Solte para adicionar' : 'ou solte os arquivos aqui'}</Texto> : null}
        </View>
        {recusa ? <Texto cor={cores.perigo} role="alert">{recusa}</Texto> : null}
        {naTela.map((g) => {
          const doGrupo = itens.filter((i) => i.grupo === g.id);
          const fechado = enviando || doGrupo.every((i) => i.situacao === 'enviada');
          const travada = enviando || doGrupo.some((i) => i.situacao === 'enviada');
          const peso = pesoDoGrupo(g);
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
              {doGrupo.map((item, i) => (
                <View key={item.id} style={[estilos.foto, { borderTopColor: cores.divisor }]}>
                  <Image source={{ uri: item.foto.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel={`Prévia da foto ${i + 1}`} style={estilos.miniatura} />
                  <View style={estilos.dados}>
                    <View style={estilos.situacao}>
                      <Texto variante="rotulo">{SITUACAO[item.situacao]}</Texto>
                      {item.situacao === 'enviada' || enviando ? null : (
                        <View style={estilos.acoesDaFoto}>
                          {doGrupo.length > 1 ? <Botao rotulo="Outra data" rotuloAcessivel={`Outra data para a foto ${i + 1}`} tipo="fantasma" tamanho="pequeno" aoTocar={() => separar(item)} /> : null}
                          <IconeBotao Icone={X} rotulo={`Tirar a foto ${i + 1} da lista`} cor={cores.textoSuave} aoTocar={() => tirar(item)} />
                        </View>
                      )}
                    </View>
                    {item.erro ? <Texto cor={cores.perigo}>{item.erro}</Texto> : null}
                    {item.situacao === 'enviada' ? null : (
                      <Escolha ref={registrarCampo(`posicao:${item.id}`)} descricao={`Posição da foto ${i + 1}`} chips compacta opcoes={POSICOES_AO_ADICIONAR}
                        valor={item.posicao} aoMudar={(posicao) => mudar(item.id, { posicao })} erro={mostrarErros ? errosDoItem(item).posicao : undefined} />
                    )}
                  </View>
                </View>
              ))}
            </View>
          );
        })}
      </Folha>
      {aviso}
    </>
  );
}

const estilos = StyleSheet.create({
  area: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, padding: espaco(2), alignItems: 'center', gap: espaco(1) },
  grupo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1) },
  data: { width: 190, gap: espaco(0.5) },
  peso: { width: 180, justifyContent: 'flex-start' },
  emTodas: { justifyContent: 'center' },
  foto: { flexDirection: 'row', gap: espaco(2), borderTopWidth: 1, paddingTop: espaco(2) },
  miniatura: { width: 72, height: 96, borderRadius: espaco(1) },
  dados: { flex: 1, minWidth: 0, gap: espaco(1) },
  situacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: 44 },
  acoesDaFoto: { flexDirection: 'row', alignItems: 'center' },
});
