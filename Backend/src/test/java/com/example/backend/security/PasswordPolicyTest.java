package com.example.backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.io.InputStream;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

class PasswordPolicyTest {

    // The same cases drive Frontend/tests/passwordPolicy.test.js, so both sides must agree on every message.
    @Test
    void sharedCasesProduceTheExpectedProblems() throws Exception {
        List<Map<String, Object>> cases;
        try (InputStream input = getClass().getResourceAsStream("/password-policy-cases.json")) {
            cases = new ObjectMapper().readValue(input, new TypeReference<>() { });
        }
        assertFalse(cases.isEmpty());
        for (Map<String, Object> testCase : cases) {
            String password = (String) testCase.get("password");
            assertEquals(testCase.get("problems"), PasswordPolicy.problems(password, (String) testCase.get("email")),
                    "password: [" + password + "]");
        }
    }

    @Test
    void nullPasswordIsRejected() {
        assertEquals(List.of("Enter a password."), PasswordPolicy.problems(null, "a@b.org"));
    }
}
