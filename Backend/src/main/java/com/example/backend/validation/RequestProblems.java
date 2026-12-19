package com.example.backend.validation;

import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;

import jakarta.validation.ConstraintViolation;
import tools.jackson.core.JacksonException;

/**
 * Turns a rejected request into a list of problems people can act on: every invalid field, with a message
 * that names the field, in the order the request declares its fields. Messages never include the rejected
 * value's internals, SQL or stack traces.
 */
public final class RequestProblems {

    private RequestProblems() {
    }

    /** The problems behind a 400 response, or an empty list when the exception has no field details. */
    public static List<FieldProblem> of(Exception exception) {
        if (exception instanceof InvalidFieldsException invalid) return invalid.problems();
        if (exception instanceof MethodArgumentNotValidException invalid) return of(invalid.getBindingResult());
        if (exception instanceof HttpMessageNotReadableException unreadable) return unreadable(unreadable);
        return List.of();
    }

    /** The message for a 400 response: every problem, or the fallback when there are none. */
    public static String summary(List<FieldProblem> problems, String fallback) {
        return problems.isEmpty() ? fallback
            : String.join(" ", problems.stream().map(FieldProblem::message).distinct().toList());
    }

    static List<FieldProblem> of(BindingResult result) {
        List<FieldProblem> problems = new ArrayList<>();
        for (FieldError error : result.getFieldErrors()) problems.add(new FieldProblem(error.getField(), message(error)));
        result.getGlobalErrors().forEach(error -> problems.add(new FieldProblem(null, error.getDefaultMessage())));
        // Rules that compare fields run too, so a form with several mistakes reports all of them at once.
        if (result.getTarget() instanceof CheckedRequest request) {
            FieldChecks.of(request).problems().stream()
                .filter(problem -> problems.stream().noneMatch(seen -> seen.field() != null && seen.field().equals(problem.field())))
                .forEach(problems::add);
        }
        List<String> order = result.getTarget() != null && result.getTarget().getClass().isRecord()
            ? Arrays.stream(result.getTarget().getClass().getRecordComponents()).map(RecordComponent::getName).toList()
            : List.of();
        problems.sort(Comparator.comparingInt(problem -> position(order, problem.field())));
        return problems.stream().distinct().toList();
    }

    private static int position(List<String> order, String field) {
        if (field == null) return Integer.MAX_VALUE;
        int index = order.indexOf(field.split("[.\\[]", 2)[0]);
        return index < 0 ? Integer.MAX_VALUE - 1 : index;
    }

    // Uses the annotation's own message when it has one; otherwise builds one from the field's name.
    private static String message(FieldError error) {
        String label = label(error.getField());
        if (!error.contains(ConstraintViolation.class)) return label + " has an invalid value.";
        ConstraintViolation<?> violation = error.unwrap(ConstraintViolation.class);
        if (!violation.getMessageTemplate().startsWith("{jakarta.validation.constraints.")) return violation.getMessage();
        Map<String, Object> rule = violation.getConstraintDescriptor().getAttributes();
        return switch (violation.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName()) {
            case "NotNull", "NotBlank", "NotEmpty" -> label + " is required.";
            case "Size" -> label + " must be at most " + rule.get("max") + " characters.";
            case "Positive" -> label + " must be greater than zero.";
            case "PositiveOrZero" -> label + " cannot be negative.";
            case "Min", "DecimalMin" -> label + " must be at least " + rule.get("value") + ".";
            case "Max", "DecimalMax" -> label + " must be at most " + rule.get("value") + ".";
            case "Digits" -> label + " can have at most " + rule.get("fraction") + " decimal places.";
            case "Email" -> "Enter a valid email address.";
            default -> label + " " + violation.getMessage() + ".";
        };
    }

    // A number too large for its field, or text where a number belongs, fails while reading the JSON.
    private static List<FieldProblem> unreadable(HttpMessageNotReadableException exception) {
        for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof JacksonException json && !json.getPath().isEmpty()) {
                String field = json.getPath().getLast().getPropertyName();
                if (field != null) {
                    return List.of(new FieldProblem(field, label(field) + " must be a valid value of the right type and size."));
                }
            }
        }
        return List.of();
    }

    /** "oversPerInnings" -> "Overs per innings"; "windows[0].startTime" -> "Start time". */
    public static String label(String field) {
        String name = field == null ? "" : field.replaceAll(".*[.\\]]", "").replaceAll("\\[.*", "");
        String words = name.replaceAll("([a-z])([A-Z0-9])", "$1 $2").replaceAll("([0-9])([A-Za-z])", "$1 $2")
            .toLowerCase(Locale.ROOT);
        return words.isEmpty() ? "Value" : Character.toUpperCase(words.charAt(0)) + words.substring(1);
    }
}
