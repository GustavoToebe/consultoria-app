import { CircleAlert, ListPlus, ListX, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import { conferirMobilidade, mobilidadeLida, mudarItemLido, secoesConferidas, type MobilidadeLida } from '../../dominio/conferirMobilidade';
import { lerMobilidadeDeTexto, modoDeTrazer, SECOES_MAXIMAS, secoesQueCabem, textoDoResumo } from '../../dominio/importarMobilidadeDeTexto';
import type { ConteudoMobilidade, SecaoMobilidade } from '../../dominio/mobilidade';
import { contarConferencia } from '../../dominio/trazerPronto';
import { lerTextoDoArquivo } from '../../servicos/importacaoAssistida';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { formulario } from '../importacao/formularioDaImportacao';
import { FolhaTrazerPronto } from '../importacao/trazerPronto/FolhaTrazerPronto';
import { PassoConferir } from '../importacao/trazerPronto/PassoConferir';

const EXEMPLO = 'Aquecimento\n1. Gato-camelo – 2x10\n2. Rotação torácica: 10 repetições cada lado\n\nMobilidade de quadril\n- 90/90 de quadril 2x8\nhttps://youtu.be/…';
const NADA_NO_TEXTO = 'Nenhum item reconhecido. Ponha o nome da seção numa linha e os itens nas seguintes (ex.: “Alongamento de posterior 3x30s”).';
const PARTE_NAO_LIDA = 'Parte do arquivo não foi lida (página sem texto ou arquivo longo demais). Confira.';

/**
 * "Trazer pronto" do editor de mobilidade: a janela é a `FolhaTrazerPronto`; aqui, a mobilidade lida e o que se corrige nela.
 * O arquivo passa só pela extração de texto no servidor (sem IA e sem guardar); quem reconhece é o mesmo leitor do texto colado.
 */
export function FolhaTrazerMobilidade({ conteudo, aoTrazer, aoFechar }: {
  conteudo: ConteudoMobilidade;
  aoTrazer: (secoes: SecaoMobilidade[]) => void;
  aoFechar: () => void;
}) {
  const { pode, migracaoAssistidaHabilitada } = useSessao();
  const [lida, setLida] = useState<MobilidadeLida | null>(null);
  // Os campos abertos: os itens sem prescrição já nascem abertos; o resto, pelo "Editar".
  const [abertos, setAbertos] = useState<string[]>([]);
  const mudar = (fn: (l: MobilidadeLida) => MobilidadeLida) => setLida((l) => l && fn(l));

  const grupos = lida ? conferirMobilidade(lida) : [];
  const ignorados = lida?.ignorados ?? [];
  const contagem = contarConferencia(grupos, ignorados);
  const prontas = lida ? secoesConferidas(lida) : [];
  const resumo = textoDoResumo({ secoes: prontas.length, itens: contagem.entram });
  const cabem = secoesQueCabem(conteudo, prontas.length);
  const sobram = prontas.length - cabem;
  const naoReconhecidas = lida?.ignoradas.length ?? 0;

  return (
    <FolhaTrazerPronto<MobilidadeLida>
      titulo="Trazer mobilidade pronta"
      rotuloDoTexto="Texto da mobilidade"
      exemplo={EXEMPLO}
      semIA
      // A mesma regra da rota `ler-texto`.
      comArquivo={migracaoAssistidaHabilitada && (pode('TREINO_ALTERAR') || pode('MODELO_ALTERAR'))}
      espera={null}
      avisoDaBiblioteca={null}
      lerTexto={(texto) => {
        const leitura = lerMobilidadeDeTexto(texto);
        return leitura.resumo.itens > 0 ? mobilidadeLida(leitura) : null;
      }}
      nadaNoTexto={NADA_NO_TEXTO}
      lerArquivo={async (arquivo) => {
        const { texto, incompleto } = await lerTextoDoArquivo(await formulario(arquivo));
        const leitura = lerMobilidadeDeTexto(texto);
        if (!leitura.resumo.itens) throw new RecusaDaLeitura('Não encontramos itens de mobilidade neste arquivo. Tente colar o texto.');
        return mobilidadeLida(leitura, incompleto ? [PARTE_NAO_LIDA] : []);
      }}
      aoLer={(l) => { setLida(l); setAbertos(l.secoes.flatMap((s) => s.itens).filter((i) => !i.prescricao).map((i) => i.uid)); }}
      contagem={contagem}
      resumo={resumo}
      comoEntra={[
        { icone: ListPlus, texto: modoDeTrazer(conteudo) === 'SUBSTITUIR' ? 'O editor está vazio: vira o conteúdo.' : 'As seções entram no fim das que já existem.' },
        ...(sobram > 0 ? [{ icone: ListX, tom: 'aviso' as const, texto: `O limite é de ${SECOES_MAXIMAS} seções: ${sobram === 1 ? 'a última fica' : `as últimas ${sobram} ficam`} de fora.` }] : []),
        ...(contagem.pendentes ? [{ icone: CircleAlert, tom: 'aviso' as const, texto: contagem.pendentes === 1 ? '1 item ainda tem dúvida: dá para acertar no editor.' : `${contagem.pendentes} itens ainda têm dúvida: dá para acertar no editor.` }] : []),
        ...(naoReconhecidas ? [{ icone: ListX, texto: naoReconhecidas === 1 ? '1 linha não reconhecida fica de fora.' : `${naoReconhecidas} linhas não reconhecidas ficam de fora.` }] : []),
        { icone: Undo2, texto: 'Dá para desfazer. Nada é publicado: confira e salve.' },
      ]}
      impedimento={prontas.length > 0 && cabem === 0 ? `Já há ${SECOES_MAXIMAS} seções, o máximo.` : null}
      conferencia={(
        <PassoConferir resumo={resumo} grupos={grupos} ignorados={ignorados} avisos={lida?.avisos ?? []} naoReconhecidas={lida?.ignoradas ?? []}
          sugestaoDe={() => null}
          campos={(item) => {
            const i = abertos.includes(item.uid) ? lida?.secoes.flatMap((s) => s.itens).find((x) => x.uid === item.uid) : null;
            return i ? (
              <View style={estilos.campos}>
                <Campo rotulo="Nome" rotuloAcessivel={`Nome: ${item.termo}`} valor={i.nome} maxLength={120}
                  aoMudar={(nome) => mudar((l) => mudarItemLido(l, i.uid, { nome }))} />
                <Campo rotulo="Prescrição" rotuloAcessivel={`Prescrição: ${item.termo}`} valor={i.prescricao} maxLength={120} ajuda="Ex.: 2x10 cada lado"
                  autoCapitalize="none" autoCorrect={false} aoMudar={(prescricao) => mudar((l) => mudarItemLido(l, i.uid, { prescricao }))} />
              </View>
            ) : null;
          }}
          editar={(item) => (abertos.includes(item.uid) ? null : { rotulo: 'Editar', aoTocar: () => setAbertos((a) => [...a, item.uid]) })}
          aoEscolher={null}
          aoIgnorar={(uid) => mudar((l) => ({ ...l, ignorados: l.ignorados.includes(uid) ? l.ignorados.filter((u) => u !== uid) : [...l.ignorados, uid] }))}
          lembrar={null} />
      )}
      aoTrazer={() => aoTrazer(prontas.slice(0, cabem))}
      aoFechar={aoFechar} />
  );
}

const estilos = StyleSheet.create({
  campos: { width: 240, maxWidth: '100%', gap: espaco(1) },
});
