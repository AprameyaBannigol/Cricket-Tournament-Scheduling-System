package com.example.backend.e2.service;

import java.util.List;

import com.example.backend.dto.SchedulingConflictDTO;

/** Saved setup that scheduling needs is missing; lists every missing piece, not just the first. */
class MissingSchedulingSetupException extends IllegalStateException {

    private final transient List<SchedulingConflictDTO> issues;

    MissingSchedulingSetupException(List<SchedulingConflictDTO> issues) {
        super(String.join(" ", issues.stream().map(SchedulingConflictDTO::message).toList()));
        this.issues = List.copyOf(issues);
    }

    List<SchedulingConflictDTO> issues() {
        return issues;
    }
}
