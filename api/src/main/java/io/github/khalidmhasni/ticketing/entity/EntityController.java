package io.github.khalidmhasni.ticketing.entity;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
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
@RequestMapping("/api/entities")
class EntityController {

    private final EntityRepository entities;

    EntityController(EntityRepository entities) {
        this.entities = entities;
    }

    @GetMapping
    List<EntityToEdit> list() {
        return entities.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    EntityToEdit create(@Valid @RequestBody EntityNames names) {
        return entities.create(names);
    }

    @PutMapping("/{id}")
    EntityToEdit update(@PathVariable UUID id, @Valid @RequestBody EntityNames names) {
        return entities.update(id, names)
                .orElseThrow(EntityController::unknown);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        try {
            if (!entities.delete(id)) {
                throw unknown();
            }
        } catch (DataIntegrityViolationException inUse) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The entity still has people or tickets");
        }
    }

    private static ResponseStatusException unknown() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown entity");
    }

    record EntityToEdit(UUID id, String nameFr, String nameAr, String nameEn, int version) {
    }

    /** The version of a new one is ignored. */
    record EntityNames(
            @NotBlank @Size(max = 150) String nameFr,
            @NotBlank @Size(max = 150) String nameAr,
            @NotBlank @Size(max = 150) String nameEn,
            Integer version) {
    }
}
