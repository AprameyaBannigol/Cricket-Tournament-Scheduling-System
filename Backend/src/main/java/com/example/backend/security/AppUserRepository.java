package com.example.backend.security;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {
    // Loads the roles in the same query; without the graph Hibernate sends a second select for them.
    // This lookup runs on every signed-in request (SessionAccountCheckFilter), so each round trip counts.
    @EntityGraph(attributePaths = "roles")
    Optional<AppUser> findByEmailIgnoreCase(String email);

    // One query for every account and its roles, instead of one extra query per account.
    @EntityGraph(attributePaths = "roles")
    List<AppUser> findAllByOrderByEmailAsc();

    boolean existsByEmailIgnoreCase(String email);
    boolean existsByRolesContaining(AppRole role);
}
