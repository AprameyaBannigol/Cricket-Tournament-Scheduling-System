package com.example.backend.e2.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

// Client mistakes must keep their own 4xx status instead of falling into the 500 catch-all.
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:apierrors;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.jpa.show-sql=false"
})
@AutoConfigureMockMvc(addFilters = false)
@WithMockUser(roles = "ADMIN")
class ApiErrorResponsesIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void unknownRouteIsNotFound() throws Exception {
        mvc.perform(get("/api/no-such-endpoint"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void unsupportedMethodAndMediaTypeKeepTheirStatus() throws Exception {
        mvc.perform(delete("/api/tournaments"))
            .andExpect(status().isMethodNotAllowed());
        mvc.perform(post("/api/tournaments").contentType(MediaType.TEXT_PLAIN).content("name"))
            .andExpect(status().isUnsupportedMediaType());
    }

    @Test
    void responseStatusExceptionKeepsItsStatusAndReason() throws Exception {
        mvc.perform(post("/api/schedule/fixtures").contentType(MediaType.APPLICATION_JSON)
                .content("{\"tournamentId\":1,\"teams\":[{\"id\":1,\"name\":\"Falcons\"}]}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("At least two teams are required"));
    }
}
