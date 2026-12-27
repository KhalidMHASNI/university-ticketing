package io.github.khalidmhasni.ticketing.audit;

import jakarta.validation.constraints.Min;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AuditController {

    private final AuditLog audit;

    AuditController(AuditLog audit) {
        this.audit = audit;
    }

    @GetMapping("/api/audit")
    AuditPage list(@RequestParam(defaultValue = "0") @Min(0) int page) {
        return audit.findPage(page);
    }

    @GetMapping("/api/audit/reads")
    AuditPage listReads(@RequestParam(required = false) Long ticket, @RequestParam(defaultValue = "0") @Min(0) int page) {
        return audit.findReads(ticket, page);
    }
}
