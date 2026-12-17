package com.example.backend.validation;

/** One problem with a request: the request field it belongs to (null for the whole request) and a message for people. */
public record FieldProblem(String field, String message) {
}
