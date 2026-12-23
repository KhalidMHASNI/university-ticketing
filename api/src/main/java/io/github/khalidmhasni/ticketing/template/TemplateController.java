package io.github.khalidmhasni.ticketing.template;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/templates")
class TemplateController {

    private final TemplateRepository templates;

    TemplateController(TemplateRepository templates) {
        this.templates = templates;
    }

    @GetMapping
    List<Template> list() {
        return templates.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Template create(@Valid @RequestBody Template template) {
        return templates.create(template);
    }

    @PutMapping("/{id}")
    Template update(@PathVariable UUID id, @Valid @RequestBody Template template) {
        return templates.update(id, template).orElseThrow(TemplateController::unknown);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        if (!templates.delete(id)) {
            throw unknown();
        }
    }

    private static ResponseStatusException unknown() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown ready-made reply");
    }
}
