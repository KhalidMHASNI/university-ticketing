package io.github.khalidmhasni.ticketing.article;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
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

import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.user.Role;

@RestController
@RequestMapping("/api/articles")
class ArticleController {

    private final ArticleRepository articles;
    private final ProposalRepository proposals;

    ArticleController(ArticleRepository articles, ProposalRepository proposals) {
        this.articles = articles;
        this.proposals = proposals;
    }

    @GetMapping
    List<Article> list(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "") @Size(max = 100) String q,
            @RequestParam(required = false) Category category) {
        return articles.find(q, category, Role.of(token).orElseThrow() == Role.ADMIN);
    }

    /** An article made from a proposal, which has then done its work. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Article create(@Valid @RequestBody Article article, @RequestParam(required = false) UUID proposal) {
        // Two administrators may have opened the same one
        if (proposal != null && !proposals.delete(proposal)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The proposal was dealt with already");
        }
        return articles.create(article);
    }

    @PutMapping("/{id}")
    Article update(@PathVariable UUID id, @Valid @RequestBody Article article) {
        return articles.update(id, article).orElseThrow(ArticleController::unknown);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        if (!articles.delete(id)) {
            throw unknown();
        }
    }

    private static ResponseStatusException unknown() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown article");
    }
}
