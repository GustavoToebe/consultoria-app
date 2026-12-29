import type { Cardio, Receita, Serie } from '../api/tipos';
import { padraoDoProtocolo } from './cardio';
import { seriesDaReceita } from './editorTreino';
import { ABAS_DE_RECEITAS, ABAS_DE_RECEITAS_DE_CARDIO, abaInicial, avisoDasSeriesAtuais, contagemPorAba, filtrosDasReceitas, receitasDaLista, rotuloDeSubstituir } from './listaDeReceitas';
import { planoDaReceitaDeSeries } from './previaDoAluno';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { avisoDasMedidasDeFora, ehReceitaDeCardio, receitasDoExercicio, selosDaReceita, semAsMedidasDeFora, seriesParaOExercicio, tempoDaReceita } from './receitasDeCardio';

const continuo = (extra: Partial<Cardio> = {}): Cardio => ({ duracaoMin: 30, distanciaKm: null, ritmo: null, zona: 2, intervalos: null, ...extra });
const receita = (id: string, nome: string, series: Partial<Serie>[], extra: Partial<Receita> = {}): Receita => ({
  id, tipo: 'SERIES', origem: 'PADRAO', nome, descricao: null, ordem: 0, pastaId: null, versao: 0, conteudo: { series }, ...extra,
});
const bloco = (cardio: Cardio): Partial<Serie> => ({ tipo: null, cardio });

const LEVE = receita('leve', 'Leve', [bloco(continuo())]);
const TABATA = receita('tabata', 'Tiros curtos', [bloco(padraoDoProtocolo('CURTO'))]);
const SIT = receita('sit', 'Tiros no máximo', [bloco(padraoDoProtocolo('SIT'))], { origem: 'CONSULTORIA' });
const DOIS = receita('dois', 'Misto de blocos', [bloco(padraoDoProtocolo('CURTO')), bloco(continuo({ duracaoMin: 15 }))]);
const FORCA = receita('forca', 'Força', [{ tipo: 'WORKING' }]);
const MISTURADA = receita('misturada', 'Séries e cardio', [{ tipo: 'WORKING' }, bloco(continuo())]);
const TODAS = [LEVE, TABATA, SIT, DOIS, FORCA, MISTURADA];
const ids = (lista: readonly Receita[]) => lista.map((r) => r.id);
const deCardio = receitasDoExercicio(TODAS, { cardio: true, intervaladoLiberado: true });

describe('receitas de cardio e de séries', () => {
  it('nunca se misturam, e a que tem os dois não aparece em nenhuma', () => {
    expect(ids(deCardio)).toEqual(['leve', 'tabata', 'sit', 'dois']);
    const deSeries = receitasDoExercicio(TODAS, { cardio: false, intervaladoLiberado: true });
    expect(ids(deSeries)).toEqual(['forca']);
    // Busca e contagens partem da lista já separada.
    expect(contagemPorAba(deSeries, 'cardio', null, ABAS_DE_RECEITAS)).toEqual({ COMPLETAS: 0, PARTES: 0, CONSULTORIA: 0 });
    expect(contagemPorAba(deCardio, 'força', null, ABAS_DE_RECEITAS_DE_CARDIO)).toEqual({ PRONTAS: 0, CONSULTORIA: 0 });
    // Receita ainda sem série continua com as de séries.
    expect([{ series: [] }, null, { series: [bloco(continuo())] }].map(ehReceitaDeCardio)).toEqual([false, false, true]);
  });

  it('com o intervalado desligado, só as contínuas (o intervalado antigo também sai)', () => {
    const antigo = receita('antigo', 'Antigo', [bloco(continuo({ duracaoMin: null, intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 5 } }))]);
    expect(ids(receitasDoExercicio([...TODAS, antigo], { cardio: true, intervaladoLiberado: false }))).toEqual(['leve']);
  });

  it('abas Prontas e Da consultoria; abre em Prontas, ou na da consultoria se não sobrou nenhuma pronta', () => {
    expect(contagemPorAba(deCardio, '', null, ABAS_DE_RECEITAS_DE_CARDIO)).toEqual({ PRONTAS: 3, CONSULTORIA: 1 });
    expect(abaInicial(deCardio)).toBe('PRONTAS');
    expect(abaInicial([SIT])).toBe('CONSULTORIA');
    expect(abaInicial([FORCA])).toBe('PARTES');
  });

  it('chips só dos que existem, na ordem da folha, e a busca acha pelo protocolo e pela zona', () => {
    expect(filtrosDasReceitas(deCardio).map((f) => f.rotulo)).toEqual(['Todas', 'Contínuo', 'HIIT curto', 'SIT', 'Mais de um bloco']);
    expect(filtrosDasReceitas([LEVE]).map((f) => f.rotulo)).toEqual(['Todas', 'Contínuo']);
    const lista = (busca: string, filtro = 'TODOS') => ids(receitasDaLista(deCardio, { aba: 'PRONTAS', busca, filtro }));
    expect(lista('', 'CARDIO:VARIOS')).toEqual(['dois']);
    expect(lista('', 'CARDIO:CONTINUO')).toEqual(['leve', 'dois']);
    expect(lista('hiit de intervalo curto')).toEqual(['tabata', 'dois']);
    expect(lista('zona 2')).toEqual(['leve', 'dois']);
  });

  it('tempo e selos da linha', () => {
    const de = (r: Receita) => (r.conteudo as { series: Serie[] }).series.map((s) => s.cardio!);
    expect([LEVE, TABATA, DOIS].map((r) => tempoDaReceita(de(r)))).toEqual(['30 min', '~20 min', '~35 min']);
    expect(tempoDaReceita([continuo({ duracaoMin: null, distanciaKm: 5 })])).toBe('5 km');
    expect(tempoDaReceita([continuo({ duracaoMin: null, distanciaKm: 5 }), continuo()])).toBe('2 blocos');
    expect(selosDaReceita(de(DOIS))).toEqual(['HIIT curto', 'Contínuo']);
    expect(selosDaReceita([continuo(), continuo()])).toEqual(['Contínuo ×2']);
  });

  it('a medida que o exercício não usa não entra, e a pessoa é avisada', () => {
    const blocos = [continuo({ distanciaKm: 5, ritmo: '6 min/km' })];
    const entrar = (medidas: ('DISTANCIA' | 'RITMO')[] | null) => seriesParaOExercicio(seriesDaReceita({ series: blocos.map(bloco) }), medidas)[0].cardio;
    expect(entrar(['RITMO'])).toEqual(continuo({ ritmo: '6 min/km' }));
    expect(entrar([])).toEqual(continuo());
    expect(entrar(null)).toEqual(blocos[0]);
    expect(avisoDasMedidasDeFora(blocos, ['RITMO'])).toBe('Este exercício não usa distância: ela fica de fora.');
    expect(avisoDasMedidasDeFora(blocos, [])).toBe('Este exercício não usa distância nem ritmo: os dois ficam de fora.');
    expect(avisoDasMedidasDeFora([continuo({ duracaoMin: null, distanciaKm: 5 })], ['RITMO'])).toBe('Este exercício não usa distância: ela fica de fora. Escolha a duração depois de aplicar.');
    expect([avisoDasMedidasDeFora(blocos, null), avisoDasMedidasDeFora([continuo()], [])]).toEqual([null, null]);
    expect(semAsMedidasDeFora(blocos, [])).toBe(' sem a distância e o ritmo, que este exercício não usa');
    expect(semAsMedidasDeFora(blocos, null)).toBe('');
  });

  it('textos em blocos e a prévia do aluno num exercício de cardio', () => {
    expect([rotuloDeSubstituir(1, true), rotuloDeSubstituir(3, true), avisoDasSeriesAtuais(2, true)]).toEqual(['Substituir o bloco', 'Substituir os 3 blocos', 'Este exercício já tem 2 blocos.']);
    const modalidade = (r: Receita) => planoDaReceitaDeSeries({ id: r.id, nome: r.nome }, seriesDaReceita(r.conteudo), CONFIGURACAO_PADRAO).conteudo.sessoes[0].exercicios[0].modalidade;
    expect([modalidade(TABATA), modalidade(FORCA)]).toEqual(['CARDIO', null]);
  });
});
