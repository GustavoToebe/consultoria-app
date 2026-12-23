import { Image } from 'expo-image';
import { CalendarDays, Images, UserCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { escolherFotos, FotoRecusada, type FotoPronta } from '../aluno/atualizacao/fotos/prepararFoto';
import { enviarFotoAntiga } from '../api/rotas';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import {
  COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, dataSugeridaDaFoto, errosDaFotoAntiga, perguntaDeSairSemEnviar, fotoAntigaPronta, MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ,
  POSICOES_DA_FOTO_ANTIGA, resumoDoEnvioDasFotosAntigas, type PosicaoDaFotoAntiga,
} from '../dominio/fotosAntigas';
import { dataDaTela } from '../dominio/formatos';
import { novoUid } from '../dominio/uid';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoData } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';

type Situacao = 'aguardando' | 'enviando' | 'enviada' | 'erro';

interface Item {
  id: string;
  foto: FotoPronta;
  data: string;
  posicao: PosicaoDaFotoAntiga | null;
  situacao: Situacao;
  erro: string | null;
}

const ICONES = [Images, CalendarDays, UserCheck] as const;
const LADO_DA_MINIATURA = 72;

/**
 * Adicionar fotos antigas do aluno (migração de outra plataforma; `FOTO_HISTORICA_ALTERAR`, quem abre confere). Escolhe várias da
 * galeria, a pessoa informa a data original e a posição de cada uma e o envio sobe uma por vez: cada foto tem o seu estado, a que
 * falha fica na lista com o motivo e as que deram certo não se perdem nem sobem de novo. Nada da foto, nem a data, vai a log.
 * `aoEnviar` roda quando pelo menos uma foto entrou (o cartão recarrega a linha do tempo).
 */
export function FolhaFotosAntigas({ alunoId, aoFechar, aoEnviar }: { alunoId: string; aoFechar: () => void; aoEnviar: () => void }) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [itens, setItens] = useState<Item[]>([]);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const aguardando = itens.filter((i) => i.situacao !== 'enviada');
  const { fechar, aviso } = useFecharComAviso(true, aguardando.length > 0, aoFechar, perguntaDeSairSemEnviar(aguardando.length));

  const mudar = (id: string, parcial: Partial<Item>) => setItens((atual) => atual.map((i) => (i.id === id ? { ...i, ...parcial } : i)));
  const tirar = (id: string) => {
    const item = itens.find((i) => i.id === id);
    if (item && Platform.OS !== 'web') void apagarTemporaria(item.foto.uri);
    setItens((atual) => atual.filter((i) => i.id !== id));
  };

  const escolher = async () => {
    setRecusa(null);
    try {
      const vagas = Math.max(1, MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ - aguardando.length);
      const { fotos, recusa: motivo } = await escolherFotos('galeria', vagas);
      if (motivo) setRecusa(motivo);
      setItens((atual) => [...atual, ...fotos.map((foto): Item => ({
        id: novoUid(), foto, data: dataSugeridaDaFoto(foto.ultimaModificacao), posicao: null, situacao: 'aguardando', erro: null,
      }))]);
    } catch (erro) {
      setRecusa(erro instanceof FotoRecusada ? erro.message : textoDoErro(erro));
    }
  };

  const enviar = async () => {
    const pendentes = itens.filter((i) => i.situacao === 'aguardando' || i.situacao === 'erro');
    if (!pendentes.length || enviando) return;
    if (!pendentes.every((i) => fotoAntigaPronta(i))) {
      setMostrarErros(true);
      return;
    }
    setEnviando(true);
    let enviadas = 0;
    for (const item of pendentes) {
      mudar(item.id, { situacao: 'enviando', erro: null });
      try {
        const dados = new FormData();
        await anexarFoto(dados, { uri: item.foto.uri, arquivo: item.foto.arquivo });
        dados.append('data', dataDaTela(item.data) ?? '');
        dados.append('posicao', item.posicao ?? '');
        await enviarFotoAntiga(alunoId, dados);
        if (Platform.OS !== 'web') void apagarTemporaria(item.foto.uri);
        mudar(item.id, { situacao: 'enviada' });
        enviadas += 1;
      } catch (erro) {
        mudar(item.id, { situacao: 'erro', erro: textoDoErro(erro) });
      }
    }
    setEnviando(false);
    avisar(resumoDoEnvioDasFotosAntigas(enviadas, pendentes.length), enviadas === pendentes.length ? 'sucesso' : enviadas > 0 ? 'atencao' : 'perigo');
    if (enviadas > 0) aoEnviar();
    if (enviadas === pendentes.length) aoFechar();
  };

  const faltam = aguardando.filter((i) => !fotoAntigaPronta(i)).length;
  const motivo = !aguardando.length ? 'Escolha as fotos.' : faltam > 0 && mostrarErros ? 'Informe a data e a posição de cada foto.' : undefined;

  return (
    <>
      <Folha visivel titulo="Adicionar fotos antigas" aoFechar={fechar}
        rodape={<>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={aguardando.length > 1 ? `Enviar ${aguardando.length} fotos` : 'Enviar foto'} aoTocar={enviar} carregando={enviando}
            desabilitado={!aguardando.length} motivo={motivo} />
        </>}>
        <ListaComIcones itens={comIcones(COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, ICONES)} compacta />
        <Botao rotulo={itens.length ? 'Escolher mais fotos' : 'Escolher fotos da galeria'} tipo="secundario" aoTocar={() => void escolher()}
          desabilitado={enviando || aguardando.length >= MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ}
          motivo={aguardando.length >= MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ ? `No máximo ${MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ} fotos por vez.` : undefined} />
        {recusa ? <Texto cor={cores.perigo}>{recusa}</Texto> : null}
        {itens.map((item) => {
          const erros = mostrarErros && item.situacao !== 'enviada' ? errosDaFotoAntiga(item) : {};
          const travada = enviando || item.situacao === 'enviada';
          return (
            <View key={item.id} style={[estilos.item, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
              <View style={estilos.topo}>
                <Image source={{ uri: item.foto.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel="Prévia da foto escolhida" style={estilos.miniatura} />
                <View style={estilos.situacao}>
                  <Texto variante="rotulo">{{ aguardando: 'Aguardando envio', enviando: 'Enviando…', enviada: 'Enviada', erro: 'Não enviada' }[item.situacao]}</Texto>
                  {item.erro ? <Texto cor={cores.perigo}>{item.erro}</Texto> : null}
                </View>
                {item.situacao === 'enviada' ? null : (
                  <Botao rotulo="Tirar da lista" rotuloAcessivel="Tirar esta foto da lista" tipo="secundario" tamanho="pequeno" aoTocar={() => tirar(item.id)} desabilitado={travada} />
                )}
              </View>
              {item.situacao === 'enviada' ? null : (
                <>
                  <CampoData rotulo="Data da foto" valor={item.data} aoMudar={(data) => mudar(item.id, { data })} erro={erros.data} desabilitado={travada} regra="REGISTRO" />
                  <Escolha rotulo="Posição" chips opcoes={POSICOES_DA_FOTO_ANTIGA.map((p) => ({ valor: p.valor, rotulo: p.rotulo }))}
                    valor={item.posicao} aoMudar={(posicao) => mudar(item.id, { posicao })} erro={erros.posicao} />
                </>
              )}
            </View>
          );
        })}
      </Folha>
      {aviso}
    </>
  );
}

const estilos = StyleSheet.create({
  item: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  miniatura: { width: LADO_DA_MINIATURA, height: LADO_DA_MINIATURA, borderRadius: RAIO },
  situacao: { flex: 1, gap: 2 },
});
