//! Acha a série pelo movimento, sem mandar imagem a ninguém: repetição é a imagem voltando a ser igual a ela mesma de tempo em tempo.

use std::time::Duration;

use serde::Serialize;

use crate::Erro;
use crate::medir::{Video, entrada};
use crate::programas::Programas;

const LADO: usize = 32;
const PONTOS: usize = LADO * LADO;
const POR_SEGUNDO: f64 = 10.0;
/// Uma repetição dura de 0,8 a 6 s.
const RITMO: std::ops::RangeInclusive<usize> = 8..=60;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Serie {
    pub ini: f64,
    pub fim: f64,
    /// O pedaço escolhido, do tamanho pedido ou menor.
    pub melhor_ini: f64,
    pub melhor_fim: f64,
    /// Segundos por repetição, quando o ritmo é claro.
    pub repeticao: Option<f64>,
    /// De 0 a 1. Abaixo de 0,3 a tela pede para o treinador conferir.
    pub certeza: f64,
    /// Onde o movimento está na largura, de 0 a 1: guia o corte em pé.
    pub centro: f64,
}

pub struct Quadros {
    pontos: Vec<u8>,
    total: usize,
}

pub fn quadros(p: &mut Programas, video: &Video) -> Result<Quadros, Erro> {
    let mut args: Vec<String> = ["-hide_banner", "-v", "error", "-nostdin"].map(String::from).to_vec();
    args.extend(entrada(&video.caminho));
    let filtro = format!("fps={POR_SEGUNDO},scale={LADO}:{LADO}:flags=area,format=gray");
    args.extend(["-map", "0:v:0", "-an", "-vf", &filtro, "-f", "rawvideo", "-"].map(String::from));
    let pontos = p.rodar("ffmpeg", "movimento", &args, Duration::from_secs(60 + 4 * video.segundos as u64))?;
    Ok(Quadros { total: pontos.len() / PONTOS, pontos })
}

impl Quadros {
    fn quadro(&self, i: usize) -> &[u8] {
        &self.pontos[i * PONTOS..(i + 1) * PONTOS]
    }

    fn diferenca(&self, a: usize, b: usize) -> f32 {
        let soma: u32 = self.quadro(a).iter().zip(self.quadro(b)).map(|(x, y)| x.abs_diff(*y) as u32).sum();
        soma as f32 / PONTOS as f32
    }

    /// A série e o melhor pedaço de até `alvo` segundos dela.
    pub fn serie(&self, segundos: f64, alvo: f64) -> Serie {
        let n = self.total;
        let inteiro = Serie {
            ini: 0.0, fim: segundos, melhor_ini: ((segundos - alvo) / 2.0).max(0.0),
            melhor_fim: ((segundos + alvo) / 2.0).min(segundos), repeticao: None, certeza: 0.0, centro: 0.5,
        };
        if n < 20 {
            return inteiro;
        }
        let passo: Vec<f32> = (0..n).map(|i| if i == 0 { 0.0 } else { self.diferenca(i, i - 1) }).collect();
        let mut ordem = passo.clone();
        ordem.sort_by(f32::total_cmp);
        let (chao, alto) = (ordem[n / 20], ordem[n * 9 / 10]);
        // Troca de cena: salto muito acima do movimento normal. Nenhum pedaço passa por cima dela.
        let troca = (alto * 4.0).max(12.0);
        let mexe = chao + 0.2 * (alto - chao);
        let ate = |i: usize| self.soma_ate(&passo, i, troca, mexe);
        let somas: Vec<(f32, u32, u32)> = (0..=n).scan((0.0, 0, 0), |s, i| {
            if i > 0 { let (e, m, t) = ate(i - 1); s.0 += e; s.1 += m; s.2 += t; }
            Some(*s)
        }).collect();
        // Diferença entre cada quadro e o que vem `l` depois, acumulada: a média de qualquer janela sai em duas contas.
        let atrasos: Vec<Vec<f32>> = (1..=*RITMO.end()).map(|l| {
            let mut s = vec![0.0; n + 1];
            for i in 0..n { s[i + 1] = s[i] + if i + l < n { self.diferenca(i, i + l) } else { 0.0 }; }
            s
        }).collect();
        let tamanho = ((alvo * POR_SEGUNDO) as usize).min(n);
        let ritmo = |a: usize, tam: usize| -> (f32, usize) {
            let media = |l: usize| { let m = tam.saturating_sub(l); if m < 5 { f32::MAX } else { (atrasos[l - 1][a + m] - atrasos[l - 1][a]) / m as f32 } };
            RITMO.clone().filter(|l| l * 3 / 2 <= tam).map(|l| {
                // Cai no período certo e é alta na metade dele.
                let (volta, metade) = (media(l), media(l / 2));
                (if metade > mexe.max(0.5) { (1.0 - volta / metade).max(0.0) } else { 0.0 }, l)
            }).fold((0.0, 0), |m, x| if x.0 > m.0 + 0.03 { x } else { m })
        };
        let janela = |a: usize| {
            let b = a + tamanho;
            let mexendo = (somas[b].1 - somas[a].1) as f32 / tamanho as f32;
            if somas[b].2 > somas[(a + 1).min(b)].2 { return (0.0, 0, mexendo); }
            let (r, l) = ritmo(a, tamanho);
            (r * mexendo, l, mexendo)
        };
        let notas: Vec<(f32, usize, f32)> = (0..=n - tamanho).map(janela).collect();
        let Some((melhor, &(nota, volta, _))) = notas.iter().enumerate().max_by(|a, b| a.1.0.total_cmp(&b.1.0)) else { return inteiro };
        let clara = nota >= 0.3;
        let escolhida = if clara { melhor } else {
            // Sem ritmo claro: o pedaço que mais mexe, sem troca de cena; sem nenhum, o meio.
            (0..notas.len()).filter(|a| somas[a + tamanho].2 == somas[(a + 1).min(a + tamanho)].2)
                .max_by(|a, b| (somas[a + tamanho].0 - somas[*a].0).total_cmp(&(somas[b + tamanho].0 - somas[*b].0)))
                .unwrap_or((n - tamanho) / 2)
        };
        // Começa onde o movimento para (em cima ou embaixo), até meio segundo para cada lado.
        let comeco = (escolhida.saturating_sub(5)..=(escolhida + 5).min(n - tamanho))
            .filter(|a| somas[a + tamanho].2 == somas[(a + 1).min(a + tamanho)].2)
            .min_by(|a, b| passo[*a].total_cmp(&passo[*b])).unwrap_or(escolhida);
        let serve = |a: usize| notas[a].0 >= (nota * 0.6).max(0.18);
        let mut de = melhor;
        while clara && de > 0 && serve(de - 1) { de -= 1; }
        let mut fim = melhor;
        while clara && fim + 1 < notas.len() && serve(fim + 1) { fim += 1; }
        // As pontas da janela ainda pegam o parado: aperta até o primeiro e o último movimento.
        let (mut de, mut fim) = if clara { (de, fim + tamanho) } else { (comeco, comeco + tamanho) };
        while clara && de + 1 < fim && passo[de] < mexe { de += 1; }
        while clara && fim > de + 1 && passo[fim - 1] < mexe { fim -= 1; }
        let comeco = comeco.max(de);
        let acaba = (comeco + tamanho).min(fim).max(comeco + 10).min(n);
        let s = |i: usize| (i as f64 / POR_SEGUNDO).min(segundos);
        Serie {
            ini: s(de), fim: s(fim), melhor_ini: s(comeco), melhor_fim: s(acaba),
            repeticao: clara.then(|| volta as f64 / POR_SEGUNDO), certeza: nota.clamp(0.0, 1.0) as f64,
            centro: self.centro(comeco, acaba),
        }
    }

    fn soma_ate(&self, passo: &[f32], i: usize, troca: f32, mexe: f32) -> (f32, u32, u32) {
        let v = passo[i];
        (v.min(troca), (v > mexe) as u32, (v > troca) as u32)
    }

    fn centro(&self, de: usize, ate: usize) -> f64 {
        let mut colunas = [0u64; LADO];
        for i in de + 1..ate {
            for (j, (x, y)) in self.quadro(i).iter().zip(self.quadro(i - 1)).enumerate() {
                let d = x.abs_diff(*y) as u64;
                if d > 6 { colunas[j % LADO] += d; }
            }
        }
        let total: u64 = colunas.iter().sum();
        if total == 0 { return 0.5; }
        colunas.iter().enumerate().map(|(j, v)| (j as f64 + 0.5) * *v as f64).sum::<f64>() / total as f64 / LADO as f64
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Barra que sobe e desce a cada 2 s entre `de` e `ate`, parada no resto, na direita da imagem.
    fn barra(total: usize, de: usize, ate: usize) -> Quadros {
        let mut pontos = vec![30u8; total * PONTOS];
        for q in 0..total {
            let fase = if (de..ate).contains(&q) { ((q - de) as f64 * std::f64::consts::TAU / 20.0).cos() } else { 1.0 };
            let linha = (16.0 - 10.0 * fase) as usize;
            for y in linha..linha + 4 { for x in 20..30 { pontos[q * PONTOS + y * LADO + x] = 220; } }
        }
        Quadros { pontos, total }
    }

    #[test]
    fn acha_a_serie_entre_dois_parados() {
        let s = barra(250, 60, 180).serie(25.0, 6.0);
        assert!((s.ini - 6.0).abs() <= 1.0 && (s.fim - 18.0).abs() <= 1.0, "{s:?}");
        assert!(s.melhor_ini >= 5.5 && s.melhor_fim <= 18.5 && s.certeza > 0.5, "{s:?}");
        assert!((s.repeticao.unwrap() - 2.0).abs() < 0.25 && s.centro > 0.65, "{s:?}");
    }

    #[test]
    fn tudo_parado_pega_o_meio_e_diz_que_nao_sabe() {
        let s = barra(200, 0, 0).serie(20.0, 6.0);
        assert!(s.certeza < 0.3 && s.repeticao.is_none(), "{s:?}");
    }
}
