package io.github.khalidmhasni.ticketing.error;

import java.sql.SQLException;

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
        // Only check_version() raises this one: PostgreSQL itself is more precise.
        if (exception.getMostSpecificCause() instanceof SQLException cause && "23000".equals(cause.getSQLState())) {
            return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Changed by someone else. Read it again.");
        }
        log.warn("Request rejected by the database: {}", exception.getMostSpecificCause().getMessage());
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Unknown reference or invalid value.");
    }
}
