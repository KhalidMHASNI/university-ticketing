package io.github.khalidmhasni.ticketing.attachment;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.audit.AuditLog;
import io.github.khalidmhasni.ticketing.ticket.Caller;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** Files are streamed both ways: neither an upload nor a slow download holds a whole file in memory. */
@RestController
@RequestMapping("/api/tickets/{number}/attachments")
class AttachmentController {

    private static final int PIECE = 256 * 1024;

    private final AttachmentService attachments;
    private final AttachmentRepository repository;
    private final UserRepository users;
    private final VirusScanner scanner;
    private final AuditLog audit;

    AttachmentController(AttachmentService attachments, AttachmentRepository repository, UserRepository users,
            VirusScanner scanner, AuditLog audit) {
        this.attachments = attachments;
        this.repository = repository;
        this.users = users;
        this.scanner = scanner;
        this.audit = audit;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    TicketDetail add(@AuthenticationPrincipal Jwt token, @PathVariable long number, @RequestParam MultipartFile file,
            @RequestParam(defaultValue = "false") boolean internal) throws IOException {
        var caller = Caller.of(token, users);
        // Checked before the lookup: the answer must not depend on whether the ticket exists.
        if (internal && !caller.isStaff()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Internal files are for agents");
        }
        if (file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The file is empty");
        }
        var type = FileType.of(file).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "Accepted: PDF, PNG, JPEG, WebP, plain text, DOCX, XLSX, ODT, ODS"));
        scanner.check(file);
        try (var content = file.getInputStream()) {
            return attachments.add(caller, number, type.safeName(file.getOriginalFilename()), type, internal,
                    content, file.getSize());
        }
    }

    @GetMapping("/{id}")
    void download(@AuthenticationPrincipal Jwt token, @PathVariable long number, @PathVariable UUID id,
            HttpServletResponse response) throws IOException {
        var caller = Caller.of(token, users);
        var file = attachments.get(caller, number, id);
        audit.addRead(caller.id(), "/api/tickets/%d/attachments/%s".formatted(number, id), number);
        // Before the headers, so that a failure can still be answered with an error.
        var start = repository.read(id, 0, PIECE);
        response.setContentType(MediaType.APPLICATION_OCTET_STREAM_VALUE);
        response.setContentLengthLong(file.size());
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(file.fileName(), StandardCharsets.UTF_8).build().toString());
        // Spring Security adds nosniff and no-store.
        response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        var out = response.getOutputStream();
        out.write(start);
        for (long offset = PIECE; offset < file.size(); offset += PIECE) {
            out.write(repository.read(id, offset, PIECE));
        }
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt token, @PathVariable long number, @PathVariable UUID id) {
        attachments.delete(Caller.of(token, users), number, id);
    }
}
