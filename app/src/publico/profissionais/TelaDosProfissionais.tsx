import { UFS } from '@plataforma/web';
import { router } from 'expo-router';
import { BadgeCheck, ChevronRight, UsersRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { buscarProfissionais, type CartaoDoProfissional, type FiltrosDeProfissionais } from '../../api/profissionais';
import { plataformaDoApp } from '../../dominio/financeiro';
import { mascaraDeMoeda } from '../../dominio/formatos';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import {
  caminhoDoProfissional, contagemDeProfissionais, falhaPublica, filtrosDaBusca, juntarProfissionais, mostraPreco, ondeAtende,
  precoDoPerfil, SEM_FILTROS, seloDoRegistro, temFiltro, TEXTO_DO_TOPO_DA_BUSCA, TITULO_DA_BUSCA, type Atendimento,
} from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_EDITOR, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FotoPublicaDoProfissional } from './PerfilDoProfissional';

const OPCOES_UF = [{ valor: '', rotulo: 'Todos os estados' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];
const ATENDIMENTOS: { valor: Atendimento; rotulo: string }[] = [{ valor: 'online', rotulo: 'Online' }, { valor: 'presencial', rotulo: 'Presencial' }];

/** O que o "Carregar mais" trouxe, preso à busca (`chave`): resposta de uma busca antiga não entra na nova. */
interface Mais { chave: string; profissionais: CartaoDoProfissional[]; pagina: number; carregando: boolean; erro: unknown }
const nadaAMais = (chave: string): Mais => ({ chave, profissionais: [], pagina: 0, carregando: false, erro: null });

/**
 * Busca pública de profissionais (`/profissionais`, sem conta). Os filtros só valem ao tocar em "Buscar". Quem decide quem
 * aparece é a API (perfil publicado, membro ativo, consultoria não suspensa).
 */
export default function TelaDosProfissionais() {
  const plataforma = plataformaDoApp(Platform.OS);
  const [rascunho, setRascunho] = useState(SEM_FILTROS);
  const [filtros, setFiltros] = useState<FiltrosDeProfissionais>({});
  const chave = `profissionais:${JSON.stringify(filtros)}`;
  const primeira = useCarregar(chave, () => buscarProfissionais(filtros, 0));
  const [maisGuardado, setMais] = useState(() => nadaAMais(chave));
  const mais = maisGuardado.chave === chave ? maisGuardado : nadaAMais(chave);
  const resposta = primeira.dadosDeOutraChave ? undefined : primeira.dados;
  const lista = resposta ? juntarProfissionais(resposta.profissionais, mais.profissionais) : null;
  const falha = primeira.erro ? falhaPublica(primeira.erro) : null;

  // Fora dos buscadores enquanto não há ninguém, como a vitrine de consultorias.
  const semNinguem = !temFiltro(filtros) && (resposta?.total === 0 || (!!falha && !falha.podeTentarDeNovo));
  useEffect(() => {
    if (Platform.OS !== 'web' || !semNinguem) return;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [semNinguem]);

  if (falha && !falha.podeTentarDeNovo) {
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        <LinksDosTermos />
      </TelaPublica>
    );
  }

  const buscar = () => {
    const novos = filtrosDaBusca(rascunho, plataforma);
    // Os mesmos filtros de novo: atualiza (o perfil pode ter saído do ar).
    if (JSON.stringify(novos) === JSON.stringify(filtros)) primeira.recarregar();
    setMais(nadaAMais(`profissionais:${JSON.stringify(novos)}`));
    setFiltros(novos);
  };
  const limpar = () => {
    setRascunho(SEM_FILTROS);
    setMais(nadaAMais('profissionais:{}'));
    setFiltros({});
  };
  const carregarMais = () => {
    const pagina = mais.pagina + 1;
    setMais({ ...mais, carregando: true, erro: null });
    buscarProfissionais(filtros, pagina).then(
      (r) => setMais((m) => (m.chave === chave ? { ...m, profissionais: [...m.profissionais, ...r.profissionais], pagina, carregando: false } : m)),
      (erro: unknown) => setMais((m) => (m.chave === chave ? { ...m, carregando: false, erro } : m)),
    );
  };
  const temMais = !!resposta && (mais.pagina + 1) * resposta.tamanho < resposta.total;

  return (
    <TelaPublica titulo={TITULO_DA_BUSCA} subtitulo={TEXTO_DO_TOPO_DA_BUSCA} largura={LARGURA_EDITOR}>
      <Cartao titulo="Filtros">
        <ChipsMultiplos rotulo="Atendimento" opcoes={ATENDIMENTOS} marcados={rascunho.atendimento}
          aoMudar={(atendimento) => setRascunho((r) => ({ ...r, atendimento }))} />
        <CamposEmLinha minimo={200}>
          <Campo rotulo="Cidade" valor={rascunho.cidade} aoMudar={(cidade) => setRascunho((r) => ({ ...r, cidade }))} maxLength={80}
            onSubmitEditing={buscar} returnKeyType="search" />
          <EscolhaEmFolha<string> rotulo="Estado" titulo="Escolha o estado" valor={rascunho.uf ?? ''} opcoes={OPCOES_UF}
            aoMudar={(uf) => setRascunho((r) => ({ ...r, uf: uf || null }))} rotuloEmCima />
          <Campo rotulo="Especialidade" valor={rascunho.especialidade} aoMudar={(especialidade) => setRascunho((r) => ({ ...r, especialidade }))}
            maxLength={80} onSubmitEditing={buscar} returnKeyType="search" />
          {mostraPreco(plataforma) ? (
            <Campo rotulo="Preço até (por mês)" valor={rascunho.precoAte} numerico keyboardType="decimal-pad" inputMode="decimal"
              aoMudar={(t) => setRascunho((r) => ({ ...r, precoAte: mascaraDeMoeda(r.precoAte, t) }))} onSubmitEditing={buscar} returnKeyType="search" />
          ) : null}
        </CamposEmLinha>
        <LinhaDeAcoes>
          <Botao rotulo="Buscar" aoTocar={buscar} carregando={primeira.carregando} />
          {temFiltro(filtros) ? <Botao rotulo="Limpar filtros" tipo="secundario" aoTocar={limpar} /> : null}
        </LinhaDeAcoes>
      </Cartao>

      {falha ? <MensagemErro texto={`${falha.titulo}. ${falha.texto}`} tentarDeNovo={primeira.recarregar} /> : null}
      {!lista && !falha ? <Carregando texto="Carregando os profissionais…" /> : null}
      {lista && lista.length === 0 ? (
        <Vazio Icone={UsersRound} nivel={2} titulo={temFiltro(filtros) ? 'Ninguém com esses filtros' : 'Nenhum profissional por aqui ainda'}
          texto={temFiltro(filtros) ? 'Tire algum filtro ou busque outra cidade.' : 'Volte mais tarde.'} />
      ) : null}
      {lista && lista.length > 0 ? (
        <>
          <Texto variante="suave" accessibilityLiveRegion="polite">{contagemDeProfissionais(lista.length, resposta?.total ?? lista.length)}</Texto>
          <View role="list" aria-label="Profissionais" style={estilos.lista}>
            {lista.map((p) => <Cartaozinho key={p.codigo} profissional={p} />)}
          </View>
        </>
      ) : null}
      {mais.erro ? <MensagemErro texto="Não foi possível carregar mais profissionais." /> : null}
      {temMais ? (
        <Botao rotulo={mais.erro ? ROTULO_TENTAR_DE_NOVO : 'Carregar mais'} tipo="secundario" carregando={mais.carregando} aoTocar={carregarMais}
          style={estilos.noCentro} />
      ) : null}
      <LinksDosTermos />
    </TelaPublica>
  );
}

/** O cartão inteiro é o link para o perfil. */
function Cartaozinho({ profissional: p }: { profissional: CartaoDoProfissional }) {
  const { cores } = useTema();
  const caminho = caminhoDoProfissional(p.codigo);
  const onde = ondeAtende(p);
  const preco = precoDoPerfil(p.precoMensalCentavos, plataformaDoApp(Platform.OS));
  const selo = seloDoRegistro(p.registroConferidoEm);
  return (
    <View role="listitem">
      <Pressable testID={`profissional-${p.codigo}`} accessibilityRole="link"
        accessibilityLabel={[`Ver perfil de ${p.nome}`, p.consultoria, onde, p.especialidades, preco, selo].filter(Boolean).join('. ')}
        {...propsDeLink(caminho, () => router.push(caminho as never))}
        style={(estado) => [estilos.cartao, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
        <FotoPublicaDoProfissional codigo={p.codigo} nome={p.nome} temFoto={p.temFoto} versao={p.fotoAtualizadaEm} lado={72} />
        <View style={estilos.textos}>
          <Texto variante="subtitulo" nivel={2}>{p.nome}</Texto>
          <Texto variante="pequeno">{p.consultoria}</Texto>
          {onde ? <Texto variante="suave">{onde}</Texto> : null}
          {p.especialidades ? <Texto variante="suave" numberOfLines={2}>{p.especialidades}</Texto> : null}
          {preco ? <Texto numerico style={estilos.preco}>{preco}</Texto> : null}
          {selo ? <Selo texto={selo} tipo="sucesso" Icone={BadgeCheck} /> : null}
        </View>
        <ChevronRight size={20} color={cores.textoSuave} aria-hidden />
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1.5) },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25), alignItems: 'flex-start' },
  preco: { fontFamily: fontes.semi },
  noCentro: { alignSelf: 'center' },
});
