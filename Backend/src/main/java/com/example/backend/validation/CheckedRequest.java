package com.example.backend.validation;

/**
 * A request body with rules that compare its fields (for example, bowler overs within overs per innings).
 * The checks must cope with null fields, because they also run while the field annotations report problems,
 * so that people see every problem at once.
 */
public interface CheckedRequest {

    void check(FieldChecks checks);
}
