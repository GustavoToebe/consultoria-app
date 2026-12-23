import * as Clipboard from 'expo-clipboard';
import { AtSign, ClipboardList, Copy, Globe, MailCheck, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { dominioDeEmail, removerDominioDeEmail, salvarDominioDeEmail, verificarDominioDeEmail } from '../../api/rotas';
import type { DominioDeEmail, RegistroDns } from '../../api/tipos';
import {
  estadoDoDominio,
  normalizarNoEmail,
  TEXTOS_DO_ESTADO,
  validarDominioDeEmail,
  type ErrosDoDominio,
} from '../../dominio/dominioDeEmail';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FORMULARIO, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, separarErros, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

const TITULO = 'Domínio de e-mail';
const DESCRICAO = 'Envie os e-mails de cobrança pelo seu próprio domínio, como contato@suamarca.com.br.';

/** `/treinador/marca/dominio-de-email` (B6 de `docs/planos/contato-da-consultoria.md`). A guarda é a da Marca. */
export function TelaDominioDeEmail() {
  const { dados, erro, carregando, recarregar, definir } = useCarregar('dominio-de-email', () => dominioDeEmail());
  const { largura, aoMedir } = useFaixaDeLargura();
  const ladoALado = largura >= 2 * LARGURA_FORMULARIO + espaco(3);

  if (erro && codigoApi(erro) === 'DOMINIO_DE_EMAIL_INDISPONIVEL') {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo={TITULO} descricao={DESCRICAO} />
        <Vazio Icone={AtSign} nivel={1} titulo="Recurso desativado" texto="O domínio de e-mail próprio não está ativo nesta instalação do app." />
      </Tela>
    );
  }

  const colunas = (primeiro: ReactNode, segundo: ReactNode) => (
    <View onLayout={aoMedir} style={[estilos.blocos, ladoALado ? estilos.ladoALado : null]}>
      <View style={[estilos.coluna, ladoALado ? estilos.primeira : null]}>{primeiro}</View>
      <View style={[estilos.coluna, ladoALado ? estilos.segunda : null]}>{segundo}</View>
    </View>
  );

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo={TITULO} descricao={DESCRICAO} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto texto="Carregando o domínio de e-mail" /> : null}
      {dados && !dados.configurado ? colunas(<ComoFunciona />, <NovoDominio aoSalvar={definir} aoConflito={recarregar} />) : null}
      {dados?.configurado ? colunas(
        <DominioCadastrado key={dados.versao} dominio={dados} aoMudar={definir} aoRecarregar={recarregar} />,
        <RegistrosDns registros={dados.registros} />,
      ) : null}
    </Tela>
  );
}

function ComoFunciona() {
  return (
    <Cartao titulo="Como funciona" style={estilos.esticar} preencher>
      <ListaComIcones itens={[
        { icone: Globe, texto: 'Você precisa de um domínio seu, registrado em seu nome.' },
        { icone: ClipboardList, texto: 'Depois de cadastrar, copie os registros DNS para o painel onde o domínio está.' },
        { icone: MailCheck, texto: 'Verificado, o lembrete de cobrança e o aviso de pausa saem do seu endereço.' },
        { icone: ShieldCheck, texto: 'Até lá, ou se o envio falhar, eles saem pelo endereço da Overtraining.' },
      ]} />
    </Cartao>
  );
}

function NovoDominio({ aoSalvar, aoConflito }: { aoSalvar: (d: DominioDeEmail) => void; aoConflito: () => void }) {
  const { avisar } = useAviso();
  const [dominio, setDominio] = useState('');
  const [endereco, setEndereco] = useState('contato');
  const [erros, setErros] = useState<ErrosDoDominio>({});
  const [salvando, setSalvando] = useState(false);
  const exemplo = `${normalizarNoEmail(endereco) || 'contato'}@${normalizarNoEmail(dominio) || 'suamarca.com.br'}`;

  const cadastrar = async () => {
    const problemas = validarDominioDeEmail(dominio, endereco);
    setErros(problemas);
    if (Object.keys(problemas).length > 0) return;
    setSalvando(true);
    try {
      aoSalvar(await salvarDominioDeEmail({ dominio: normalizarNoEmail(dominio), endereco: normalizarNoEmail(endereco), versao: null }));
      avisar('Domínio cadastrado. Agora crie os registros DNS.', 'sucesso');
    } catch (e: unknown) {
      const { campos, geral } = separarErros(e, ['dominio', 'endereco']);
      setErros(campos);
      if (geral) avisar(geral, 'perigo');
      if (codigoApi(e) === 'CONFLITO_EDICAO') aoConflito();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao titulo="Seu domínio" style={estilos.esticar} preencher>
      <Campo rotulo="Domínio" valor={dominio} aoMudar={setDominio} erro={erros.dominio ?? null} placeholder="envio.suamarca.com.br"
        ajuda="Se o domínio já tem e-mail, prefira um subdomínio, como envio.suamarca.com.br." autoCapitalize="none" autoCorrect={false} />
      <Campo rotulo="Antes do @" valor={endereco} aoMudar={setEndereco} erro={erros.endereco ?? null} placeholder="contato"
        ajuda={`O aluno verá ${exemplo}.`} autoCapitalize="none" autoCorrect={false} />
      <LinhaDeAcoes>
        <Botao rotulo="Cadastrar domínio" tipo="primario" carregando={salvando} aoTocar={() => void cadastrar()} />
      </LinhaDeAcoes>
    </Cartao>
  );
}

/** Remonta a cada versão gravada (a `key` de quem usa): o campo volta ao que está no servidor. */
function DominioCadastrado({ dominio, aoMudar, aoRecarregar }: {
  dominio: DominioDeEmail; aoMudar: (d: DominioDeEmail) => void; aoRecarregar: () => void;
}) {
  const { avisar } = useAviso();
  const estado = estadoDoDominio(dominio) as keyof typeof TEXTOS_DO_ESTADO;
  const textos = TEXTOS_DO_ESTADO[estado];
  const [endereco, setEndereco] = useState(dominio.endereco ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'verificar' | 'salvar' | 'remover' | null>(null);
  const [confirmar, setConfirmar] = useState(false);

  const executar = async (qual: 'verificar' | 'salvar' | 'remover', acao: () => Promise<void>) => {
    setOcupado(qual);
    try {
      await acao();
    } catch (e: unknown) {
      const { campos, geral } = separarErros(e, ['endereco']);
      setErro(campos.endereco ?? null);
      if (geral) avisar(geral, 'perigo');
      if (codigoApi(e) === 'CONFLITO_EDICAO') aoRecarregar();
    } finally {
      setOcupado(null);
    }
  };

  const verificar = () => executar('verificar', async () => {
    const novo = await verificarDominioDeEmail();
    aoMudar(novo);
    const depois = TEXTOS_DO_ESTADO[estadoDoDominio(novo) as keyof typeof TEXTOS_DO_ESTADO];
    avisar(`Situação: ${depois.selo}.`, novo.situacao === 'VERIFICADO' ? 'sucesso' : 'neutro');
  });

  const salvar = () => {
    const problema = validarDominioDeEmail(dominio.dominio ?? '', endereco).endereco ?? null;
    setErro(problema);
    if (problema) return;
    void executar('salvar', async () => {
      aoMudar(await salvarDominioDeEmail({ dominio: dominio.dominio ?? '', endereco: normalizarNoEmail(endereco), versao: dominio.versao }));
      avisar('Endereço salvo.', 'sucesso');
    });
  };

  const remover = () => executar('remover', async () => {
    await removerDominioDeEmail(dominio.versao);
    setConfirmar(false);
    avisar('Domínio removido.', 'neutro');
    aoRecarregar();
  });

  return (
    <Cartao titulo={`${dominio.endereco}@${dominio.dominio}`} style={estilos.esticar} preencher acoes={<Selo texto={textos.selo} tipo={textos.tipo} />}>
      <Texto variante="suave">{textos.explicacao}</Texto>
      <Campo rotulo="Antes do @" valor={endereco} aoMudar={setEndereco} erro={erro} autoCapitalize="none" autoCorrect={false} />
      <LinhaDeAcoes>
        {textos.acao ? <Botao rotulo={textos.acao} tipo="primario" carregando={ocupado === 'verificar'} aoTocar={() => void verificar()} /> : null}
        {normalizarNoEmail(endereco) !== dominio.endereco ? (
          <Botao rotulo="Salvar endereço" tipo="secundario" carregando={ocupado === 'salvar'} aoTocar={salvar} />
        ) : null}
        <Botao rotulo="Remover domínio" tipo="perigoTexto" Icone={Trash2} aoTocar={() => setConfirmar(true)} />
      </LinhaDeAcoes>
      <PainelConfirmacao
        visivel={confirmar}
        titulo="Remover o domínio?"
        mensagem="Os e-mails voltam a sair pelo endereço da Overtraining. Para usar o domínio de novo, será preciso criar novos registros DNS."
        rotuloConfirmar="Remover"
        perigo
        carregando={ocupado === 'remover'}
        aoConfirmar={() => void remover()}
        aoCancelar={() => setConfirmar(false)}
      />
    </Cartao>
  );
}

function RegistrosDns({ registros }: { registros: RegistroDns[] }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const copiar = (texto: string) => {
    const recusada = () => avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo');
    // Na web o `setStringAsync` não rejeita quando o navegador recusa: resolve `false`.
    Clipboard.setStringAsync(texto).then((ok) => (ok === false ? recusada() : avisar('Copiado.', 'sucesso')), recusada);
  };

  return (
    <Cartao titulo="Registros DNS" style={estilos.esticar} preencher>
      {registros.length === 0 ? (
        <Texto variante="suave">O provedor não tem registros para este domínio. Remova o domínio e cadastre de novo.</Texto>
      ) : (
        <Texto variante="suave">Crie cada registro no painel do seu domínio. O nome é relativo ao domínio; alguns painéis completam o resto sozinhos.</Texto>
      )}
      {registros.map((r, i) => {
        const nome = `${r.tipo} ${r.finalidade}`.trim();
        return (
          <View key={`${r.tipo}-${r.nome}-${i}`} role="group" aria-label={`Registro ${nome}`}
            style={[estilos.registro, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
            <View style={estilos.linha}>
              <Texto variante="bloco" nivel={3} style={estilos.encolher}>{nome}</Texto>
              <Selo texto={r.verificado ? 'Conferido' : 'Pendente'} tipo={r.verificado ? 'sucesso' : 'neutro'} />
            </View>
            {([['Nome', r.nome], ['Valor', r.valor]] as const).map(([rotulo, valor]) => (
              <View key={rotulo} style={estilos.linha}>
                <View style={estilos.encolher}>
                  <Texto variante="pequeno" cor={cores.textoSuave}>{rotulo}</Texto>
                  <Texto selectable style={estilos.quebra}>{valor}</Texto>
                </View>
                <Botao rotulo="Copiar" rotuloAcessivel={`Copiar ${rotulo.toLowerCase()} do registro ${nome}`} tipo="secundario"
                  Icone={Copy} aoTocar={() => copiar(valor)} />
              </View>
            ))}
            {r.prioridade === null || r.prioridade === undefined ? null : (
              <Texto variante="pequeno" cor={cores.textoSuave}>Prioridade: {r.prioridade}</Texto>
            )}
          </View>
        );
      })}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
  ladoALado: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { minWidth: 0 },
  esticar: { flexGrow: 1 },
  primeira: { width: LARGURA_FORMULARIO, flexShrink: 0 },
  segunda: { flex: 1 },
  registro: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1) },
  linha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaco(1) },
  encolher: { flex: 1, minWidth: 0 },
  // Chave DKIM é uma palavra só: sem isto ela empurra o cartão para fora em 390 px (web).
  quebra: { wordBreak: 'break-all' } as object,
});
