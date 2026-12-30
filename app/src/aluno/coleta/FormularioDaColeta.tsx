import { CirclePlay } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ColetaDeAvaliacao, EnvioDaColeta, MedidasCorporais, VistaDaFoto } from '../../api/avaliacaoFisicaTipos';
import {
  FAIXA_DA_UNIDADE, medidasVazias, OBSERVACAO_MAXIMA, problemasDasMedidas, rotuloDaMedida,
} from '../../dominio/avaliacaoFisica';
import { GRUPOS_DE_MEDIDAS } from '../../dominio/comparacaoDeAvaliacoes';
import { dataNaFaixa, mensagemDaFaixa } from '../../dominio/datasValidas';
import { dataDaTela, dataParaTela, hojeIso, mascaraDeNumero } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoData, CampoNumerico } from '../../ui/Campos';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { EspacosDeFoto } from '../../ui/EspacosDeFoto';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import type { FotoPronta } from '../atualizacao/fotos/prepararFoto';
import { useVideoNaFolha } from '../exercicio/useVideoNaFolha';
import { useHojeIso } from '../useDiaDeHoje';

interface Props {
  coleta: ColetaDeAvaliacao;
  /** Fotos já enviadas (só o aluno logado consegue baixá-las). */
  carregarFoto?: (fotoId: string) => Promise<Blob>;
  subirFoto: (vista: VistaDaFoto, foto: FotoPronta) => Promise<string>;
  /** Só o aluno logado remove; pelo convite, a foto nova substitui. */
  removerFoto?: (fotoId: string) => Promise<void>;
  enviar: (envio: EnvioDaColeta) => Promise<void>;
  aoEnviado: () => void;
  /** O convite público: o vídeo de instrução entra na própria página (`useVideoNaFolha`). */
  videoNaPagina?: boolean;
}

/**
 * O formulário da coleta, do aluno logado e do convite externo: o vídeo e as instruções do treinador, a data em que mediu,
 * só as medidas e as vistas pedidas e uma observação. Nada é calculado nem comentado; o envio vai para a revisão da equipe.
 */
export function FormularioDaColeta({ coleta, carregarFoto, subirFoto, removerFoto, enviar, aoEnviado, videoNaPagina }: Props) {
  const hoje = useHojeIso();
  const { cores } = useTema();
  const video = useVideoNaFolha(coleta.videoUrl, 'Vídeo de instrução', undefined, videoNaPagina);
  const [data, setData] = useState(dataParaTela(hojeIso()));
  const [medidas, setMedidas] = useState<MedidasCorporais>(medidasVazias());
  const [observacao, setObservacao] = useState('');
  const [fotos, setFotos] = useState(coleta.fotos);
  const [locais, setLocais] = useState<Partial<Record<VistaDaFoto, FotoPronta>>>({});
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const unidade = FAIXA_DA_UNIDADE[coleta.unidade].rotulo;
  const comFotos = coleta.fotosHabilitadas && coleta.vistas.length > 0;

  const dataIso = dataDaTela(data);
  const locaisDeErro: Record<string, string> = {};
  const alguma = problemasDasMedidas(medidas, coleta.unidade, locaisDeErro);
  if (!alguma && coleta.medidas.length) locaisDeErro.medidas = 'Preencha ao menos uma medida.';
  if (!coleta.medidas.length && !fotos.length && !Object.keys(locais).length) locaisDeErro.fotos = 'Envie ao menos uma foto.';
  if (!dataIso) locaisDeErro.data = 'Informe a data no formato DD/MM/AAAA.';
  else if (!dataNaFaixa(dataIso, 'REGISTRO', hoje)) locaisDeErro.data = mensagemDaFaixa('Data', 'REGISTRO', hoje);
  const daApi = errosPorCampo(erro);
  const campos: Record<string, string | undefined> = { ...(tentou ? locaisDeErro : {}), ...daApi };

  const confirmar = () => {
    setTentou(true);
    if (Object.keys(locaisDeErro).length) return;
    setEnviando(true);
    setErro(null);
    enviar({ data: dataIso ?? null, medidas, observacao: observacao.trim() || null }).then(aoEnviado, (e: unknown) => {
      setEnviando(false);
      setErro(e);
    });
  };

  return (
    <View style={estilos.formulario}>
      {coleta.instrucoes ? <Texto>{coleta.instrucoes}</Texto> : null}
      {coleta.videoUrl ? (
        <Botao rotulo={video.abertoNaPagina ? 'Fechar vídeo' : 'Ver vídeo de instrução'} tipo="secundario" Icone={CirclePlay} style={estilos.aoComeco}
          aoTocar={video.abrir} />
      ) : null}
      {video.folha ? <View style={estilos.video}>{video.folha}</View> : null}
      <View style={estilos.data}>
        <CampoData rotulo="Quando você mediu" regra="REGISTRO" valor={data} aoMudar={setData} erro={campos.data} />
      </View>

      {coleta.medidas.length ? (
        <View style={estilos.secao}>
          <Texto variante="pequeno">{`Preencha em ${coleta.unidade === 'CM' ? 'centímetros' : 'polegadas'}, só o que você mediu.`}</Texto>
          {campos.medidas ? <MensagemErro texto={campos.medidas} /> : null}
          {GRUPOS_DE_MEDIDAS.map((g) => {
            const pedidas = g.campos.filter((c) => coleta.medidas.includes(c));
            return pedidas.length ? (
              <View key={g.id} style={estilos.secao}>
                <Texto variante="subtitulo" nivel={3}>{g.titulo}</Texto>
                <View style={estilos.grade}>
                  {pedidas.map((c) => (
                    <View key={c} style={estilos.medida}>
                      <CampoNumerico rotulo={rotuloDaMedida(c)} sufixo={unidade} sufixoNaCaixa mono valor={medidas[c] ?? null}
                        aoMudar={(v) => setMedidas((m) => ({ ...m, [c]: v }))} mascara={(t) => mascaraDeNumero(t, 1)} erro={campos[`medidas.${c}`]} />
                    </View>
                  ))}
                </View>
              </View>
            ) : null;
          })}
        </View>
      ) : null}

      {comFotos ? (
        <View style={estilos.secao}>
          <Texto variante="subtitulo" nivel={3}>Fotos</Texto>
          <Texto variante="pequeno">Só quem cuida de você na consultoria vê. A localização é removida antes de enviar.</Texto>
          {campos.fotos ? <MensagemErro texto={campos.fotos} /> : null}
          <EspacosDeFoto
            vistas={coleta.vistas}
            fotos={fotos}
            carregar={carregarFoto}
            locais={locais}
            aoEscolher={async (vista, foto) => {
              const id = await subirFoto(vista, foto);
              setFotos((atuais) => [...atuais.filter((f) => f.vista !== vista), { id, vista }]);
              setLocais((atuais) => ({ ...atuais, [vista]: foto }));
            }}
            aoRemover={removerFoto ? async (vista) => {
              const alvo = fotos.find((f) => f.vista === vista);
              if (alvo) await removerFoto(alvo.id);
              setFotos((atuais) => atuais.filter((f) => f.vista !== vista));
              setLocais((atuais) => ({ ...atuais, [vista]: undefined }));
            } : undefined}
          />
        </View>
      ) : null}

      <CampoQueCresce rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} maxLength={OBSERVACAO_MAXIMA}
        linhas={2} maximoDeLinhas={8} erro={campos.observacao} />
      {erro && Object.keys(daApi).length === 0 ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      <Texto variante="pequeno" cor={cores.textoSuave}>Depois de enviar não dá para alterar. O treinador revisa antes de entrar no seu histórico.</Texto>
      <Botao rotulo="Enviar avaliação" aoTocar={confirmar} carregando={enviando} />
    </View>
  );
}

const estilos = StyleSheet.create({
  formulario: { gap: espaco(2) },
  aoComeco: { alignSelf: 'flex-start' },
  data: { maxWidth: 220 },
  // Só ocupa lugar com o vídeo na própria página; a folha se desenha por cima.
  video: { maxWidth: 560 },
  secao: { gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  medida: { flexGrow: 1, flexBasis: 150, maxWidth: 220, minWidth: 0 },
});
