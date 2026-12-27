package io.github.khalidmhasni.ticketing.security;

import java.net.URI;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AssistantSwitchTest {

    private static final URI URL = URI.create("https://tickets.example.org/mcp");

    /** Spring reads some of these as true and the MCP library does not. */
    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"yes", "on", "1", "no", " true"})
    void anythingButTrueAndFalseStopsTheStart(String value) {
        assertThatThrownBy(() -> new AssistantAccess.Settings(value, URL, "")).hasMessageContaining("true or false");
    }

    @Test
    void whenOnTheAddressMustBeWhole() {
        assertThat(new AssistantAccess.Settings("TRUE", URL, "").on()).isTrue();
        assertThat(new AssistantAccess.Settings("false", null, "").on()).isFalse();
        assertThatThrownBy(() -> new AssistantAccess.Settings("true", URI.create(""), "")).hasMessageContaining("MCP_URL");
    }
}
