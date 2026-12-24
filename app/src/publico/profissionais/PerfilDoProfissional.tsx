import { router } from 'expo-router';
import { Image } from 'expo-image';
import { BadgeCheck, ChevronRight, UserRound } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import { caminhoDaFotoDoProfissional, type PerfilPublico } from '../../api/profissionais';
import { plataformaDoApp } from '../../dominio/financeiro';
import { linkDaLoja } from '../../dominio/loja';
import { listaDeEspecialidades, precoDoPerfil, seloDoRegistro, textoDoPlanoDoPerfil } from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { LogoDaConsultoria } from '../../ui/EntrarComo';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Foto pública, sem token (`urlDaApi`); sem foto, ou se ela não carregar, o quadro neutro com o ícone. */
export function FotoPublicaDoProfissional({ codigo, nome, temFoto, versao, lado }: {
  codigo: string; nome: string; temFoto: boolean; versao: string | null; lado: number;
}) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState(false);
  return (
    <View style={[estilos.foto, { width: lado, height: lado, backgroundColor: cores.superficie2 }]}>
      {falhou || !temFoto ? (
        <UserRound size={32} color={cores.textoSuave} aria-hidden />
      ) : (
        <Image source={{ uri: urlDaApi(caminhoDaFotoDoProfissional(codigo, versao)) }} style={estilos.imagem} loading="lazy"
          contentFit="cover" accessibilityLabel={`Foto de ${nome}`} onError={() => setFalhou(true)} />
      )}
    </View>
  );
}

/**
 * O conteúdo do perfil, igual na página pública e na prévia do profissional. A pessoa vem primeiro; a consultoria aparece num
 * bloco próprio, dita como tal ("Atende pela consultoria"), para uma não se passar pela outra. Preço some no celular (D6).
 */
export function PerfilDoProfissional({ perfil, foto }: { perfil: PerfilPublico; foto: ReactNode }) {
  const { cores } = useTema();
  const plataforma = plataformaDoApp(Platform.OS);
  const especialidades = listaDeEspecialidades(perfil.especialidades);
  const selo = seloDoRegistro(perfil.registroConferidoEm);
  const preco = precoDoPerfil(perfil.precoMensalCentavos, plataforma);
  const loja = perfil.codigoDaLoja ? linkDaLoja(perfil.codigoDaLoja, '') : null;
  return (
    <View style={estilos.blocos}>
      <Cartao>
        <View style={estilos.topo}>
          {foto}
          <View style={estilos.textos}>
            {preco ? <Texto numerico style={estilos.preco}>{preco}</Texto> : null}
            {perfil.registroProfissional ? (
              <>
                <Texto>{`Registro profissional: ${perfil.registroProfissional}`}</Texto>
                {selo ? <Selo texto={selo} tipo="sucesso" Icone={BadgeCheck} />
                  : <Texto variante="pequeno">Informado pelo profissional, ainda não conferido.</Texto>}
              </>
            ) : null}
          </View>
        </View>
        {especialidades.length ? (
          <View role="list" aria-label="Especialidades" style={estilos.chips}>
            {especialidades.map((e, i) => <View role="listitem" key={`${i}-${e}`}><Selo texto={e} /></View>)}
          </View>
        ) : null}
      </Cartao>

      {perfil.apresentacao ? <Cartao titulo="Apresentação"><Texto>{perfil.apresentacao}</Texto></Cartao> : null}
      {perfil.formacao ? <Cartao titulo="Formação"><Texto>{perfil.formacao}</Texto></Cartao> : null}
      {perfil.avaliacaoInicial ? <Cartao titulo="Avaliação inicial"><Texto>{perfil.avaliacaoInicial}</Texto></Cartao> : null}
      {perfil.planos.length ? (
        <Cartao titulo="Planos da consultoria">
          <View role="list" style={estilos.planos}>
            {perfil.planos.map((p, i) => (
              <View role="listitem" key={`${i}-${p.nome}`}><Texto numerico>{textoDoPlanoDoPerfil(p, plataforma)}</Texto></View>
            ))}
          </View>
        </Cartao>
      ) : null}

      {perfil.atendimentos?.length ? (
        <Cartao titulo="Agendar um horário">
          {perfil.atendimentos.map((a) => {
            const destino = `/reservar/${a.codigo}`;
            return (
              <Pressable key={a.codigo} accessibilityRole="link" accessibilityLabel={`Agendar ${a.nome}`}
                {...propsDeLink(destino, () => router.push(destino as never))}
                style={(estado) => [estilos.link, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
                <Texto style={estilos.rotulo}>{`${a.nome} · ${a.duracaoMinutos} min`}</Texto>
                <ChevronRight size={18} color={cores.texto} strokeWidth={2} aria-hidden />
              </Pressable>
            );
          })}
        </Cartao>
      ) : null}

      <Cartao titulo="Atende pela consultoria">
        <View style={estilos.consultoria}>
          <LogoDaConsultoria nome={perfil.marca.nome} logoUrl={perfil.marca.logoUrl} />
          <Texto style={estilos.nomeDaConsultoria}>{perfil.marca.nome}</Texto>
        </View>
        {loja ? (
          <Pressable accessibilityRole="link" accessibilityLabel={`Ver página de ${perfil.marca.nome}`} {...propsDeLink(loja, () => router.push(loja as never))}
            style={(estado) => [estilos.link, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
            <Texto style={estilos.rotulo}>Ver página da consultoria</Texto>
            <ChevronRight size={18} color={cores.texto} strokeWidth={2} aria-hidden />
          </Pressable>
        ) : null}
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(2) },
  foto: { borderRadius: RAIO, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  imagem: { width: '100%', height: '100%' },
  textos: { flex: 1, minWidth: 180, gap: espaco(0.5), alignItems: 'flex-start' },
  preco: { fontFamily: fontes.semi },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  planos: { gap: espaco(1) },
  consultoria: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nomeDaConsultoria: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  link: {
    alignSelf: 'flex-start', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderWidth: 1,
    borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(2), paddingVertical: espaco(0.75),
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 15 },
});
