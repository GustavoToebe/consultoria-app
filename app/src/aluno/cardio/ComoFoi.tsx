import { Minus, Plus, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { rotuloDoRitmo } from '../../dominio/evolucaoDoCardio';
import { TIPOS_DE_REGISTRO, unidadeDaDistancia } from '../../dominio/registroDeCardio';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { diaDoCardio, horaDoInstante, rotuloDoTipo, type AlvoDoCardio } from './alvoDoCardio';
import { ALTURA_DO_BOTAO, EtapaDaJanela, useVoltarDaJanela } from './EtapaDaJanela';
import { EsforcoDoCardio } from './EsforcoDoCardio';
import { IconeDoCardio } from './IconeDoCardio';
import { useFormularioDoCardio, type CampoComPasso, type FormularioDoCardio } from './useFormularioDoCardio';

const OPCOES = TIPOS_DE_REGISTRO.map((t) => ({ valor: t.codigo as TipoDeRegistroDeCardio | null, rotulo: t.rotulo }));
const ROTULOS: Record<CampoComPasso, { nome: string; rotulo: string }> = {
  duracao: { nome: 'tempo', rotulo: 'Tempo' },
  distancia: { nome: 'distância', rotulo: 'Distância (opcional)' },
  inclinacao: { nome: 'inclinação', rotulo: 'Inclinação (opcional)' },
  nivel: { nome: 'nível ou carga', rotulo: 'Nível ou carga (opcional)' },
  andares: { nome: 'andares', rotulo: 'Andares (opcional)' },
};

/**
 * "Como foi?": o tempo do cronômetro já vem escrito e o resto fica "—" até o aluno informar, digitando, por − e + ou pelos atalhos
 * "Pedido" e "Última vez". A mesma tela serve ao "Já fiz", ao "Registrar o que fiz" e à correção. Voltar sem salvar não perde o
 * cronômetro; com algo digitado, pergunta antes.
 */
export function ComoFoi({ alvo, aoFechar, aoSalvo }: { alvo: AlvoDoCardio; aoFechar: () => void; aoSalvo: (registro: RegistroCardioLocal) => void }) {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  const form = useFormularioDoCardio(alvo, aoSalvo);
  const { fechar, aviso } = useFecharComAviso(true, form.alterado, aoFechar);
  const sair = () => { if (!form.salvando) fechar(); };
  useVoltarDaJanela(sair);
  // Já se sabe o que foi (cronômetro, bloco do plano com o tipo): só uma linha. Corrigindo ou sem tipo, dá para escolher.
  const escolherTipo = !!alvo.registro || !alvo.tipo;
  const quando = `${diaDoCardio(alvo.data, hoje)}${alvo.comecouEm != null ? `, ${horaDoInstante(alvo.comecouEm)}` : ''}`;
  const campos = form.campos.filter((c): c is CampoComPasso => c in ROTULOS);
  const ritmo = form.ritmo && form.tipo ? (
    <View key="ritmo" style={[estilos.ritmo, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="suave">{rotuloDoRitmo(form.tipo)}</Texto>
      <Texto numerico style={estilos.valorDoRitmo}>{form.ritmo}</Texto>
    </View>
  ) : null;
  return (
    <EtapaDaJanela
      topo={(
        <>
          <IconeBotao Icone={X} rotulo="Fechar" moldura aoTocar={sair} />
          <Texto variante="titulo" nivel={1} style={estilos.titulo}>{alvo.titulo}</Texto>
        </>
      )}
      rodape={(
        <>
          {form.falha ? <MensagemDeErro erro={form.falha} /> : null}
          <Botao rotulo="Salvar cardio" tipo="acaoCheia" cheio style={estilos.salvar} carregando={form.salvando} aoTocar={form.salvar} />
        </>
      )}>
      {escolherTipo ? null : <Linha tipo={alvo.tipo} texto={`${rotuloDoTipo(alvo.tipo)} · ${quando}`} />}
      {escolherTipo && !alvo.dataEditavel ? <Linha tipo={form.tipo} texto={`${alvo.vinculo ? 'Do plano' : 'Por conta própria'} · ${quando}`} /> : null}
      {escolherTipo || alvo.dataEditavel ? (
        <View style={estilos.tipoEData}>
          {escolherTipo ? (
            <View style={estilos.meio}>
              <EscolhaSuspensa rotulo="Tipo de cardio" opcoes={OPCOES} valor={form.tipo} aoMudar={(t) => { if (t) form.mudarTipo(t); }} semBusca semEscolha="Escolher"
                erro={form.erros.tipo} ref={(no) => form.guardar('tipo', no)} />
            </View>
          ) : null}
          {alvo.dataEditavel ? (
            <View style={estilos.meio}><CampoData ref={(no) => form.guardar('data', no)} rotulo="Data" valor={form.data} aoMudar={form.mudarData} erro={form.erros.data} /></View>
          ) : null}
        </View>
      ) : null}
      {campos.flatMap((campo) => [<CampoComBotoes key={campo} form={form} campo={campo} />, ...(campo === 'distancia' ? [ritmo] : [])])}
      <EsforcoDoCardio valor={form.textos.esforco ? Number(form.textos.esforco) : null} aoMudar={(n) => form.mudar('esforco', n === null ? '' : String(n))} />
      {aviso}
    </EtapaDaJanela>
  );
}

function Linha({ tipo, texto }: { tipo: TipoDeRegistroDeCardio | null; texto: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <IconeDoCardio tipo={tipo} tamanho={20} cor={cores.textoSuave} />
      <Texto variante="suave" numerico>{texto}</Texto>
    </View>
  );
}

function CampoComBotoes({ form, campo }: { form: FormularioDoCardio; campo: CampoComPasso }) {
  const { nome, rotulo } = ROTULOS[campo];
  const unidade = campo === 'distancia' && form.tipo ? unidadeDaDistancia(form.tipo) ?? undefined : campo === 'inclinacao' ? '%' : undefined;
  const texto = form.textos[campo] ?? '';
  const atalhos = form.atalhosDe(campo);
  return (
    <View style={estilos.campo}>
      <View style={estilos.caixaEBotoes}>
        <View style={estilos.caixa}>
          <Campo ref={(no) => form.guardar(campo, no)} rotulo={rotulo} valor={texto} placeholder="—" grande mono sufixo={unidade} selectTextOnFocus
            aoMudar={(t) => form.mudar(campo, t)} erro={form.erros[campo]} erroSemTexto onBlur={() => form.conferir(campo, texto)}
            // O tempo aceita "40:00": o teclado numérico do celular não tem os dois pontos.
            keyboardType={campo === 'duracao' ? 'numbers-and-punctuation' : campo === 'andares' || unidade === 'm' ? 'number-pad' : 'decimal-pad'} />
        </View>
        {/* Alinhados à caixa, não ao rótulo. */}
        <View style={estilos.botoes}>
          <IconeBotao Icone={Minus} rotulo={`Diminuir ${nome}`} moldura aoTocar={() => form.ajustar(campo, -1)} />
          <IconeBotao Icone={Plus} rotulo={`Aumentar ${nome}`} moldura aoTocar={() => form.ajustar(campo, 1)} />
        </View>
      </View>
      {form.erros[campo] ? <MensagemDeErro erro={form.erros[campo]} /> : campo === 'duracao' && !texto ? <Texto variante="pequeno">Em minutos (40) ou 40:00.</Texto> : null}
      {atalhos.length ? (
        <View style={estilos.atalhos}>
          {atalhos.map((a) => (
            <Botao key={a.nome} tamanho="pequeno" tipo="secundario" rotulo={`${a.nome}: ${a.valor}`} rotuloAcessivel={`Usar em ${nome}. ${a.nome}: ${a.valor}`} aoTocar={() => form.mudar(campo, a.texto)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  titulo: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  tipoEData: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  meio: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  campo: { gap: espaco(0.5) },
  caixaEBotoes: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  caixa: { flex: 1, minWidth: 0 },
  botoes: { flexDirection: 'row', gap: espaco(0.5), height: ALVO_TOQUE + 8, alignItems: 'center' },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1) },
  ritmo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  valorDoRitmo: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24 },
  salvar: { minHeight: ALTURA_DO_BOTAO },
});
