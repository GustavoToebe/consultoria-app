import { router, type Href } from 'expo-router';
import { CircleHelp, Search, Settings, Star, Rocket, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarInscricoes } from '../../api/rotas';
import { plural } from '../../dominio/formatos';
import { atalhosDoPerfil } from '../../dominio/atalhosDoPerfil';
import { itensDoMenuDoUsuario } from '../../dominio/menuDoUsuario';
import { telasPermitidas } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { ICONES_DAS_TELAS } from '../../treinador/iconesDasTelas';
import { useBuscaGlobal } from '../../ui/BuscaGlobal';
import { useContadorDeConversas } from '../../treinador/mensagens/contador';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { ICONES_DO_MENU } from '../../ui/CartaoDoUsuario';
import { ConfirmarSaida } from '../../ui/ConfirmarSaida';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';

/**
 * Perfil: porta de entrada da conta no celular (no PC isso é o menu da conta, no rodapé do menu lateral). Os mesmos itens do
 * menu da conta, em dois grupos (guia de 11/11, pág. 17): "Minha conta" (o que é da pessoa) e "Consultoria" (o que é do
 * negócio, só o que o perfil pode abrir; Marca só para o Administrador). Depois "Buscar telas" (a busca global, com os
 * favoritos; no celular não há menu lateral), os atalhos (`dominio/atalhosDoPerfil`: as favoritas primeiro, só o que o perfil abre), Configurações, Ajuda e Novidades (os do menu da conta no PC, 14/12:
 * Equipe, Importação, Auditoria e Termos moram em Configurações) e, separado da navegação, o "Sair". As telas abertas daqui
 * voltam para cá pela seta.
 */
const ICONES: Partial<Record<string, LucideIcon>> = ICONES_DAS_TELAS;
const DA_CONSULTORIA = new Set(['minha-conta', 'marca']);
export default function PerfilTreinador() {
  const { usuario, perfilEquipe, pode, pagamentosHabilitados, funcionalidadesDoPlano, vitrineHabilitada, soAlunosProprios, contratosHabilitados } = useSessao();
  const [saindo, setSaindo] = useState(false);
  const busca = useBuscaGlobal();
  const administrador = !!perfilEquipe?.acessoTotal;
  // Inscrições novas: o mesmo aviso do ponto no menu, aqui com a contagem.
  const novas = useCarregar(pode('INSCRICAO_LER') ? 'perfil-inscricoes-novas' : null, () => listarInscricoes({ situacao: 'NOVA', meus: false, pagina: 0 }));
  const { naoLidas } = useContadorDeConversas();
  const totalNovas = novas.dados?.total ?? 0;
  const atalhos = atalhosDoPerfil(
    telasPermitidas(pode, undefined, funcionalidadesDoPlano, pagamentosHabilitados, administrador, vitrineHabilitada, soAlunosProprios, contratosHabilitados), busca?.favoritos ?? []);
  const itens = itensDoMenuDoUsuario(pode, administrador);
  const sair = itens.find((i) => i.id === 'sair');
  const linha = (item: (typeof itens)[number]) => (
    <ItemDeLista key={item.id} titulo={item.rotulo} Icone={ICONES_DO_MENU[item.id]}
      href={item.href === null ? undefined : (item.href as Href)}
      aoTocar={() => (item.href === null ? setSaindo(true) : router.navigate(item.href as Href))} />
  );
  const daPessoa = itens.filter((i) => i.id !== 'sair' && !DA_CONSULTORIA.has(i.id));
  const doNegocio = itens.filter((i) => DA_CONSULTORIA.has(i.id));
  return (
    <Tela bordas={['top']} largura={LARGURA_EDITOR}>
      <Cabecalho titulo="Perfil" descricao="Sua conta e os atalhos para as telas que o seu perfil pode abrir: dados, segurança, Configurações e Ajuda." subtitulo={[usuario?.nome, perfilEquipe?.nome].filter(Boolean).join(' · ') || undefined} />
      <Cartao titulo="Minha conta">
        <View style={estilos.lista}>{daPessoa.map(linha)}</View>
      </Cartao>
      {doNegocio.length > 0 ? (
        <Cartao titulo="Consultoria">
          <View style={estilos.lista}>{doNegocio.map(linha)}</View>
        </Cartao>
      ) : null}
      {busca ? <ItemDeLista titulo="Buscar telas" detalhe={pode('ALUNO_LER') ? 'Alunos pelo nome, telas e ações; marque as telas favoritas com a estrela' : 'Telas e ações do app; marque as favoritas com a estrela'} Icone={Search} aoTocar={busca.abrir} /> : null}
      {/* Sem nenhum atalho permitido, o cartão some (não fica um cartão vazio). */}
      {atalhos.length ? <Cartao titulo="Atalhos" descricao="Páginas do menu que não cabem na barra de baixo. As favoritas, marcadas com a estrela em Buscar telas, vêm primeiro.">
        {novas.erro ? <MensagemErro texto={`Não foi possível contar as inscrições novas. ${textoDoErro(novas.erro)}`} erro={novas.erro} tentarDeNovo={novas.recarregar} /> : null}
        <View style={estilos.lista}>
          {atalhos.map((a) => (
            <ItemDeLista key={a.id} href={a.href as Href} Icone={ICONES[a.id] ?? Star} titulo={a.rotulo} detalhe={a.detalhe}
              selo={a.id === 'interessados' && totalNovas > 0 ? { texto: totalNovas === 1 ? '1 nova' : `${totalNovas} novas`, tipo: 'atencao' }
                : a.id === 'mensagens' && naoLidas > 0 ? { texto: plural(naoLidas, 'não lida', 'não lidas'), tipo: 'atencao' } : undefined} />
          ))}
        </View>
      </Cartao> : null}
      {/* Os atalhos do menu da conta no PC (14/12): os ajustes moram em Configurações; a Ajuda e as Novidades, ao lado. */}
      <View style={estilos.lista}>
        <ItemDeLista href="/treinador/configuracoes" Icone={Settings} titulo="Configurações" />
        <ItemDeLista href="/treinador/ajuda" Icone={CircleHelp} titulo="Ajuda" detalhe="Primeiros passos, tutorial e perguntas" />
        {/* A contagem das não vistas mora só no sino (N4, 21/12). */}
        <ItemDeLista href="/treinador/novidades" Icone={Rocket} titulo="Novidades" detalhe="O que mudou no app" />
      </View>
      {sair ? (
        <View style={estilos.sair}>
          <ItemDeLista titulo={sair.rotulo} Icone={ICONES_DO_MENU.sair} perigo aoTocar={() => setSaindo(true)} />
        </View>
      ) : null}
      <ConfirmarSaida visivel={saindo} aoFechar={() => setSaindo(false)} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  // Ação de saída longe da navegação, para não ser tocada no lugar de um item da conta.
  sair: { marginTop: espaco(2) },
});
