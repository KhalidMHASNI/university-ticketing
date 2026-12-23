package io.github.khalidmhasni.ticketing.attachment;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;

import org.springframework.web.multipart.MultipartFile;

/** The files that are accepted. The content decides; the name only has to agree with it. */
enum FileType {
    PDF("application/pdf", "pdf"),
    PNG("image/png", "png"),
    JPEG("image/jpeg", "jpg", "jpeg"),
    WEBP("image/webp", "webp"),
    TEXT("text/plain", "txt", "csv", "log", "md"),
    DOCX("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"),
    XLSX("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
    ODT("application/vnd.oasis.opendocument.text", "odt"),
    ODS("application/vnd.oasis.opendocument.spreadsheet", "ods");

    private static final int MAX_NAME_LENGTH = 100;
    private static final int MAX_ZIP_DIRECTORY = 1 << 20;
    private static final int ZIP_END_LENGTH = 22;

    /** Control and invisible characters (some reverse the direction of text), and those Windows refuses. */
    private static final Pattern UNSAFE_IN_NAME = Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}<>:\"|?*]+");
    private static final Pattern MARKUP = Pattern.compile("(?i)[\\s\\uFEFF]*<(!doctype|\\?xml|html|svg)\\b");

    final String mediaType;
    private final List<String> extensions;

    FileType(String mediaType, String... extensions) {
        this.mediaType = mediaType;
        this.extensions = List.of(extensions);
    }

    static Optional<FileType> of(MultipartFile file) throws IOException {
        String start;
        try (var content = file.getInputStream()) {
            // One character per byte
            start = new String(content.readNBytes(128), StandardCharsets.ISO_8859_1);
        }
        if (start.startsWith("%PDF-")) {
            return Optional.of(PDF);
        }
        if (start.startsWith("\u0089PNG\r\n\u001a\n")) {
            return Optional.of(PNG);
        }
        if (start.startsWith("\u00ff\u00d8\u00ff")) {
            return Optional.of(JPEG);
        }
        if (start.startsWith("RIFF") && start.startsWith("WEBP", 8)) {
            return Optional.of(WEBP);
        }
        if (start.startsWith("PK\u0003\u0004")) {
            return ofZip(start, file);
        }
        return isText(file) ? Optional.of(TEXT) : Optional.empty();
    }

    /**
     * The name to keep: no path, nothing that hides or breaks it, and an extension that fits the content.
     * Without the last rule, "invoice.hta" would pass as plain text and run when opened after the download.
     */
    String safeName(String original) {
        var name = original == null ? "" : original.substring(
                Math.max(original.lastIndexOf('/'), original.lastIndexOf('\\')) + 1);
        name = UNSAFE_IN_NAME.matcher(name).replaceAll("").strip().replaceAll("^[. ]+|[. ]+$", "");
        var dot = name.lastIndexOf('.');
        var extension = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        var fits = extensions.contains(extension);
        var base = fits ? name.substring(0, dot) : name;
        base = base.substring(0, base.offsetByCodePoints(0,
                Math.min(MAX_NAME_LENGTH, base.codePointCount(0, base.length()))));
        return (base.isBlank() ? "file" : base) + "." + (fits ? extension : extensions.getFirst());
    }

    /** OpenDocument files begin with an uncompressed entry that holds their type; Office files list it in an entry. */
    private static Optional<FileType> ofZip(String start, MultipartFile file) throws IOException {
        for (var type : List.of(ODT, ODS)) {
            if (start.startsWith("mimetype" + type.mediaType + "PK", 30)) {
                return Optional.of(type);
            }
        }
        var copy = Files.createTempFile("upload", ".zip");
        try {
            file.transferTo(copy);
            var contentTypes = readContentTypes(copy);
            return List.of(DOCX, XLSX).stream()
                    .filter(type -> contentTypes.contains(type.mediaType + ".main+xml"))
                    .findFirst();
        } catch (ZipException | EOFException exception) {
            return Optional.empty();
        } finally {
            Files.delete(copy);
        }
    }

    /** Reads this one entry and no more than its first megabyte, however much the file would unpack to. */
    private static String readContentTypes(Path path) throws IOException {
        if (!hasSmallDirectory(path)) {
            return "";
        }
        try (var zip = new ZipFile(path.toFile())) {
            var entry = zip.getEntry("[Content_Types].xml");
            if (entry == null) {
                return "";
            }
            try (var content = zip.getInputStream(entry)) {
                return new String(content.readNBytes(1 << 20), StandardCharsets.UTF_8);
            }
        }
    }

    /** ZipFile keeps the whole list of entries in memory, so its length is checked first. */
    private static boolean hasSmallDirectory(Path path) throws IOException {
        try (var file = new RandomAccessFile(path.toFile(), "r")) {
            var end = new byte[ZIP_END_LENGTH];
            file.seek(Math.max(0, file.length() - ZIP_END_LENGTH));
            file.readFully(end);
            var record = ByteBuffer.wrap(end).order(ByteOrder.LITTLE_ENDIAN);
            return record.getInt(0) == 0x06054b50 && Integer.compareUnsigned(record.getInt(12), MAX_ZIP_DIRECTORY) <= 0;
        }
    }

    private static boolean isText(MultipartFile file) throws IOException {
        try (InputStream content = file.getInputStream();
                var reader = new InputStreamReader(content, StandardCharsets.UTF_8.newDecoder())) {
            var characters = CharBuffer.allocate(8192);
            for (var first = true; reader.read(characters) >= 0; first = false) {
                characters.flip();
                if (first && MARKUP.matcher(characters).lookingAt()
                        || characters.chars().anyMatch(c -> c < ' ' && "\t\n\r\f".indexOf(c) < 0 || c == 0x7f)) {
                    return false;
                }
                characters.clear();
            }
            return true;
        } catch (CharacterCodingException exception) {
            return false;
        }
    }
}
