package io.github.khalidmhasni.ticketing;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.CONTENT_TOO_LARGE;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;
import static org.springframework.http.HttpStatus.UNSUPPORTED_MEDIA_TYPE;

/** Attachments and ratings. Each test has its own entity and ticket. */
// Seconds. The client would wait forever for the rest of a download that is too short.
@Timeout(60)
class AttachmentTest extends ApiTest {

    private static final int MEGABYTE = 1024 * 1024;
    private static final String WORD =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    private static final String EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private static final String OPEN_TEXT = "application/vnd.oasis.opendocument.text";
    private static final byte[] TEXT = "Bonjour".getBytes(StandardCharsets.UTF_8);
    private static final long MISSING = 0;

    @Autowired
    private JdbcClient jdbc;

    @LocalServerPort
    private int port;

    private RestTestClient http;
    private final String agent = agent();
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private UUID entity;
    private long ticket;

    @BeforeEach
    void openTicket() {
        http = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
        entity = newEntity();
        attach(requesterId, requester, entity);
        ticket = create();
    }

    @Test
    void fileIsListedAndDownloadedAsItWas() {
        var before = json(get(path(ticket), requester));
        var pdf = pdf(700_000);

        var after = json(upload(ticket, requester, "تقرير \"نهائي\".pdf", pdf));

        assertThat(time(after, "updatedAt")).isAfter(time(before, "updatedAt"));
        assertThat(after.get("attachments")).hasSize(1);
        var file = after.get("attachments").get(0);
        assertThat(file.get("fileName").asString()).isEqualTo("تقرير نهائي.pdf");
        assertThat(file.get("contentType").asString()).isEqualTo("application/pdf");
        assertThat(file.get("size").asLong()).isEqualTo(pdf.length);
        assertThat(file.get("author").get("name").asString()).isEqualTo("Demandeur A");
        assertThat(file.get("internal").asBoolean()).isFalse();
        assertThat(json(get(path(ticket), agent)).get("attachments").get(0)).isEqualTo(file);

        var download = get(files(ticket) + "/" + file.get("id").asString(), agent).expectStatus().isOk()
                .expectHeader().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .expectHeader().contentLength(pdf.length)
                .expectHeader().valueEquals("X-Content-Type-Options", "nosniff")
                .expectHeader().valueEquals("Content-Security-Policy", "default-src 'none'; sandbox")
                .expectBody(byte[].class).returnResult();
        assertThat(download.getResponseBody()).isEqualTo(pdf);
        assertThat(download.getResponseHeaders().getCacheControl()).contains("no-store");
        var disposition = download.getResponseHeaders().getFirst("Content-Disposition");
        assertThat(disposition).startsWith("attachment; ").matches("\\p{ASCII}*");
        assertThat(ContentDisposition.parse(disposition).getFilename()).isEqualTo("تقرير نهائي.pdf");
    }

    static List<Arguments> acceptedFiles() {
        return List.of(
                arguments("application/pdf", ".pdf", pdf(20)),
                arguments("image/png", ".png", bytes("\u0089PNG\r\n\u001a\n...")),
                arguments("image/jpeg", ".jpg", bytes("\u00ff\u00d8\u00ff\u00e0...")),
                arguments("image/webp", ".webp", bytes("RIFF\4\0\0\0WEBPVP8 ")),
                arguments("text/plain", ".txt", "سلام\té\r\n🖨".getBytes(StandardCharsets.UTF_8)),
                // Split by the buffer of the reader
                arguments("text/plain", ".txt", ("a" + "é".repeat(20_000)).getBytes(StandardCharsets.UTF_8)),
                arguments(WORD, ".docx", office(WORD)),
                arguments(EXCEL, ".xlsx", office(EXCEL)),
                arguments(OPEN_TEXT, ".odt", openDocument(OPEN_TEXT)),
                arguments("application/vnd.oasis.opendocument.spreadsheet", ".ods",
                        openDocument("application/vnd.oasis.opendocument.spreadsheet")));
    }

    @ParameterizedTest
    @MethodSource("acceptedFiles")
    void typeComesFromTheContent(String type, String extension, byte[] content) {
        var file = json(upload(ticket, requester, "run.exe", content)).get("attachments").get(0);

        assertThat(file.get("contentType").asString()).isEqualTo(type);
        assertThat(file.get("fileName").asString()).isEqualTo("run.exe" + extension);
    }

    static List<byte[]> refusedFiles() {
        return Stream.concat(
                Stream.of("GIF89a\0", "MZ\u0090\0", "a\0b", "caf\u00e9", "\u001b[31m", "PK\3\4", "RIFF\4\0\0\0AVI ",
                        "<svg xmlns=\"http://www.w3.org/2000/svg\"/>", "\u00ef\u00bb\u00bf \n<!DOCTYPE html><p>",
                        "<HTML>", "<?xml version=\"1.0\"?><svg/>").map(AttachmentTest::bytes),
                Stream.of(
                        zip(List.of("a.txt")),
                        office("application/vnd.ms-word.document.macroEnabled"),
                        openDocument(OPEN_TEXT + "-template"),
                        // Reading the type of this one must not unpack all of it, nor find a type at its end
                        zip(List.of("[Content_Types].xml"), "\0".repeat(200 * MEGABYTE) + WORD + ".main+xml"),
                        // Too many entries
                        zip(Stream.concat(Stream.of("[Content_Types].xml"),
                                IntStream.range(0, 30_000).mapToObj(Integer::toString)).toList(),
                                WORD + ".main+xml"),
                        Arrays.copyOf(office(WORD), 200)))
                .toList();
    }

    @ParameterizedTest
    @MethodSource("refusedFiles")
    void otherTypesAreRefusedWhateverTheirName(byte[] content) {
        expectProblem(upload(ticket, requester, "rapport.pdf", content), UNSUPPORTED_MEDIA_TYPE);
        assertThat(json(get(path(ticket), requester)).get("attachments")).isEmpty();
    }

    @Test
    void fileNameCannotDoHarm() {
        var names = List.of(
                List.of("..%2F..%2Fetc%2Fpasswd", "passwd.txt"),
                List.of("C%3A%5CTemp%5Cnotes.TXT", "notes.txt"),
                List.of("a%0D%0ASet-Cookie%3A%20b%3Dc%22%3B.txt", "aSet-Cookie b=c;.txt"),
                // Shown as "facture_eta.txt" without the removal of the character that reverses the text
                List.of("facture_%E2%80%AEtxt.hta", "facture_txt.hta.txt"),
                List.of("rapport.csv", "rapport.csv"),
                List.of("%20.%20", "file.txt"),
                List.of("%F0%9F%96%A8".repeat(200) + ".txt", "🖨".repeat(100) + ".txt"),
                List.of("%D8%A7".repeat(255) + ".html", "ا".repeat(100) + ".txt"));
        for (var name : names) {
            var part = "Content-Disposition: form-data; name=\"file\"; filename*=UTF-8''" + name.getFirst();
            var file = json(send(ticket, requester, form(part, TEXT))).get("attachments").valueStream()
                    .reduce((first, second) -> second).orElseThrow();
            assertThat(file.get("fileName").asString()).isEqualTo(name.getLast());

            var headers = get(files(ticket) + "/" + file.get("id").asString(), requester)
                    .expectStatus().isOk().expectBody(byte[].class).returnResult().getResponseHeaders();
            assertThat(headers.getFirst("Set-Cookie")).isNull();
            assertThat(ContentDisposition.parse(headers.getFirst("Content-Disposition")).getFilename())
                    .isEqualTo(name.getLast());
        }
    }

    @Test
    void requesterCannotNoticeInternalFiles() {
        create();
        var before = json(get(path(ticket), requester));
        var list = json(get("/api/tickets", requester));

        var seen = json(uploadInternal(ticket, agent)).get("attachments").get(0);
        assertThat(seen.get("internal").asBoolean()).isTrue();
        for (int i = 1; i < 20; i++) {
            uploadInternal(ticket, agent).expectStatus().isOk();
        }
        expectProblem(uploadInternal(ticket, agent), CONFLICT);

        assertThat(json(get(path(ticket), requester))).isEqualTo(before);
        assertThat(json(get("/api/tickets", requester))).isEqualTo(list);
        for (var id : List.of(seen.get("id").asString(), UUID.randomUUID().toString())) {
            expectProblem(get(files(ticket) + "/" + id, requester), NOT_FOUND);
            expectProblem(delete(ticket, id, requester), NOT_FOUND);
        }
        expectProblem(uploadInternal(ticket, requester), FORBIDDEN);
        expectProblem(uploadInternal(MISSING, requester), FORBIDDEN);
        // The internal files do not use up the places of the requester
        upload(ticket, requester, "a.txt", TEXT).expectStatus().isOk();

        delete(ticket, seen.get("id").asString(), agent).expectStatus().isNoContent();
        var after = json(get(path(ticket), requester));
        delete(ticket, json(uploadInternal(ticket, agent)).get("attachments").get(0).get("id").asString(), agent)
                .expectStatus().isNoContent();
        assertThat(json(get(path(ticket), requester))).isEqualTo(after);
    }

    @Test
    void filesBelongToTheirTicketAndItsEntity() {
        var id = add(ticket, requester);
        var stranger = attachedRequester(newEntity());

        expectProblem(get(files(ticket) + "/" + id, null), UNAUTHORIZED);
        for (var number : List.of(ticket, MISSING)) {
            expectProblem(get(files(number) + "/" + id, stranger), NOT_FOUND);
            expectProblem(delete(number, id, stranger), NOT_FOUND);
            expectProblem(upload(number, stranger, "a.txt", TEXT), NOT_FOUND);
        }
        var own = json(post("/api/tickets", stranger, NEW_TICKET)).get("number").asLong();
        expectProblem(get(files(own) + "/" + id, stranger), NOT_FOUND);
        expectProblem(delete(own, id, stranger), NOT_FOUND);
        get(files(ticket) + "/" + id, attachedRequester(entity)).expectStatus().isOk();
    }

    @Test
    void onlyTheAuthorOrAnAdminDeletes() {
        var first = add(ticket, requester);
        var second = add(ticket, requester);
        expectProblem(delete(ticket, first, attachedRequester(entity)), FORBIDDEN);
        expectProblem(delete(ticket, first, agent), FORBIDDEN);

        delete(ticket, first, requester).expectStatus().isNoContent().expectBody().isEmpty();
        delete(ticket, second, admin()).expectStatus().isNoContent();

        expectProblem(get(files(ticket) + "/" + first, requester), NOT_FOUND);
        var seen = json(get(path(ticket), requester));
        assertThat(seen.get("attachments")).isEmpty();
        assertThat(seen.get("history").valueStream().map(entry -> entry.get("type").asString() + " " + entry.get("from").asString()))
                .endsWith("FILE_DELETED a.txt", "FILE_DELETED a.txt");
    }

    @Test
    void staffSeeWhoDeletedAnInternalFile() {
        var id = json(uploadInternal(ticket, agent)).get("attachments").get(0).get("id").asString();
        delete(ticket, id, agent).expectStatus().isNoContent();

        assertThat(json(get(path(ticket), agent)).get("history").valueStream().map(entry -> entry.get("type").asString()))
                .endsWith("INTERNAL_FILE_DELETED");
    }

    @Test
    void closedTicketKeepsItsFiles() {
        var id = add(ticket, requester);
        forceStatus("CLOSED");

        expectProblem(upload(ticket, requester, "a.txt", TEXT), CONFLICT);
        expectProblem(uploadInternal(ticket, agent), CONFLICT);
        expectProblem(delete(ticket, id, requester), CONFLICT);
        get(files(ticket) + "/" + id, requester).expectStatus().isOk();
    }

    @Test
    void simultaneousUploadsStopAtTwenty() throws Exception {
        for (int i = 0; i < 12; i++) {
            add(ticket, requester);
        }
        Callable<Integer> upload = () -> upload(ticket, requester, "a.txt", TEXT)
                .returnResult(String.class).getStatus().value();
        var statuses = new ArrayList<Integer>();
        try (var executor = Executors.newFixedThreadPool(16)) {
            for (var response : executor.invokeAll(Collections.nCopies(16, upload))) {
                statuses.add(response.get());
            }
        }
        assertThat(statuses).containsOnly(200, 409);
        assertThat(Collections.frequency(statuses, 200)).isEqualTo(8);
        assertThat(json(get(path(ticket), requester)).get("attachments")).hasSize(20);
    }

    @Test
    void sizeIsLimited() throws Exception {
        upload(ticket, requester, "a.pdf", pdf(10 * MEGABYTE)).expectStatus().isOk();
        for (var size : List.of(10 * MEGABYTE + 1, 30 * MEGABYTE)) {
            expectProblem(upload(ticket, requester, "a.pdf", pdf(size)), CONTENT_TOO_LARGE);
        }
        // A long value in place of a file would be read into memory
        expectProblem(send(ticket, requester, form("Content-Disposition: form-data; name=\"file\"",
                new byte[MEGABYTE])), CONTENT_TOO_LARGE);

        // Without a Content-Length
        var body = form("Content-Disposition: form-data; name=\"file\"; filename=\"a.pdf\"", pdf(12 * MEGABYTE));
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + files(ticket)))
                .header("Authorization", "Bearer " + requester)
                .header("Content-Type", "multipart/form-data; boundary=x")
                .POST(HttpRequest.BodyPublishers.ofInputStream(() -> new ByteArrayInputStream(body)))
                .build();
        try (var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(413);
            assertThat(response.headers().firstValue("Content-Type")).hasValue("application/problem+json");
        }
        assertThat(json(get(path(ticket), requester)).get("attachments")).hasSize(1);
    }

    @Test
    void brokenUploadIsRefused() {
        var file = "Content-Disposition: form-data; name=\"file\"; filename=\"a.txt\"";
        expectProblem(send(ticket, requester, form(file, new byte[0])), BAD_REQUEST);
        expectProblem(send(ticket, requester, form(file.replace("\"file\"", "\"other\""), TEXT)), BAD_REQUEST);
        expectProblem(send(ticket, requester, form("Content-Disposition: form-data; name=\"file\"", TEXT)),
                BAD_REQUEST);
        expectProblem(send(ticket, requester, bytes("--x\r\n" + file + "\r\n\r\ncut")), BAD_REQUEST);
        expectProblem(send(ticket, requester, new byte[0]), BAD_REQUEST);
        expectProblem(send(ticket, requester, TEXT, "multipart/form-data"), BAD_REQUEST);
        expectProblem(post(files(ticket), requester, "{}"), UNSUPPORTED_MEDIA_TYPE);
        expectProblem(send(ticket, null, form(file, TEXT)), UNAUTHORIZED);
        expectProblem(get(files(ticket) + "/abc", requester), BAD_REQUEST);
    }

    @Test
    void onlyThePersonWhoOpenedTheTicketRatesIt() {
        assertThat(json(get(path(ticket), requester)).get("rating").isNull()).isTrue();
        for (var status : List.of("NEW", "IN_PROGRESS", "WAITING")) {
            forceStatus(status);
            expectProblem(rate(requester, "{\"score\": 5}"), CONFLICT);
        }
        forceStatus("RESOLVED");
        for (var other : List.of(agent, admin(), attachedRequester(entity))) {
            expectProblem(rate(other, "{\"score\": 1}"), FORBIDDEN);
        }
        expectProblem(rate(attachedRequester(newEntity()), "{\"score\": 1}"), NOT_FOUND);
        for (var body : List.of("{}", "{\"score\": null}", "{\"score\": 0}", "{\"score\": 6}", "{\"score\": 4.9}",
                "{\"score\": 3, \"comment\": \"%s\"}".formatted("x".repeat(1001)))) {
            expectProblem(rate(requester, body), BAD_REQUEST);
        }

        var first = json(rate(requester, "{\"score\": 2, \"comment\": \"Trop long\"}")).get("rating");
        assertThat(first.get("score").asInt()).isEqualTo(2);
        assertThat(first.get("comment").asString()).isEqualTo("Trop long");
        forceStatus("CLOSED");
        var second = json(rate(requester, "{\"score\": 5}")).get("rating");
        assertThat(second.get("score").asInt()).isEqualTo(5);
        assertThat(second.get("comment").isNull()).isTrue();
        assertThat(time(second, "at")).isAfter(time(first, "at"));
        assertThat(json(get(path(ticket), agent)).get("rating")).isEqualTo(second);

        // It stays their ticket when they change entity
        attach(requesterId, requester, newEntity());
        rate(requester, "{\"score\": 1}").expectStatus().isOk();
    }

    private static final String NEW_TICKET = """
            {"category": "OTHER", "priority": "LOW", "subject": "Test", "description": "Test"}""";

    private long create() {
        return json(post("/api/tickets", requester, NEW_TICKET)).get("number").asLong();
    }

    private String add(long number, String token) {
        return json(upload(number, token, "a.txt", TEXT)).get("attachments").valueStream()
                .reduce((first, second) -> second).orElseThrow().get("id").asString();
    }

    /** As curl sends it: the name in UTF-8, quotes after a backslash. */
    private ResponseSpec upload(long number, String token, String name, byte[] content) {
        return send(number, token, form("Content-Disposition: form-data; name=\"file\"; filename=\"%s\""
                .formatted(name.replace("\"", "\\\"")), content));
    }

    private ResponseSpec uploadInternal(long number, String token) {
        var internal = bytes("--x\r\nContent-Disposition: form-data; name=\"internal\"\r\n\r\ntrue\r\n");
        return send(number, token, concat(internal,
                form("Content-Disposition: form-data; name=\"file\"; filename=\"a.txt\"", TEXT)));
    }

    private ResponseSpec send(long number, String token, byte[] body) {
        return send(number, token, body, "multipart/form-data; boundary=x");
    }

    private ResponseSpec send(long number, String token, byte[] body, String contentType) {
        return http.post().uri(files(number))
                .headers(headers -> {
                    if (token != null) {
                        headers.setBearerAuth(token);
                    }
                })
                .header("Content-Type", contentType)
                .body(body)
                .exchange();
    }

    private ResponseSpec delete(long number, String id, String token) {
        return call(HttpMethod.DELETE, files(number) + "/" + id, token, null);
    }

    private ResponseSpec rate(String token, String body) {
        return put(path(ticket) + "/rating", token, body);
    }

    private void forceStatus(String status) {
        jdbc.sql("UPDATE ticket SET status = ? WHERE number = ?").params(status, ticket).update();
    }

    private UUID newEntity() {
        return jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
    }

    private void attach(UUID user, String token, UUID entity) {
        get("/api/me", token).expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = ? WHERE id = ?").params(entity, user).update();
    }

    private String attachedRequester(UUID entity) {
        var id = UUID.randomUUID();
        var token = KEYCLOAK.token(id, "Demandeur B", "requester");
        attach(id, token, entity);
        return token;
    }

    private static String path(long number) {
        return "/api/tickets/" + number;
    }

    private static String files(long number) {
        return path(number) + "/attachments";
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }

    private static OffsetDateTime time(JsonNode node, String field) {
        return OffsetDateTime.parse(node.get(field).asString());
    }

    private static byte[] form(String partHeader, byte[] content) {
        return concat(("--x\r\n" + partHeader + "\r\n\r\n").getBytes(StandardCharsets.UTF_8), content,
                bytes("\r\n--x--\r\n"));
    }

    private static byte[] concat(byte[]... parts) {
        var all = new ByteArrayOutputStream();
        for (var part : parts) {
            all.writeBytes(part);
        }
        return all.toByteArray();
    }

    /** One byte per character. */
    private static byte[] bytes(String characters) {
        return characters.getBytes(StandardCharsets.ISO_8859_1);
    }

    /** Random after the signature, so that a piece out of order would be noticed. */
    private static byte[] pdf(int size) {
        var content = new byte[size];
        new Random(1).nextBytes(content);
        System.arraycopy(bytes("%PDF-1.7\n"), 0, content, 0, 9);
        return content;
    }

    /** Like LibreOffice, which puts the list of types last. */
    private static byte[] office(String type) {
        return zip(List.of("word/document.xml", "[Content_Types].xml"),
                "<Types><Override ContentType=\"%s.main+xml\"/></Types>".formatted(type));
    }

    private static byte[] openDocument(String type) {
        return concat(bytes("PK\3\4\24\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\10\0\0\0mimetype" + type),
                zip(List.of("content.xml")));
    }

    private static byte[] zip(List<String> names, String... content) {
        var file = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(file)) {
            for (var name : names) {
                zip.putNextEntry(new ZipEntry(name));
                if (name.startsWith("[")) {
                    zip.write(bytes(content[0]));
                }
            }
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        return file.toByteArray();
    }
}
