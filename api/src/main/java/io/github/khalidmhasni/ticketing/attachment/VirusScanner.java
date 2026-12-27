package io.github.khalidmhasni.ticketing.attachment;

import java.io.BufferedOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/** Asks ClamAV about a file before it is stored. Off without app.virus-scan.host; with it, no answer means no upload. */
@Component
class VirusScanner {

    private static final Logger log = LoggerFactory.getLogger(VirusScanner.class);

    private static final int CONNECT_TIMEOUT = 3000;
    private static final int READ_TIMEOUT = 30_000;

    private final String host;
    private final int port;

    VirusScanner(@Value("${app.virus-scan.host:}") String host, @Value("${app.virus-scan.port}") int port) {
        this.host = host;
        this.port = port;
    }

    void check(MultipartFile file) {
        if (host.isBlank()) {
            return;
        }
        String answer;
        try {
            answer = ask(file);
        } catch (IOException exception) {
            answer = exception.toString();
        }
        if (answer.endsWith(" FOUND")) {
            log.warn("An upload was refused, it contains a virus: {}", answer);
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "The file contains a virus");
        }
        if (!answer.equals("stream: OK")) {
            log.error("An upload was refused, the virus scanner did not check it: {}", answer);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The file cannot be checked for viruses now");
        }
    }

    /** The command INSTREAM: pieces, each after its length, and a length of 0 at the end. */
    private String ask(MultipartFile file) throws IOException {
        try (var socket = new Socket(); var content = file.getInputStream()) {
            socket.connect(new InetSocketAddress(host, port), CONNECT_TIMEOUT);
            socket.setSoTimeout(READ_TIMEOUT);
            var out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));
            out.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));
            for (var piece = content.readNBytes(8192); piece.length > 0; piece = content.readNBytes(8192)) {
                out.writeInt(piece.length);
                out.write(piece);
            }
            out.writeInt(0);
            out.flush();
            return new String(socket.getInputStream().readNBytes(1000), StandardCharsets.UTF_8).replace("\0", "").strip();
        }
    }
}
