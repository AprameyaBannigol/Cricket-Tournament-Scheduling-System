package com.example.backend.validation;

import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/**
 * Decides what a rejected request tells people: the status, a message, and each invalid field. Every API
 * error handler uses it, whichever body shape it answers with, so the wording never differs; SQL never leaves.
 */
public final class ValidationResponses {

    private static final Logger log = LoggerFactory.getLogger(ValidationResponses.class);

    /** What to send back; fieldErrors is [{field, message}] and may be empty. */
    public record Outcome(HttpStatus status, String message, List<Map<String, String>> fieldErrors) {

        public ProblemDetail toProblemDetail() {
            ProblemDetail detail = ProblemDetail.forStatusAndDetail(status, message);
            if (!fieldErrors.isEmpty()) detail.setProperty("fieldErrors", fieldErrors);
            return detail;
        }
    }

    private ValidationResponses() {
    }

    public static Outcome badRequest(Exception exception, String fallback) {
        List<FieldProblem> problems = RequestProblems.of(exception);
        String fallbackMessage = exception instanceof IllegalArgumentException ? exception.getMessage() : fallback;
        HttpStatus status = exception instanceof InvalidFieldsException invalid && invalid.conflict()
            ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
        return new Outcome(status, RequestProblems.summary(problems, fallbackMessage), fieldErrors(problems));
    }

    // A known constraint names the field and the fix; anything else keeps the caller's generic message,
    // because the database's own text can contain table names and row values.
    public static Outcome databaseConflict(DataIntegrityViolationException exception, String fallback) {
        return DatabaseConstraintMessages.describe(exception)
            .map(known -> new Outcome(known.conflict() ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST, known.message(),
                fieldErrors(known.field() == null ? List.of() : List.of(new FieldProblem(known.field(), known.message())))))
            .orElseGet(() -> {
                log.warn("Unmapped database constraint violation: {}",
                    exception.getMostSpecificCause().getClass().getSimpleName());
                log.debug("Database constraint violation details", exception);
                return new Outcome(HttpStatus.CONFLICT, fallback, List.of());
            });
    }

    private static List<Map<String, String>> fieldErrors(List<FieldProblem> problems) {
        return problems.stream().filter(problem -> problem.field() != null)
            .map(problem -> Map.of("field", problem.field(), "message", problem.message())).toList();
    }
}
