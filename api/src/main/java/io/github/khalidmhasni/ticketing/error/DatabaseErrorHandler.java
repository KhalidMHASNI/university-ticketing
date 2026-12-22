package io.github.khalidmhasni.ticketing.error;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class DatabaseErrorHandler {

    private static final Logger log = LoggerFactory.getLogger(DatabaseErrorHandler.class);

    /** The database has the last word on input: ids that do not exist, characters it cannot store. */
    @ExceptionHandler
    ProblemDetail rejectedByDatabase(DataIntegrityViolationException exception) {
        log.warn("Request rejected by the database: {}", exception.getMostSpecificCause().getMessage());
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Unknown reference or invalid value.");
    }
}
