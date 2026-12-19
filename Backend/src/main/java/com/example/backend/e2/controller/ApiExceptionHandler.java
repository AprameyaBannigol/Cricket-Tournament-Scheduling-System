package com.example.backend.e2.controller;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponse;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authorization.AuthorizationDeniedException;

import com.example.backend.e2.service.DuplicateScheduleVersionException;
import com.example.backend.e2.service.ScheduleConflictException;
import com.example.backend.validation.ValidationResponses;

import jakarta.persistence.EntityNotFoundException;

@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(AuthorizationDeniedException.class)
    public ResponseEntity<Map<String, Object>> forbidden(AuthorizationDeniedException exception) {
        return response(HttpStatus.FORBIDDEN, "Access denied");
    }

    @ExceptionHandler(EntityNotFoundException.class)
    public ResponseEntity<Map<String, Object>> notFound(EntityNotFoundException exception) {
        return response(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(DuplicateScheduleVersionException.class)
    public ResponseEntity<Map<String, Object>> duplicate(DuplicateScheduleVersionException exception) {
        return response(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler({ ScheduleConflictException.class })
    public ResponseEntity<Map<String, Object>> conflictFreeScheduleRequired(ScheduleConflictException exception) {
        Map<String, Object> body = responseBody(HttpStatus.UNPROCESSABLE_CONTENT, exception.getMessage());
        body.put("issues", exception.getIssues());
        return ResponseEntity.unprocessableContent().body(body);
    }

    @ExceptionHandler({
        IllegalArgumentException.class,
        MethodArgumentNotValidException.class,
        MethodArgumentTypeMismatchException.class,
        HttpMessageNotReadableException.class,
        MissingServletRequestParameterException.class
    })
    public ResponseEntity<Map<String, Object>> badRequest(Exception exception) {
        return response(ValidationResponses.badRequest(exception, "Invalid request"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> dataIntegrity(DataIntegrityViolationException exception) {
        return response(ValidationResponses.databaseConflict(exception, "The change conflicts with existing data"));
    }

    // Spring's own web exceptions (unknown route 404, wrong method 405, wrong media type 415,
    // ResponseStatusException) already carry the right status, so keep it instead of reporting 500.
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> unexpected(Exception exception) {
        if (exception instanceof ErrorResponse errorResponse && errorResponse.getStatusCode().is4xxClientError()) {
            HttpStatusCode code = errorResponse.getStatusCode();
            HttpStatus status = HttpStatus.valueOf(code.value());
            String message = exception instanceof ResponseStatusException statusException
                    && statusException.getReason() != null ? statusException.getReason() : status.getReasonPhrase();
            return ResponseEntity.status(code).headers(errorResponse.getHeaders()).body(responseBody(status, message));
        }
        log.error("Unhandled exception while processing an API request", exception);
        return response(HttpStatus.INTERNAL_SERVER_ERROR,
            "An unexpected server error occurred");
    }

    private ResponseEntity<Map<String, Object>> response(ValidationResponses.Outcome outcome) {
        Map<String, Object> body = responseBody(outcome.status(), outcome.message());
        if (!outcome.fieldErrors().isEmpty()) body.put("fieldErrors", outcome.fieldErrors());
        return ResponseEntity.status(outcome.status()).body(body);
    }

    private ResponseEntity<Map<String, Object>> response(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(responseBody(status, message));
    }

    private Map<String, Object> responseBody(HttpStatus status, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("timestamp", LocalDateTime.now());
        body.put("status", status.value());
        body.put("error", status.getReasonPhrase());
        body.put("message", message);
        return body;
    }
}
