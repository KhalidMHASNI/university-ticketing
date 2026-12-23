package io.github.khalidmhasni.ticketing.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MultipartException;

@RestControllerAdvice
class UploadErrorHandler {

    /** Spring answers uploads that are too large; without this, one that cannot be read would be a 500. */
    @ExceptionHandler
    ProblemDetail unreadable(MultipartException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "The upload cannot be read.");
    }
}
