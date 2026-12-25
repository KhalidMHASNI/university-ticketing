package io.github.khalidmhasni.ticketing.service;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.user.Role;

@RestController
@RequestMapping("/api/services")
class ServiceController {

    private final ServiceRepository services;

    ServiceController(ServiceRepository services) {
        this.services = services;
    }

    @GetMapping
    List<Service> list(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "false") boolean all) {
        return services.findAll(all && Role.of(token).orElseThrow() == Role.ADMIN);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Service create(@Valid @RequestBody Service service) {
        rejectUnevenPoints(service);
        return services.create(service);
    }

    @PutMapping("/{id}")
    Service update(@PathVariable UUID id, @Valid @RequestBody Service service) {
        rejectUnevenPoints(service);
        return services.update(id, service)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown service"));
    }

    /** An agent asks for a point and the requester reads it in another language, so each one needs its translations. */
    private static void rejectUnevenPoints(Service service) {
        if (service.points().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The hint must have as many lines in each language");
        }
    }
}
