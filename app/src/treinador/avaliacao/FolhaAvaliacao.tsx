import { Eye } from 'lucide-react-native';
import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type {
  AvaliacaoFisica, CampoDaMedida, ConfiguracaoDaAvaliacao, FotoDeAvaliacao, MedidasCorporais, UnidadeDaMedida, VistaDaFoto,
} from '../../api/avaliacaoFisicaTipos';
import type { MetaDoPeso, RegistroPeso } from '../../api/tipos';
import {
  alterarAvaliacaoFisica, baixarFotoDeAvaliacao, enviarFotoDaAvaliacao, excluirFotoDeAvaliacao, registrarAvaliacaoFisica, responsaveisEquipe,
} from '../../api/rotas';
import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import type { FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { useHojeIso } from '../../aluno/useDiaDeHoje';
import { ErroApi } from '../../api/cliente';
import {
  cmParaTela, corpoDaAvaliacao, FAIXA_DA_UNIDADE, medidasVazias, OBSERVACAO_MAXIMA, OPCOES_DE_UNIDADE, problemasDaAvaliacao,
  rotuloDaMedida, valorAnterior, variacaoCurta, VISTAS, type RotuloDaUnidade,
} from '../../dominio/avaliacaoFisica';
import { GRUPOS_DE_MEDIDAS, PARES_DIREITA_ESQUERDA } from '../../dominio/comparacaoDeAvaliacoes';
import { dataDaTela, dataParaTela, hojeIso, mascaraDeNumero } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { CampoData, CampoNumerico } from '../../ui/Campos';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { useAviso } from '../../ui/Aviso';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { EspacosDeFoto } from '../../ui/EspacosDeFoto';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ContadorDeCaracteres } from '../../ui/ContadorDeCaracteres';
import { corDaVariacao } from './apresentacao';
import { PesoDaData } from './PesoDaData';

const LARGURA_DO_CAMPO_DATA = 190;
/** Campo de uma medida: cabe "300,0" e o "cm" dentro, nada mais (× tamanho do texto). */
const LARGURA_DO_CAMPO = 110;
/** Abaixo disso (o corpo da folha no celular) o tronco fica em 2 colunas, e não 4. */
const LARGURA_DAS_4_COLUNAS = 560;
const TRONCO = GRUPOS_DE_MEDIDAS.find((g) => g.id === 'tronco')?.campos ?? [];
const AJUDA = 'Preencha só o que foi medido; ao menos uma medida. O peso vem do registro de peso da mesma data.';

interface Props {
  alunoId: string;
  /** Os blocos da consultoria: perímetros, vistas e a unidade da nova avaliação. */
  config: ConfiguracaoDaAvaliacao;
  /** Uma foto entrou ou saiu de uma avaliação já salva. */
  aoMudarFotos: () => void;
  avaliacao: AvaliacaoFisica | null;
  /** Todas as avaliações do aluno: o "anterior" de cada medida sai delas. */
  avaliacoes: readonly AvaliacaoFisica[];
  /** Registros de peso (nulo = não carregou: sem a linha do peso). */
  pesos: RegistroPeso[] | null;
  meta: MetaDoPeso | null | undefined;
  aoPesoRegistrado: (lista: RegistroPeso[]) => void;
  aoFechar: () => void;
  aoSalvar: () => void;
  /** 409 `CONFLITO_EDICAO` (outra pessoa mudou ou apagou a avaliação): quem abriu fecha a Folha, mostra o erro e recarrega a lista. */
  aoConflito: (erro: unknown) => void;
}

/**
 * Nova ou editar avaliação física (folha média, 27/11), em blocos: a data ("Usar hoje") e o peso daquela data, só leitura;
 * unidade, responsável e origem; o Tronco em 4 colunas e os Membros numa tabela Medida | Direito | Esquerdo, com campos estreitos e o "cm" dentro.
 * Embaixo de cada campo a medida anterior e, ao digitar, a variação ao vivo (a mesma regra e a mesma cor da tabela). A
 * dica de como preencher é o ⓘ do título; o erro "ao menos uma medida" só aparece ao tentar salvar vazio.
 * Aparecem os perímetros configurados (e os que a avaliação já tem); "Mostrar todas as medidas" abre os vinte. Trocar a
 * unidade não converte os números. Fotos por vista: na avaliação nova sobem depois de salvar; na existente, na hora.
 */
export function FolhaAvaliacao({ alunoId, config, aoMudarFotos, avaliacao, avaliacoes, pesos, meta, aoPesoRegistrado, aoFechar, aoSalvar, aoConflito }: Props) {
  const hoje = useHojeIso();
  const { fatorTexto, cores } = useTema();
  const { usuario } = useSessao();
  const { avisar } = useAviso();
  const idDaDica = useId();
  const [data, setData] = useState(dataParaTela(avaliacao?.data ?? hojeIso()));
  const [medidas, setMedidas] = useState<MedidasCorporais>(avaliacao ? { ...medidasVazias(), ...avaliacao.medidas } : medidasVazias());
  const [observacao, setObservacao] = useState(avaliacao?.observacao ?? '');
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [largura, setLargura] = useState(0);
  const [unidade, setUnidade] = useState<UnidadeDaMedida>(avaliacao ? (avaliacao.unidade ?? 'CM') : config.unidade);
  // Nulo = sem escolher: na nova o servidor grava quem salvou; na edição, mantém o que estava.
  const [responsavel, setResponsavel] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const [fotos, setFotos] = useState<FotoDeAvaliacao[]>(avaliacao?.fotos ?? []);
  const [fotosLocais, setFotosLocais] = useState<Partial<Record<VistaDaFoto, FotoPronta>>>({});
  const equipe = useCarregar('responsaveis-da-avaliacao', responsaveisEquipe);
  const u = FAIXA_DA_UNIDADE[unidade].rotulo;
  const visivel = (c: CampoDaMedida) => todas || config.medidas.includes(c) || (avaliacao?.medidas[c] ?? null) !== null;
  const tronco = TRONCO.filter(visivel);
  const pares = PARES_DIREITA_ESQUERDA.filter((p) => visivel(p.direita) || visivel(p.esquerda));
  const vistas = config.fotosHabilitadas
    ? VISTAS.map((v) => v.vista).filter((v) => config.vistas.includes(v) || fotos.some((f) => f.vista === v))
    : [];
  const doResponsavel = responsavel ?? avaliacao?.responsavelId ?? usuario?.id ?? '';
  const dataIso = dataDaTela(data);
  const corpo = corpoDaAvaliacao(dataIso ?? null, medidas, observacao, avaliacao ? avaliacao.versao : undefined,
    { unidade, ...(responsavel ? { responsavelId: responsavel } : null) });
  const locais = problemasDaAvaliacao(corpo, hoje, !!avaliacao && fotos.length > 0);
  if (dataIso === undefined) locais.data = 'Use o formato DD/MM/AAAA.';
  const daApi = errosPorCampo(erro);
  const campos: Record<string, string | undefined> = { ...(tentou ? locais : {}), ...daApi };
  // Data inválida enquanto a pessoa digita: o "anterior" segue a data gravada da avaliação (na edição) ou a de hoje.
  const referencia = dataIso ?? avaliacao?.data ?? hoje;
  const quatro = largura === 0 || largura >= LARGURA_DAS_4_COLUNAS;
  const larguraDoCampo = escalar(LARGURA_DO_CAMPO, fatorTexto);

  const subir = async (id: string, vista: VistaDaFoto, foto: FotoPronta) => {
    const dados = new FormData();
    await anexarFoto(dados, foto);
    return (await enviarFotoDaAvaliacao(id, vista, dados)).id;
  };

  const salvar = () => {
    setTentou(true);
    if (Object.keys(locais).length) return;
    setSalvando(true);
    setErro(null);
    const gravacao = avaliacao ? alterarAvaliacaoFisica(avaliacao.id, corpo) : registrarAvaliacaoFisica(alunoId, corpo).then(async (nova) => {
      // As fotos escolhidas sobem depois de a avaliação existir; a que falhar não desfaz o que já foi salvo.
      const envios = await Promise.allSettled(Object.entries(fotosLocais).flatMap(([vista, foto]) => (foto ? [subir(nova.id, vista as VistaDaFoto, foto)] : [])));
      if (envios.some((e) => e.status === 'rejected')) avisar('Avaliação salva, mas uma foto não subiu. Abra Editar para enviar de novo.', 'perigo');
      return nova;
    });
    gravacao.then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      if (e instanceof ErroApi && e.codigo === 'CONFLITO_EDICAO') aoConflito(e);
      else setErro(e);
    });
  };

  const medida = (campo: CampoDaMedida, oculto?: string) => (
    <CampoMedida
      rotulo={oculto ?? rotuloDaMedida(campo)}
      rotuloAcessivel={oculto ? rotuloDaMedida(campo) : undefined}
      unidade={u}
      largura={larguraDoCampo}
      valor={medidas[campo] ?? null}
      aoMudar={(v) => setMedidas((m) => ({ ...m, [campo]: v }))}
      anterior={valorAnterior(avaliacoes, campo, referencia, avaliacao?.id, { unidade, origem: avaliacao?.origem })}
      campo={campo}
      meta={meta}
      erro={campos[`medidas.${campo}`]}
    />
  );

  return (
    <Folha
      visivel
      largura={LARGURA_FOLHA_LARGA}
      titulo={avaliacao ? 'Editar avaliação física' : 'Nova avaliação física'}
      aoFechar={aoFechar}
      acaoNoTopo={<DicaDeTexto rotulo="Como preencher a avaliação" texto={AJUDA} />}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} />
        </>
      }>
      <View style={estilos.topo}>
        {/* Largura que acompanha o tamanho do texto (190 fixos cortariam "DD/MM/AAAA" ampliado) e nunca passa da Folha. */}
        <View style={[estilos.campoData, { width: escalar(LARGURA_DO_CAMPO_DATA, fatorTexto) }]}>
          <CampoData rotulo="Data" nome="Data da avaliação" regra="REGISTRO" valor={data} aoMudar={setData} erro={campos.data} />
        </View>
        <View style={estilos.naAlturaDoCampo}>
          <Botao rotulo="Usar hoje" rotuloAcessivel="Usar a data de hoje" tipo="fantasma" tamanho="pequeno" aoTocar={() => setData(dataParaTela(hojeIso()))} />
        </View>
        <View style={[estilos.naAlturaDoCampo, estilos.peso]}>
          <PesoDaData alunoId={alunoId} dataIso={dataIso ?? null} pesos={pesos} podeRegistrar aoRegistrado={aoPesoRegistrado} />
        </View>
      </View>

      <View style={estilos.identificacao}>
        <ChipsDeUmaOpcao rotulo="Unidade" opcoes={OPCOES_DE_UNIDADE} valor={unidade} aoMudar={setUnidade} />
        {equipe.dados?.length ? (
          <View style={estilos.responsavel}>
            <EscolhaSuspensa rotulo="Responsável" valor={doResponsavel} titulo="Quem fez a avaliação" aoMudar={setResponsavel}
              opcoes={equipe.dados.map((m) => ({ valor: m.id, rotulo: m.nome }))} rotuloDaBusca="Buscar pessoa" textoVazio="Ninguém encontrado." />
          </View>
        ) : null}
      </View>
      <Texto variante="pequeno">
        {avaliacao?.origem === 'ALUNO' ? 'Origem: informado pelo aluno.' : 'Origem: medido pelo profissional.'} Trocar a unidade não converte os números.
      </Texto>

      <View style={estilos.secao} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        {campos.medidas ? <MensagemErro texto={campos.medidas} /> : null}
        {tronco.length ? <Texto variante="subtitulo" nivel={3}>Tronco</Texto> : null}
        <View style={estilos.grade}>
          {tronco.map((c) => <View key={c} style={[estilos.celula, { flexBasis: quatro ? '22%' : '40%' }]}>{medida(c)}</View>)}
        </View>
      </View>

      {pares.length ? <View style={estilos.secao}>
        <Texto variante="subtitulo" nivel={3}>Membros</Texto>
        <View role="table" accessibilityLabel="Membros: direito e esquerdo" style={estilos.tabela}>
          <View role="row" style={estilos.linha}>
            <View role="columnheader" style={estilos.celula}><Texto variante="secao">Medida</Texto></View>
            <View role="columnheader" style={estilos.celula}><Texto variante="secao">Direito</Texto></View>
            <View role="columnheader" style={estilos.celula}><Texto variante="secao">Esquerdo</Texto></View>
            {quatro ? <View style={estilos.celula} /> : null}
          </View>
          {pares.map((p) => (
            <View key={p.id} role="row" style={estilos.linha}>
              <View role="rowheader" style={[estilos.celula, estilos.nomeDoMembro, { minHeight: escalar(44, fatorTexto) }]}><Texto>{p.rotulo}</Texto></View>
              <View role="cell" style={estilos.celula}>{medida(p.direita, 'Direito')}</View>
              <View role="cell" style={estilos.celula}>{medida(p.esquerda, 'Esquerdo')}</View>
              {quatro ? <View style={estilos.celula} /> : null}
            </View>
          ))}
        </View>
      </View> : null}
      {todas ? null : <Botao rotulo="Mostrar todas as medidas" tipo="fantasma" tamanho="pequeno" style={estilos.aoComeco} aoTocar={() => setTodas(true)} />}

      {vistas.length ? (
        <View style={estilos.secao}>
          <Texto variante="subtitulo" nivel={3}>Fotos</Texto>
          <EspacosDeFoto
            vistas={vistas}
            fotos={fotos}
            carregar={(id) => baixarFotoDeAvaliacao(alunoId, id)}
            locais={fotosLocais}
            aoEscolher={async (vista, foto) => {
              if (avaliacao) {
                const id = await subir(avaliacao.id, vista, foto);
                setFotos((atuais) => [...atuais.filter((f) => f.vista !== vista), { id, vista }]);
                aoMudarFotos();
              }
              setFotosLocais((atuais) => ({ ...atuais, [vista]: foto }));
            }}
            aoRemover={async (vista) => {
              const gravada = fotos.find((f) => f.vista === vista);
              if (gravada) {
                await excluirFotoDeAvaliacao(alunoId, gravada.id);
                setFotos((atuais) => atuais.filter((f) => f.vista !== vista));
                aoMudarFotos();
              }
              setFotosLocais((atuais) => ({ ...atuais, [vista]: undefined }));
            }}
          />
        </View>
      ) : null}

      <View style={estilos.observacao}>
        <View style={estilos.rotuloDaObservacao}>
          <Texto variante="rotulo">Observação (opcional)</Texto>
          <View style={estilos.dica}>
            <Eye size={14} color={cores.textoSuave} strokeWidth={2} aria-hidden />
            <Texto variante="pequeno" nativeID={idDaDica}>O aluno vê esta observação.</Texto>
          </View>
        </View>
        <CampoQueCresce rotulo="Observação (opcional)" rotuloOculto valor={observacao} aoMudar={setObservacao} maxLength={OBSERVACAO_MAXIMA}
          linhas={2} maximoDeLinhas={8} erro={campos.observacao} ajudaForaDoCampo={{ id: idDaDica, texto: 'O aluno vê esta observação.' }} />
        <ContadorDeCaracteres usados={observacao.length} maximo={OBSERVACAO_MAXIMA} />
      </View>
      {erro && Object.keys(daApi).length === 0 ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

/** Campo estreito com o "cm" dentro e, embaixo, "anterior 39,5" e a variação ao vivo ("▲ 0,5", "0,0"), ou "Primeira" sem anterior. */
function CampoMedida({ rotulo, rotuloAcessivel, unidade, largura, valor, aoMudar, anterior, campo, meta, erro }: {
  unidade: RotuloDaUnidade; rotulo: string; rotuloAcessivel?: string; largura: number; valor: number | null; aoMudar: (v: number | null) => void;
  anterior: number | null; campo: CampoDaMedida; meta: MetaDoPeso | null | undefined; erro?: string;
}) {
  const { cores } = useTema();
  const v = variacaoCurta(campo, anterior, valor, meta, unidade);
  return (
    <View style={estilos.campo}>
      <View style={{ width: largura, maxWidth: '100%' }}>
        <CampoNumerico rotulo={rotulo} rotuloOculto={!!rotuloAcessivel} rotuloAcessivel={rotuloAcessivel} sufixo={unidade} sufixoNaCaixa mono
          valor={valor} aoMudar={aoMudar} mascara={(t) => mascaraDeNumero(t, 1)} erro={erro} erroSemTexto />
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : anterior !== null ? (
        <Texto variante="pequeno" numerico accessibilityLiveRegion="polite"
          accessibilityLabel={`Anterior ${cmParaTela(anterior)} ${unidade}${v.tipo !== 'semValor' ? `, ${v.falado}` : ''}`}>
          anterior {cmParaTela(anterior)}
          {v.tipo !== 'semValor' ? <Texto variante="pequeno" numerico cor={corDaVariacao(v.tom, cores)}>{`  ${v.texto}`}</Texto> : null}
        </Texto>
      ) : v.tipo === 'primeira' ? (
        // Sem avaliação anterior com esta medida: "Primeira", pequeno e secundário (decisão do Gustavo, 27/11).
        <Texto variante="pequeno" accessibilityLiveRegion="polite" accessibilityLabel="Primeira medida">{v.texto}</Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  campoData: { maxWidth: '100%' },
  // O rótulo "Data" e o vão ocupam ~24 px em cima do campo: o botão e o peso descem até a altura da caixa.
  naAlturaDoCampo: { paddingTop: espaco(3) },
  peso: { flexShrink: 1, minWidth: 0 },
  secao: { gap: espaco(1) },
  identificacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(2) },
  responsavel: { flexGrow: 1, flexBasis: 220, maxWidth: 320, minWidth: 0 },
  aoComeco: { alignSelf: 'flex-start' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  celula: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  campo: { gap: espaco(0.5) },
  tabela: { gap: espaco(1) },
  linha: { flexDirection: 'row', gap: espaco(1.5), alignItems: 'flex-start' },
  nomeDoMembro: { justifyContent: 'center' },
  observacao: { gap: espaco(0.5) },
  rotuloDaObservacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.25) },
  dica: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
