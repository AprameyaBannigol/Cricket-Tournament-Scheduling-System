package com.example.backend.validation;

import java.util.ArrayList;
import java.util.List;

/** Collects every problem with a request, then throws them together. */
public final class FieldChecks {

    private final List<FieldProblem> problems = new ArrayList<>();

    public static FieldChecks of(CheckedRequest request) {
        FieldChecks checks = new FieldChecks();
        request.check(checks);
        return checks;
    }

    public FieldChecks rejectIf(boolean invalid, String field, String message) {
        if (invalid) problems.add(new FieldProblem(field, message));
        return this;
    }

    /** True when both values are present and the first is larger: used for "cannot exceed" rules. */
    public static boolean exceeds(Number value, Number limit) {
        return value != null && limit != null && value.doubleValue() > limit.doubleValue();
    }

    public List<FieldProblem> problems() {
        return List.copyOf(problems);
    }

    public void throwIfAny() {
        if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
    }
}
