//! O que cada vídeo é: tamanho já girado, duração, cor e som.

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::programas::Programas;
use crate::{Erro, HZ};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Video {
    /// Fora de qualquer saída: caminho e nome de arquivo não vão a log nem à IA.
    #[serde(skip)]
    pub caminho: PathBuf,
    pub largura: u32,
    pub altura: u32,
    pub girado: bool,
    pub segundos: f64,
    pub qps: f64,
    pub quadro_variavel: bool,
    pub codec: String,
    pub hdr: bool,
    pub tem_som: bool,
    pub gravado_em: Option<String>,
}

/// `file:` e a lista curta de protocolos: um vídeo não consegue mandar o programa buscar nada na rede.
pub fn entrada(caminho: &Path) -> Vec<String> {
    let sem_prefixo = caminho.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    vec!["-protocol_whitelist".into(), "file,pipe".into(), "-i".into(), format!("file:{sem_prefixo}")]
}

pub fn medir(p: &mut Programas, indice: usize, caminho: &Path) -> Result<Video, Erro> {
    let ruim = Erro::VideoInvalido(indice);
    let caminho = caminho.canonicalize().map_err(|_| ruim.clone())?;
    let mut args: Vec<String> = ["-v", "error", "-of", "json", "-show_format", "-show_streams"].map(String::from).to_vec();
    args.extend(entrada(&caminho));
    let json = p.rodar("ffprobe", "medir", &args, Duration::from_secs(60)).map_err(|_| ruim.clone())?;
    ler(&serde_json::from_slice(&json).map_err(|_| ruim.clone())?, caminho).ok_or(ruim)
}

fn ler(v: &Value, caminho: PathBuf) -> Option<Video> {
    let faixas = v["streams"].as_array()?;
    let imagem = faixas.iter().find(|s| s["codec_type"] == "video" && s["disposition"]["attached_pic"] != 1)?;
    let giro = imagem["side_data_list"]
        .as_array()
        .and_then(|l| l.iter().find_map(|d| d["rotation"].as_f64()))
        .unwrap_or(0.0);
    let girado = (giro.abs() as i64 % 180) == 90;
    let (l, a) = (imagem["width"].as_u64()? as u32, imagem["height"].as_u64()? as u32);
    let (largura, altura) = if girado { (a, l) } else { (l, a) };
    let texto = |t: &Value| t.as_str().and_then(|s| s.parse::<f64>().ok());
    let segundos = texto(&imagem["duration"]).or_else(|| texto(&v["format"]["duration"]))?;
    let (real, media) = (fracao(&imagem["r_frame_rate"])?, fracao(&imagem["avg_frame_rate"]).unwrap_or(0.0));
    if largura < 16 || altura < 16 || segundos.is_nan() || segundos < 0.2 {
        return None;
    }
    Some(Video {
        caminho,
        largura,
        altura,
        girado,
        segundos,
        qps: media,
        quadro_variavel: (real - media).abs() > 0.02 * real,
        codec: imagem["codec_name"].as_str()?.to_string(),
        hdr: matches!(imagem["color_transfer"].as_str(), Some("arib-std-b67" | "smpte2084")),
        tem_som: faixas.iter().any(|s| s["codec_type"] == "audio"),
        gravado_em: v["format"]["tags"]["creation_time"].as_str().map(String::from),
    })
}

fn fracao(v: &Value) -> Option<f64> {
    let (n, d) = v.as_str()?.split_once('/')?;
    let r = n.parse::<f64>().ok()? / d.parse::<f64>().ok()?;
    r.is_finite().then_some(r)
}

/// Som de trabalho em arquivo cru (`som{n}.raw`, dois canais de 16 bits) e o do whisper (`fala{n}.wav`), no tempo da imagem.
pub fn tirar_som(p: &mut Programas, indice: usize, video: &Video) -> Result<(), Erro> {
    let mut args: Vec<String> = ["-hide_banner", "-v", "error", "-y", "-nostdin"].map(String::from).to_vec();
    args.extend(entrada(&video.caminho));
    let mapa = |filtro: &str| ["-map".to_string(), "0:a:0".into(), "-vn".into(), "-af".into(), filtro.into()];
    args.extend(mapa(&format!("aresample={HZ}:async=1:first_pts=0")));
    args.extend(["-ac", "2", "-f", "s16le"].map(String::from));
    args.push(format!("som{indice}.raw"));
    args.extend(mapa("aresample=16000:async=1:first_pts=0"));
    args.extend(["-ac", "1", "-c:a", "pcm_s16le"].map(String::from));
    args.push(format!("fala{indice}.wav"));
    p.rodar("ffmpeg", "tirar o som", &args, Duration::from_secs(60 + video.segundos as u64)).map(drop)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_iphone_girado_em_hdr_com_quadro_variavel() {
        let v = serde_json::json!({
            "streams": [
                {"codec_type": "audio"},
                {"codec_type": "video", "codec_name": "hevc", "width": 3840, "height": 2160, "duration": "12.5",
                 "r_frame_rate": "60/1", "avg_frame_rate": "5400/97", "color_transfer": "arib-std-b67",
                 "side_data_list": [{"side_data_type": "Display Matrix", "rotation": -90}]}],
            "format": {"duration": "12.6", "tags": {"creation_time": "2026-12-20T10:00:00Z"}}});
        let m = ler(&v, PathBuf::new()).unwrap();
        assert_eq!((m.largura, m.altura, m.girado), (2160, 3840, true));
        assert!(m.hdr && m.quadro_variavel && m.tem_som);
        assert_eq!(m.segundos, 12.5);
    }

    #[test]
    fn recusa_o_que_nao_e_video() {
        assert!(ler(&serde_json::json!({"streams": [{"codec_type": "audio"}]}), PathBuf::new()).is_none());
    }
}
