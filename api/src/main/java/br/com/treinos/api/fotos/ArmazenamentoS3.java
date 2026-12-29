package br.com.treinos.api.fotos;

import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.annotation.PreDestroy;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.OptionalLong;

/**
 * Cliente S3 compatível com o R2 (e com o MinIO dos testes). PutObject, GetObject, HeadObject e DeleteObject, mais as URLs
 * pré-assinadas da mídia do treino (vídeo). Endereço em estilo de
 * caminho e soma de verificação "só quando exigida" (o R2 não aceita os somatórios adicionais que o SDK recente manda por
 * padrão). Cliente HTTP do JDK: o Netty e o Apache ficam fora do build.
 */
final class ArmazenamentoS3 implements ArmazenamentoDeFotos, AutoCloseable {

    private final S3Client s3;
    /** Só assina URL (a mídia do treino, D6); não faz chamada de rede. Mesmo endereço, região e credenciais do cliente. */
    private final S3Presigner presigner;
    private final String bucket;

    ArmazenamentoS3(FotosProperties p) {
        p.exigirCompleta();
        this.bucket = p.bucket();
        StaticCredentialsProvider credenciais = StaticCredentialsProvider.create(AwsBasicCredentials.create(p.chave(), p.segredo()));
        S3Configuration enderecoEmCaminho = S3Configuration.builder().pathStyleAccessEnabled(true).build();
        this.s3 = S3Client.builder()
                .endpointOverride(URI.create(p.endpoint()))
                .region(Region.of(p.regiao()))
                .credentialsProvider(credenciais)
                .serviceConfiguration(enderecoEmCaminho)
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .httpClientBuilder(UrlConnectionHttpClient.builder())
                .build();
        this.presigner = S3Presigner.builder()
                .endpointOverride(URI.create(p.endpoint()))
                .region(Region.of(p.regiao()))
                .credentialsProvider(credenciais)
                .serviceConfiguration(enderecoEmCaminho)
                .build();
    }

    @Override
    public void gravar(String chave, byte[] jpeg) {
        gravar(chave, jpeg, "image/jpeg");
    }

    @Override
    public void gravar(String chave, byte[] bytes, String contentType) {
        s3.putObject(PutObjectRequest.builder().bucket(bucket).key(chave).contentType(contentType)
                .contentLength((long) bytes.length).build(), RequestBody.fromBytes(bytes));
    }

    @Override
    public LinkAssinado urlParaBaixar(String chave, String nome, Duration validade) {
        return ler(GetObjectRequest.builder().bucket(bucket).key(chave)
                .responseContentDisposition("attachment; filename=\"" + nome + "\"").build(), validade);
    }

    @Override
    public byte[] ler(String chave) {
        try {
            return s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(chave).build()).asByteArray();
        } catch (NoSuchKeyException e) {
            throw new NaoEncontradoException("Foto não encontrada.");
        }
    }

    @Override
    public void apagar(String chave) {
        s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(chave).build());
    }

    @Override
    public LinkAssinado urlParaGravar(String chave, String contentType, long tamanho, Duration validade) {
        PresignedPutObjectRequest assinada = presigner.presignPutObject(PutObjectPresignRequest.builder()
                .signatureDuration(validade)
                .putObjectRequest(PutObjectRequest.builder().bucket(bucket).key(chave).contentType(contentType)
                        .contentLength(tamanho).build())
                .build());
        return new LinkAssinado(assinada.url().toString(), cabecalhosParaMandar(assinada.signedHeaders()), assinada.expiration());
    }

    @Override
    public LinkAssinado urlParaLer(String chave, Duration validade) {
        return ler(GetObjectRequest.builder().bucket(bucket).key(chave).build(), validade);
    }

    private LinkAssinado ler(GetObjectRequest pedido, Duration validade) {
        PresignedGetObjectRequest assinada = presigner.presignGetObject(GetObjectPresignRequest.builder()
                .signatureDuration(validade)
                .getObjectRequest(pedido)
                .build());
        return new LinkAssinado(assinada.url().toString(), cabecalhosParaMandar(assinada.signedHeaders()), assinada.expiration());
    }

    @Override
    public OptionalLong tamanhoDoObjeto(String chave) {
        try {
            Long tamanho = s3.headObject(HeadObjectRequest.builder().bucket(bucket).key(chave).build()).contentLength();
            return tamanho == null ? OptionalLong.empty() : OptionalLong.of(tamanho);
        } catch (NoSuchKeyException e) {
            return OptionalLong.empty();
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                return OptionalLong.empty();
            }
            throw e;
        }
    }

    @Override
    public byte[] lerInicio(String chave, int quantidade) {
        return s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(chave)
                .range("bytes=0-" + (quantidade - 1)).build()).asByteArray();
    }

    /** O que o cliente precisa mandar igual ao assinado: tudo menos o host e o tamanho (a pilha HTTP do cliente já mede o corpo). */
    private static Map<String, String> cabecalhosParaMandar(Map<String, List<String>> assinados) {
        Map<String, String> cabecalhos = new LinkedHashMap<>();
        assinados.forEach((nome, valores) -> {
            String minusculo = nome.toLowerCase(Locale.ROOT);
            if (!minusculo.equals("host") && !minusculo.equals("content-length") && !valores.isEmpty()) {
                cabecalhos.put("content-type".equals(minusculo) ? "Content-Type" : nome, String.join(",", valores));
            }
        });
        return cabecalhos;
    }

    @PreDestroy
    @Override
    public void close() {
        presigner.close();
        s3.close();
    }
}
