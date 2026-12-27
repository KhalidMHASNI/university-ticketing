package io.github.khalidmhasni.ticketing.mcp;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class CompactTest {

    /** JSON writes each of these signs with six, so the longest message the API takes is too long for an answer. */
    @Test
    void newestMessageIsAlwaysThere() {
        var detail = JsonMapper.shared().createObjectNode().put("number", 1).put("updatedAt", "2026-01-02T00:00:00Z");
        var messages = detail.putArray("messages");
        messages.addObject().put("body", "Ancien").put("createdAt", "2026-01-01T00:00:00Z");
        messages.addObject().put("body", "\001".repeat(5000)).put("createdAt", "2026-01-02T00:00:00.5Z");

        var ticket = Compact.ticket(detail);

        assertThat(ticket.get("updatedAt").asString()).isEqualTo("2026-01-02T00:00:00.500Z");
        assertThat(ticket.toString().length()).isLessThan(31_000);
        var newest = ticket.get("messages").valueStream().toList().getLast();
        assertThat(newest.get("body").asString()).startsWith("\001").hasSizeLessThan(5000);
        assertThat(newest.get("bodyWasCut").asBoolean()).isTrue();
    }
}
