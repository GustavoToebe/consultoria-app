//! Fala em texto com o tempo de cada palavra. O whisper costuma engolir "é..." e repetição e estica a palavra vizinha por cima
//! da pausa; por isso o começo e o fim de cada palavra são acertados pelo som de verdade.

use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::Erro;
use crate::programas::Programas;

/// Exercícios e técnicas que o whisper erra sem ajuda. No app sai do catálogo da consultoria; aceita só umas 200 palavras.
pub const VOCABULARIO: &str = "Aula de musculação. Supino reto, supino inclinado, remada curvada, remada cavalinho, levantamento terra, \
stiff, agachamento livre, agachamento búlgaro, hack, leg press, cadeira extensora, mesa flexora, panturrilha, elevação pélvica, \
puxada alta, barra fixa, desenvolvimento, elevação lateral, crucifixo, cross over, rosca direta, rosca scott, tríceps corda, \
tríceps testa, rest-pause, back off, drop set, cluster, bi-set, RIR.";

/// Passo da medida de volume, em segundos.
const PASSO: f64 = 0.01;
/// Silêncio que separa a palavra do que vem depois.
const SILENCIO: f64 = 0.22;

#[derive(Debug, Clone, Serialize)]
pub struct Palavra {
    pub id: u32,
    pub video: usize,
    pub texto: String,
    pub ini: f64,
    pub fim: f64,
    pub frase: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Modelo {
    Principal,
    Leve,
}

impl Modelo {
    fn arquivo(self) -> &'static str {
        match self {
            Modelo::Principal => "ggml-large-v3-turbo-q5_0.bin",
            Modelo::Leve => "ggml-small-q5_1.bin",
        }
    }

    fn alinhamento(self) -> &'static str {
        match self {
            Modelo::Principal => "large.v3.turbo",
            Modelo::Leve => "small",
        }
    }
}

/// Volume a cada 10 ms do WAV mono de 16 kHz que [`crate::medir::tirar_som`] gravou, e o limite entre silêncio e som.
pub struct Volume {
    pontos: Vec<f32>,
    limite: f32,
}

impl Volume {
    pub fn ler(wav: &Path) -> Result<Self, Erro> {
        let mut bytes = Vec::new();
        File::open(wav)?.read_to_end(&mut bytes)?;
        let inicio = bytes.windows(4).position(|j| j == b"data").map_or(bytes.len(), |i| i + 8);
        let amostras: Vec<f32> =
            bytes[inicio.min(bytes.len())..].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32).collect();
        Ok(Self::das_amostras(&amostras))
    }

    fn das_amostras(amostras: &[f32]) -> Self {
        let pontos: Vec<f32> =
            amostras.chunks(160).map(|b| (b.iter().map(|v| v * v).sum::<f32>() / b.len() as f32).sqrt()).collect();
        let mut ordem = pontos.clone();
        ordem.sort_by(f32::total_cmp);
        let em = |parte: f64| ordem.get((ordem.len() as f64 * parte) as usize).copied().unwrap_or(0.0);
        let (chao, voz) = (em(0.05).max(1.0), em(0.9));
        // Média geométrica puxada para o chão: funciona em sala quieta e com barulho de academia.
        let limite = (chao * (voz / chao).max(1.0).powf(0.35)).max(chao * 1.6);
        Self { pontos, limite }
    }

    fn soa(&self, t: f64) -> bool {
        self.pontos.get((t / PASSO) as usize).is_some_and(|v| *v > self.limite)
    }

    /// Primeiro instante com som em `[de, ate]`.
    fn primeiro_som(&self, de: f64, ate: f64) -> Option<f64> {
        passos(de, ate).find(|t| self.soa(*t))
    }

    /// Fim do som que começa em `de`: o primeiro silêncio de [`SILENCIO`] segundos, ou `ate`.
    fn fim_do_som(&self, de: f64, ate: f64) -> f64 {
        let mut ultimo = de;
        for t in passos(de, ate) {
            if self.soa(t) {
                ultimo = t + PASSO;
            } else if t - ultimo >= SILENCIO {
                return ultimo;
            }
        }
        ultimo.max(de + PASSO).min(ate)
    }

    /// Segundos com som em `[de, ate]`.
    pub fn som_em(&self, de: f64, ate: f64) -> f64 {
        passos(de, ate).filter(|t| self.soa(*t)).count() as f64 * PASSO
    }
}

fn passos(de: f64, ate: f64) -> impl Iterator<Item = f64> {
    let n = ((ate - de) / PASSO).max(0.0).round() as usize;
    (0..n).map(move |i| de + (i as f64 + 0.5) * PASSO)
}

/// Transcreve `fala{indice}.wav` e devolve as palavras numeradas a partir de `proximo`.
pub fn transcrever(
    p: &mut Programas,
    indice: usize,
    segundos: f64,
    modelo: Modelo,
    vocabulario: &str,
    proximo: (u32, u32),
) -> Result<Vec<Palavra>, Erro> {
    let pesos = p.pasta().join(modelo.arquivo()).to_string_lossy().trim_start_matches(r"\\?\").to_string();
    let nucleos = std::thread::available_parallelism().map_or(4, |n| (n.get() / 2).clamp(2, 8)).to_string();
    let (wav, saida) = (format!("fala{indice}.wav"), format!("texto{indice}"));
    let args = [
        "-m", &pesos, "-f", &wav, "-l", "pt", "-t", &nucleos, "-np", "-ojf", "-of", &saida,
        // O alinhamento por palavra não funciona com a atenção rápida, que vem ligada.
        "-nfa", "-dtw", modelo.alinhamento(), "--prompt", vocabulario, "--carry-initial-prompt",
    ];
    // Computador fraco: até 10 vezes a duração, mais a carga do modelo.
    p.rodar("whisper-cli", "fala em texto", &args, Duration::from_secs(120 + 10 * segundos as u64))?;
    let bruto = std::fs::read(p.trabalho.join(format!("{saida}.json")))?;
    // Um acento cortado entre dois pedaços vem quebrado: vira o sinal de substituição, sem derrubar o resto.
    let json = serde_json::from_str(&String::from_utf8_lossy(&bruto)).map_err(|_| Erro::Falhou("whisper-cli", None))?;
    let volume = Volume::ler(&p.trabalho.join(&wav))?;
    Ok(palavras(&json, indice, segundos, &volume, proximo))
}

fn palavras(json: &Value, video: usize, segundos: f64, volume: &Volume, (id, frase): (u32, u32)) -> Vec<Palavra> {
    let mut cruas: Vec<(String, f64)> = Vec::new();
    for trecho in json["transcription"].as_array().into_iter().flatten() {
        let mut nova = true;
        for pedaco in trecho["tokens"].as_array().into_iter().flatten() {
            let texto = pedaco["text"].as_str().unwrap_or("");
            if texto.starts_with("[_") || texto.trim().is_empty() {
                continue;
            }
            let alinhado = pedaco["t_dtw"].as_f64().filter(|t| *t >= 0.0).map(|t| t / 100.0);
            let ini = alinhado.unwrap_or_else(|| pedaco["offsets"]["from"].as_f64().unwrap_or(0.0) / 1000.0);
            match cruas.last_mut() {
                Some(ultima) if !nova && !texto.starts_with(' ') => ultima.0.push_str(texto),
                _ => cruas.push((texto.trim().to_string(), ini)),
            }
            nova = false;
        }
    }
    cruas.retain(|(t, _)| t.chars().any(char::is_alphanumeric));
    let mut prontas: Vec<Palavra> = Vec::new();
    let mut frase = frase;
    for (i, (texto, ini)) in cruas.iter().enumerate() {
        let ate = cruas.get(i + 1).map_or(segundos, |s| s.1).clamp(0.0, segundos);
        let anterior = prontas.last().map_or(0.0, |a: &Palavra| a.fim);
        let mut ini = ini.clamp(anterior, segundos);
        // O alinhamento marca o meio do ataque: volta até o silêncio, no máximo 150 ms.
        while ini - PASSO > anterior && volume.soa(ini - PASSO / 2.0) && cruas[i].1 - ini < 0.15 {
            ini -= PASSO;
        }
        let ini = volume.primeiro_som(ini, ate).unwrap_or(ini);
        let fim = volume.fim_do_som(ini, ate.max(ini + PASSO));
        if let Some(a) = prontas.last()
            && (a.texto.ends_with(['.', '!', '?', '…']) || ini - a.fim > 0.9)
        {
            frase += 1;
        }
        prontas.push(Palavra { id: id + i as u32, video, texto: texto.clone(), ini, fim, frase });
    }
    prontas
}

/// Fala é o que tem palavra em boa parte do tempo; o resto é cena.
pub fn e_fala(palavras: &[Palavra], segundos: f64) -> bool {
    let falado: f64 = palavras.iter().map(|p| p.fim - p.ini).sum();
    palavras.len() >= 5 && falado > 0.2 * segundos
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Som de 1 a 2 s e de 3 a 4 s.
    fn volume() -> Volume {
        Volume::das_amostras(
            &(0..80_000).map(|i| if (1..2).contains(&(i / 16_000)) || (3..4).contains(&(i / 16_000)) { 3000.0 } else { 20.0 })
                .collect::<Vec<_>>(),
        )
    }

    #[test]
    fn junta_os_pedacos_e_acerta_o_tempo_pelo_som() {
        let json = serde_json::json!({"transcription": [{"tokens": [
            {"text": "[_BEG_]", "t_dtw": -1, "offsets": {"from": 0}},
            {"text": " Sup", "t_dtw": 40, "offsets": {"from": 0}}, {"text": "ino", "t_dtw": 120, "offsets": {"from": 0}},
            {"text": ".", "t_dtw": 190, "offsets": {"from": 0}},
            {"text": " Desce", "t_dtw": 250, "offsets": {"from": 0}}]}]});
        let p = palavras(&json, 0, 5.0, &volume(), (10, 3));
        assert_eq!(p.iter().map(|p| p.texto.as_str()).collect::<Vec<_>>(), ["Supino.", "Desce"]);
        assert_eq!((p[0].id, p[1].id, p[0].frase, p[1].frase), (10, 11, 3, 4));
        assert!((p[0].ini - 1.0).abs() < 0.03 && (p[0].fim - 2.0).abs() < 0.03, "{p:?}");
        assert!((p[1].ini - 3.0).abs() < 0.03 && (p[1].fim - 4.0).abs() < 0.03, "{p:?}");
    }

    #[test]
    fn video_sem_fala_e_cena() {
        assert!(!e_fala(&[], 10.0));
    }
}
