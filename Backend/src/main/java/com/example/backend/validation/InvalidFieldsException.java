package com.example.backend.validation;

import java.util.List;

/**
 * Thrown when a request has one or more invalid fields. It is an IllegalArgumentException, so code that
 * already handles those keeps working; the API error handlers also return every problem as fieldErrors.
 */
public class InvalidFieldsException extends IllegalArgumentException {

    private final transient List<FieldProblem> problems;
    private final boolean conflict;

    public InvalidFieldsException(List<FieldProblem> problems) {
        this(problems, false);
    }

    private InvalidFieldsException(List<FieldProblem> problems, boolean conflict) {
        super(String.join(" ", problems.stream().map(FieldProblem::message).toList()));
        this.problems = List.copyOf(problems);
        this.conflict = conflict;
    }

    /** The value clashes with saved data, such as a name already in use: reported as 409, not 400. */
    public static InvalidFieldsException conflict(String field, String message) {
        return new InvalidFieldsException(List.of(new FieldProblem(field, message)), true);
    }

    public boolean conflict() {
        return conflict;
    }

    public List<FieldProblem> problems() {
        return problems;
    }
}
