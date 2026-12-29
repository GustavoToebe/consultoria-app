import { anelDoCiclo, diaTemMarca, ROTULO_DO_FLUXO, ROTULO_DO_SINTOMA, SINTOMAS, type ConfigDoCiclo } from './cicloMenstrual';
import {
  alternar, alternarSintoma, botaoDoCiclo, criarFilaDoDia, diaEstaVazio, diaMarcado, motivoParaNaoSalvarPeriodo, periodoSelecionado,
  sugereInicio, type DiaMarcado,
} from './registroDoDiaDoCiclo';

const HOJE = '2027-01-03';
const config: ConfigDoCiclo = { momentos: [], duracaoHabitual: null, mostrarFases: true, hoje: HOJE };
const gestante: ConfigDoCiclo = { ...config, momentos: [{ tipo: 'GESTANTE', inicio: '2026-12-01' }] };
const periodo = (inicio: string, fim: string | null) => ({ inicio, fim });
// Ciclos de 28, 30 e 28 dias (o exemplo do plano).
const REGISTROS = [periodo('2026-10-01', '2026-10-05'), periodo('2026-10-29', '2026-11-02'), periodo('2026-11-28', '2026-12-02'),
  periodo('2026-12-26', '2026-12-30')];
const vazio = diaMarcado();
const leve = alternar(vazio, 'fluxo', 'LEVE');
const comColica = alternar(leve, 'colica', 'FORTE');
const comEnergia = alternar(comColica, 'energia', 'ALTA');

/** Fila com envios que só terminam quando o teste manda. */
function fila() {
  const envios: { data: string; id?: string; dia: DiaMarcado | 'APAGAR'; ok: () => Promise<void>; falha: () => Promise<void> }[] = [];
  const porta = (data: string, dia: DiaMarcado | 'APAGAR', id?: string) => new Promise<void>((resolve, reject) => {
    const assentar = () => new Promise<void>((r) => { setTimeout(r, 0); });
    envios.push({
      data, id, dia,
      ok: () => { resolve(); return assentar(); },
      falha: () => { reject(new Error('sem rede')); return assentar(); },
    });
  });
  let ids = 0;
  const f = criarFilaDoDia({
    gravar: (data, id, dia) => porta(data, dia, id),
    apagar: (data) => porta(data, 'APAGAR'),
    novoId: () => `id-${++ids}`,
    aoMudar: () => {},
  });
  return { f, envios };
}

describe('salvar o dia sozinho', () => {
  it('um envio por vez, e o seguinte leva só o último estado', async () => {
    const { f, envios } = fila();
    void f.marcar(HOJE, leve);
    void f.marcar(HOJE, comColica);
    void f.marcar(HOJE, comEnergia);
    expect(envios).toHaveLength(1);
    await envios[0].ok();
    expect(envios).toHaveLength(2);
    expect(envios[1].dia).toEqual(comEnergia);
    expect(envios[1].id).toBe(envios[0].id);
    expect(f.estado(HOJE)?.situacao).toBe('SALVANDO');
    await envios[1].ok();
    expect(f.estado(HOJE)?.situacao).toBe('SALVO');
    expect(envios).toHaveLength(2);
  });

  it('usa o id do dia já gravado e não mistura os dias', async () => {
    const { f, envios } = fila();
    void f.marcar(HOJE, comColica, { id: 'gravado', data: HOJE, fluxo: 'LEVE', colica: null, sintomas: [], observacao: null });
    void f.marcar('2027-01-02', leve);
    expect(envios.map((e) => e.id)).toEqual(['gravado', 'id-1']);
    await envios[1].falha();
    expect(f.estado('2027-01-02')?.situacao).toBe('ERRO');
    expect(f.estado(HOJE)?.situacao).toBe('SALVANDO');
  });

  it('falha só aparece se o que falhou era o último; tentar de novo reenvia', async () => {
    const { f, envios } = fila();
    void f.marcar(HOJE, leve);
    void f.marcar(HOJE, comColica);
    await envios[0].falha();
    expect(envios[1].dia).toEqual(comColica);
    await envios[1].falha();
    expect(f.estado(HOJE)).toMatchObject({ situacao: 'ERRO', dia: comColica });
    void f.tentarDeNovo(HOJE);
    await envios[2].ok();
    expect(f.estado(HOJE)).toMatchObject({ situacao: 'SALVO', erro: undefined });
    expect(envios[2].id).toBe(envios[0].id);
  });

  it('desfazer volta um passo, pela mesma fila; no primeiro registro do dia, apaga', async () => {
    const { f, envios } = fila();
    void f.marcar(HOJE, leve);
    await envios[0].ok();
    void f.marcar(HOJE, comColica);
    await envios[1].ok();
    expect(f.estado(HOJE)?.podeDesfazer).toBe(true);
    void f.desfazer(HOJE);
    expect(envios[2].dia).toEqual(leve);
    await envios[2].ok();
    expect(f.estado(HOJE)?.podeDesfazer).toBe(false);

    void f.marcar('2027-01-01', leve);
    await envios[3].ok();
    void f.desfazer('2027-01-01');
    expect(envios[4].dia).toBe('APAGAR');
  });

  it('dia sem nada marcado é apagado; "Sem cólica" conta como marca', async () => {
    const { f, envios } = fila();
    void f.marcar(HOJE, alternar(leve, 'fluxo', 'LEVE'));
    expect(envios[0].dia).toBe('APAGAR');
    expect(diaEstaVazio(alternar(vazio, 'colica', 'NENHUMA'))).toBe(false);
    expect(diaEstaVazio({ ...vazio, observacao: '  ' })).toBe(true);
    for (const campo of [{ energia: 'BAIXA' }, { sono: 'BOM' }, { humor: 'BEM' }] as const) {
      expect(diaEstaVazio({ ...vazio, ...campo })).toBe(false);
      expect(diaTemMarca(campo)).toBe(true);
    }
  });

  it('um toque marca e outro desmarca o sintoma', () => {
    const marcado = alternarSintoma(vazio, 'ONDAS_DE_CALOR');
    expect(marcado.sintomas).toEqual(['ONDAS_DE_CALOR']);
    expect(alternarSintoma(marcado, 'ONDAS_DE_CALOR').sintomas).toEqual([]);
  });
});

describe('escolhas do dia', () => {
  it('os três aposentados saem da escolha e continuam com rótulo', () => {
    expect(SINTOMAS).toHaveLength(9);
    expect(SINTOMAS).toEqual(expect.arrayContaining(['ONDAS_DE_CALOR', 'SUOR_NOTURNO']));
    for (const antigo of ['CANSACO', 'ALTERACAO_DO_SONO', 'ALTERACAO_DE_HUMOR']) {
      expect(SINTOMAS).not.toContain(antigo);
      expect(ROTULO_DO_SINTOMA[antigo]).toBeTruthy();
    }
    expect(ROTULO_DO_FLUXO.SANGRAMENTO_LEVE).toBe('Escape');
  });
});

describe('botão principal e sugestão de início', () => {
  it('começou, terminou, informar o fim', () => {
    expect(botaoDoCiclo([], config)).toEqual({ acao: 'COMECOU' });
    expect(botaoDoCiclo([periodo('2026-12-19', null)], config)?.acao).toBe('TERMINOU');
    expect(botaoDoCiclo([periodo('2026-12-18', null)], config)?.acao).toBe('INFORMAR_FIM');
    // Hoje já registrado, ou outro momento: não há o que oferecer; o período aberto continua podendo ser fechado.
    expect(botaoDoCiclo([periodo('2027-01-01', HOJE)], config)).toBeNull();
    expect(botaoDoCiclo([], gestante)).toBeNull();
    expect(botaoDoCiclo([periodo('2027-01-01', null)], gestante)?.acao).toBe('TERMINOU');
  });

  it('sugere só com fluxo, sem período aberto e sem cruzar outro', () => {
    expect(sugereInicio(REGISTROS, config, HOJE, leve)).toBe(true);
    expect(sugereInicio(REGISTROS, config, HOJE, alternar(vazio, 'colica', 'FORTE'))).toBe(false);
    expect(sugereInicio(REGISTROS, config, '2026-12-27', leve)).toBe(false);
    expect(sugereInicio(REGISTROS, config, '2026-12-20', leve)).toBe(false);
    expect(sugereInicio([periodo('2027-01-01', null)], config, HOJE, leve)).toBe(false);
    expect(sugereInicio(REGISTROS, gestante, HOJE, leve)).toBe(false);
  });
});

describe('seleção do período', () => {
  it('ordena os dois dias', () => {
    expect(periodoSelecionado('2027-01-03', '2027-01-01')).toEqual(periodo('2027-01-01', '2027-01-03'));
    expect(periodoSelecionado('2027-01-01', '2027-01-01')).toEqual(periodo('2027-01-01', '2027-01-01'));
  });

  it.each([
    ['dia futuro', '2027-01-02', '2027-01-04', config, /ainda não chegou/],
    ['mais de três anos', '2023-01-01', '2023-01-02', config, /três anos/],
    ['16 dias depois', '2026-11-03', '2026-11-19', config, /15 dias/],
    ['outro momento', '2027-01-01', '2027-01-02', gestante, /Ciclo natural/],
    ['cruza outro', '2026-12-30', '2027-01-01', config, /cruza/],
  ])('recusa: %s', (_caso, inicio, fim, c, motivo) => {
    expect(motivoParaNaoSalvarPeriodo(periodo(inicio as string, fim as string), REGISTROS, c as ConfigDoCiclo)).toMatch(motivo as RegExp);
  });

  it('aceita um período livre, com 15 dias depois do primeiro', () => {
    expect(motivoParaNaoSalvarPeriodo(periodo('2027-01-01', HOJE), REGISTROS, config)).toBeNull();
    expect(motivoParaNaoSalvarPeriodo(periodo('2026-11-03', '2026-11-18'), REGISTROS, config)).toBeNull();
  });
});

describe('anel do ciclo', () => {
  it('leva os arcos do último início ao fim da previsão', () => {
    const anel = anelDoCiclo(REGISTROS, config)!;
    expect(anel.leitura).toMatchObject({ diaDoCiclo: 9, fase: 'FOLICULAR' });
    expect(anel.motivo).toBeNull();
    expect(anel.arcos[0]).toMatchObject({ de: '2026-12-26', fase: 'MENSTRUAL' });
    expect(anel.arcos.at(-1)).toMatchObject({ de: '2027-01-23', ate: '2027-01-25', previsao: true });
    expect(anel.arcos.reduce((soma, a) => soma + a.dias, 0)).toBe(31);
  });

  it('sem fase diz o motivo, e outro momento não tem anel', () => {
    expect(anelDoCiclo(REGISTROS, gestante)).toBeNull();
    expect(anelDoCiclo([], config)).toMatchObject({ arcos: [], motivo: 'Quando começou sua última menstruação?' });
    expect(anelDoCiclo([REGISTROS[3]], config)).toMatchObject({ arcos: [], motivo: 'Registre mais ciclos para ver a previsão' });
    expect(anelDoCiclo(REGISTROS, { ...config, mostrarFases: false })?.motivo).toBe('As fases estimadas estão desligadas.');
    // Ciclos de 50 dias: há previsão, mas a duração está fora da faixa da fase.
    const longos = ['2026-08-01', '2026-09-20', '2026-11-09', '2026-12-29'].map((inicio) => periodo(inicio, inicio));
    const foraDaFaixa = 'A estimativa sai da faixa de 21 a 45 dias. Por isso não mostramos a fase.';
    expect(anelDoCiclo(longos, config)?.motivo).toBe(foraDaFaixa);
    // Ela informou 22 dias (dentro da faixa), mas a folga de 3 leva a janela a 19.
    expect(anelDoCiclo([REGISTROS[3]], { ...config, duracaoHabitual: 22 })?.motivo).toBe(foraDaFaixa);
  });
});
