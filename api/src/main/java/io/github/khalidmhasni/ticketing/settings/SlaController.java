package io.github.khalidmhasni.ticketing.settings;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings/sla")
class SlaController {

    private final SlaRepository slas;

    SlaController(SlaRepository slas) {
        this.slas = slas;
    }

    @GetMapping
    Sla get() {
        return slas.find();
    }

    @PutMapping
    Sla set(@Valid @RequestBody Sla sla) {
        slas.save(sla);
        return slas.find();
    }
}
