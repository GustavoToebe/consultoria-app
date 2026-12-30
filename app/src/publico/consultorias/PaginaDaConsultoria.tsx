import { Image } from 'expo-image';
import { BadgeCheck, CalendarDays, MapPin, UserRound, UsersRound, Video } from 'lucide-react-native';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import {
  avaliacoesDaConsultoria, caminhoDaCapaDaConsultoria, caminhoDoResultado, type AvaliacaoPublica, type AvaliacoesResposta,
  type MembroDaPagina, type PaginaDaConsultoria, type ResumoDasNotas, type SecaoDaPagina,
} from '../../api/paginaDaConsultoria';
import {
  alunosDaPagina, barrasDasNotas, contagemDeAvaliacoes, notaEmTexto, notaParaTela, rotuloDaSecao, secoesVisiveis, tempoDeAluno,
} from '../../dominio/paginaDaConsultoria';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { coresDaMarcaNaPagina } from '../../dominio/paginaDoProfissional';
import { caminhoDoProfissional, cidadeDoPerfil, listaDeEspecialidades, seloDoRegistro } from '../../dominio/profissionais';
import { AntesEDepois } from '../../fotos/AntesEDepois';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { LogoDaConsultoria } from '../../ui/EntrarComo';
import { MensagemErro } from '../../ui/Estados';
import { EstrelaCheia, Estrelas } from '../../ui/Estrelas';
import { Grade } from '../../ui/Grade';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { RedesSociais } from '../../ui/RedesSociais';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { Etiquetas, FotoPublicaDoProfissional, LinhaLink } from '../profissionais/PerfilDoProfissional';

const VAO = espaco(2);
/** Quantos cabem lado a lado, com a largura mínima de cada um. */
const cabem = (minimo: number, maximo: number) => (largura: number) => Math.min(maximo, Math.max(1, Math.floor((largura + VAO) / (minimo + VAO))));

/** O conteúdo da página, na ordem que a consultoria escolheu; seção sem conteúdo não aparece. `largo`: o nome ao lado da logo. */
export function PaginaPublicaDaConsultoria({ pagina: p, largo, compartilhar }: { pagina: PaginaDaConsultoria; largo: boolean; compartilhar: ReactNode }) {
  const especialidades = listaDeEspecialidades(p.especialidades);
  const secoes: Record<SecaoDaPagina, () => ReactNode> = {
    RESULTADOS: () => (
      <Cartao titulo={rotuloDaSecao('RESULTADOS')} descricao="Fotos de alunos que autorizaram. Cada resultado é individual.">
        <Grade gap={VAO} colunas={cabem(280, 5)}>
          {p.resultados.map((r) => <AntesEDepois key={r.id} uri={urlDaApi(caminhoDoResultado(p.codigo, r.id, 800))} intervaloDias={r.intervaloDias} />)}
        </Grade>
      </Cartao>
    ),
    AVALIACOES: () => (p.notas ? <Avaliacoes pagina={p} notas={p.notas} largo={largo} /> : null),
    EQUIPE: () => (
      <Cartao titulo={rotuloDaSecao('EQUIPE')}>
        <View role="list" aria-label="Equipe">
          <Grade gap={VAO} colunas={cabem(300, 4)}>
            {p.equipe.map((m) => <Membro key={m.codigo} membro={m} />)}
          </Grade>
        </View>
      </Cartao>
    ),
  };
  return (
    <View style={estilos.blocos}>
      <Topo pagina={p} largo={largo} compartilhar={compartilhar} />
      {p.apresentacao || especialidades.length ? (
        <Cartao titulo={p.apresentacao ? 'Sobre a consultoria' : 'Especialidades'}>
          {p.apresentacao ? <Texto style={estilos.leitura}>{p.apresentacao}</Texto> : null}
          {especialidades.length ? <Etiquetas itens={especialidades} /> : null}
        </Cartao>
      ) : null}
      {secoesVisiveis(p).map((s) => <View key={s}>{secoes[s]()}</View>)}
      {/* Fora das seções: quem só autorizou fotos, ou avaliou e a consultoria tirou a seção, também acha a saída. */}
      <LinkTexto href="/retirar-avaliacao" texto="Retirar minha avaliação ou fotos" />
    </View>
  );
}

/** Capa, logo, nome, nota e onde atende. Nada se escreve sobre a capa: a imagem enviada pode ser de qualquer cor. */
function Topo({ pagina: p, largo, compartilhar }: { pagina: PaginaDaConsultoria; largo: boolean; compartilhar: ReactNode }) {
  const { cores } = useTema();
  const [semCapa, setSemCapa] = useState(!p.temCapa);
  const cidade = cidadeDoPerfil(p);
  const numeros = [alunosDaPagina(p.alunos), p.atendeDesde ? `Atende desde ${p.atendeDesde}` : null].filter(Boolean).join(' · ');
  return (
    <Cartao style={estilos.topo}>
      <View testID="capa-da-consultoria" style={[estilos.capa, largo && estilos.capaLarga, { backgroundColor: coresDaMarcaNaPagina(p.marca.corPrimaria, cores).capa.fundo }]}>
        {semCapa ? null : (
          <Image source={{ uri: urlDaApi(caminhoDaCapaDaConsultoria(p.codigo, p.capaAtualizadaEm, largo ? 1200 : 800)) }}
            style={StyleSheet.absoluteFill} priority="high" contentFit="cover" onError={() => setSemCapa(true)} />
        )}
        <View style={estilos.compartilhar}>{compartilhar}</View>
      </View>
      <View style={[estilos.identidade, largo && estilos.identidadeLarga]}>
        <View style={[estilos.moldura, { backgroundColor: cores.superficie }]}>
          <LogoDaConsultoria nome={p.marca.nome} logoUrl={p.marca.logoUrl} lado={largo ? 112 : 88} />
        </View>
        <View style={[estilos.dados, largo && estilos.dadosAoLado]}>
          <Texto variante="titulo" nivel={1}>{p.marca.nome}</Texto>
          {p.notas ? (
            <View role="img" aria-label={notaEmTexto(p.notas)} style={estilos.linha}>
              <EstrelaCheia lado={18} />
              <Texto numerico style={estilos.semi}>{notaParaTela(p.notas.media)}</Texto>
              <Texto variante="suave">{contagemDeAvaliacoes(p.notas.total)}</Texto>
            </View>
          ) : null}
          {cidade ? (
            <View style={estilos.linha}>
              <MapPin size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
              <Texto style={estilos.encolhe}>{cidade}</Texto>
            </View>
          ) : null}
          {numeros ? <Texto variante="suave">{numeros}</Texto> : null}
          <View style={estilos.etiquetas}>
            {p.atendeOnline ? <Selo texto="Online" pilula Icone={Video} /> : null}
            {p.atendePresencial ? <Selo texto="Presencial" pilula Icone={UsersRound} /> : null}
          </View>
          {p.instagram ? <RedesSociais modo="leitura" redes={[{ rede: 'instagram', url: p.instagram }]} de={p.marca.nome} /> : null}
        </View>
      </View>
    </Cartao>
  );
}

/** Média, quantas de cada nota e os textos que a consultoria escolheu; os seguintes vêm da API, 20 por vez. */
function Avaliacoes({ pagina: p, notas, largo }: { pagina: PaginaDaConsultoria; notas: ResumoDasNotas; largo: boolean }) {
  const { cores } = useTema();
  const [lidas, setLidas] = useState<AvaliacoesResposta | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const textos = lidas?.avaliacoes ?? p.avaliacoes;
  const temMais = lidas ? (lidas.pagina + 1) * lidas.tamanho < lidas.total : p.avaliacoes.length < p.totalDeTextos;
  const carregar = () => {
    setCarregando(true);
    setFalhou(false);
    // A primeira página repete os textos que já vieram: substitui, não soma.
    avaliacoesDaConsultoria(p.codigo, lidas ? lidas.pagina + 1 : 0).then(
      (r) => setLidas((antes) => ({ ...r, avaliacoes: antes ? [...antes.avaliacoes, ...r.avaliacoes] : r.avaliacoes })),
      () => setFalhou(true),
    ).finally(() => setCarregando(false));
  };
  return (
    <Cartao titulo={rotuloDaSecao('AVALIACOES')} descricao="A nota conta todas as avaliações que os alunos publicaram. Os textos são escolhidos pela consultoria.">
      <View style={[estilos.resumo, largo && estilos.resumoLargo]}>
        <View role="img" aria-label={notaEmTexto(notas)} style={estilos.media}>
          <Texto numerico style={estilos.numero}>{notaParaTela(notas.media)}</Texto>
          <Estrelas nota={Math.round(notas.media)} />
          <Texto variante="suave">{contagemDeAvaliacoes(notas.total)}</Texto>
        </View>
        <View role="list" aria-label="Quantas de cada nota" style={estilos.barras}>
          {barrasDasNotas(notas).map((b) => (
            <View key={b.nota} role="listitem" aria-label={b.texto} style={estilos.linhaDaBarra}>
              <Texto variante="suave" numerico style={estilos.pontaDaBarra}>{String(b.nota)}</Texto>
              <View style={[estilos.trilho, { backgroundColor: cores.superficie3 }]}>
                <View style={[estilos.cheio, { width: `${notas.total ? (b.quantas / notas.total) * 100 : 0}%`, backgroundColor: cores.textoSuave }]} />
              </View>
              <Texto variante="suave" numerico style={estilos.pontaDaBarra}>{String(b.quantas)}</Texto>
            </View>
          ))}
        </View>
      </View>
      {textos.length ? (
        <View role="list" aria-label="Textos das avaliações">
          <Grade gap={VAO} colunas={cabem(320, 4)}>
            {textos.map((a, i) => <TextoDaAvaliacao key={i} avaliacao={a} />)}
          </Grade>
        </View>
      ) : null}
      {falhou ? <MensagemErro texto="Não foi possível carregar mais avaliações." /> : null}
      {temMais ? (
        <LinhaDeAcoes>
          <Botao rotulo={falhou ? ROTULO_TENTAR_DE_NOVO : 'Ver mais avaliações'} tipo="secundario" carregando={carregando} aoTocar={carregar} />
        </LinhaDeAcoes>
      ) : null}
    </Cartao>
  );
}

function TextoDaAvaliacao({ avaliacao: a }: { avaliacao: AvaliacaoPublica }) {
  const { cores } = useTema();
  const tempo = tempoDeAluno(a.mesesDeAluno);
  return (
    <View role="listitem" style={[estilos.item, estilos.avaliacao, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.linha}>
        <View aria-hidden style={[estilos.avatar, { backgroundColor: cores.superficie3 }]}>
          {a.iniciais ? <Texto style={estilos.iniciais}>{a.iniciais}</Texto> : <UserRound size={18} color={cores.textoSuave} strokeWidth={2} />}
        </View>
        <View style={estilos.quem}>
          <Texto style={estilos.semi}>{a.nome}</Texto>
          {tempo ? <Texto variante="pequeno">{tempo}</Texto> : null}
        </View>
      </View>
      <Estrelas nota={a.nota} />
      <Texto style={estilos.leitura}>{a.texto}</Texto>
    </View>
  );
}

/** Especialidades só quando há; "Ver perfil" e um "Agendar" por atendimento com reserva aberta. */
function Membro({ membro: m }: { membro: MembroDaPagina }) {
  const { cores } = useTema();
  const selo = seloDoRegistro(m.registroConferidoEm);
  const caminho = caminhoDoProfissional(m.codigo);
  return (
    <View role="listitem" style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.membro}>
        <FotoPublicaDoProfissional codigo={m.codigo} nome={m.nome} temFoto={m.temFoto} versao={m.fotoAtualizadaEm} style={[estilos.foto, { backgroundColor: cores.superficie3 }]} />
        <View style={estilos.quem}>
          <Texto variante="bloco" nivel={3}>{m.nome}</Texto>
          {m.especialidades ? <Texto variante="suave">{m.especialidades}</Texto> : null}
          {selo ? <Selo texto={selo} tipo="sucesso" Icone={BadgeCheck} /> : null}
        </View>
      </View>
      <View style={estilos.acoesDoMembro}>
        {m.atendimentos.map((a) => (
          <Botao key={a.codigo} rotulo={`Agendar ${a.nome} · ${a.duracaoMinutos} min`} rotuloAcessivel={`Agendar ${a.nome} · ${a.duracaoMinutos} min com ${m.nome}`}
            tipo="secundario" Icone={CalendarDays} aoTocar={() => router.push(`/reservar/${a.codigo}` as never)} />
        ))}
        <LinhaLink destino={caminho} rotulo={`Ver perfil de ${m.nome}`} texto="Ver perfil" />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: VAO },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  semi: { fontFamily: fontes.semi },
  encolhe: { flexShrink: 1 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  topo: { padding: 0, gap: 0, overflow: 'hidden' },
  capa: { height: 144, overflow: 'hidden' },
  capaLarga: { height: 200 },
  compartilhar: { position: 'absolute', top: espaco(1.5), right: espaco(1.5) },
  identidade: { padding: espaco(2), paddingTop: 0, gap: espaco(1) },
  identidadeLarga: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  // A logo sobe sobre a capa; a moldura na cor do cartão separa as duas em qualquer imagem.
  moldura: { alignSelf: 'flex-start', marginTop: -espaco(5), padding: espaco(0.5), borderRadius: RAIO + espaco(0.5) },
  dados: { gap: espaco(0.75) },
  dadosAoLado: { flex: 1, minWidth: 0, paddingTop: espaco(2) },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  resumo: { gap: espaco(2), paddingBottom: espaco(1) },
  resumoLargo: { flexDirection: 'row', alignItems: 'center', gap: espaco(4) },
  media: { gap: espaco(0.25), alignItems: 'flex-start' },
  numero: { fontFamily: fontes.negrito, fontSize: 40, lineHeight: 46 },
  barras: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: espaco(0.5), maxWidth: 480 },
  linhaDaBarra: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  pontaDaBarra: { minWidth: 28, textAlign: 'right' },
  trilho: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  cheio: { height: '100%', borderRadius: 4 },
  item: { flexGrow: 1, borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1.5) },
  avaliacao: { gap: espaco(1) },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iniciais: { fontFamily: fontes.semi, fontSize: 14 },
  quem: { flex: 1, minWidth: 0, gap: espaco(0.25), alignItems: 'flex-start' },
  membro: { flexDirection: 'row', gap: espaco(1.5) },
  foto: { width: 72, height: 72 },
  acoesDoMembro: { gap: espaco(1), marginTop: 'auto' },
});
