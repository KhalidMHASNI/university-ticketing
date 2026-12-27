package io.github.khalidmhasni.ticketing.mcp;

import java.util.LinkedHashMap;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonValue;
import io.modelcontextprotocol.server.McpServer.StatelessSyncSpecification;
import io.modelcontextprotocol.server.transport.DefaultServerTransportSecurityValidator;
import io.modelcontextprotocol.spec.McpError;
import io.modelcontextprotocol.spec.McpSchema.JSONRPCResponse.JSONRPCError;
import io.modelcontextprotocol.spec.McpSchema.Tool;
import org.springframework.ai.mcp.annotation.spring.SyncMcpAnnotationProviders;
import org.springframework.ai.mcp.customizer.McpServerCustomizer;
import org.springframework.ai.mcp.server.webmvc.transport.WebMvcStatelessServerTransport;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.jackson.JacksonMixin;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@ConditionalOnBooleanProperty("spring.ai.mcp.server.enabled")
class McpConfig {

    /** Bytes. The longest valid message, with every character escaped, takes about 60 KB; the default is 16 MB. */
    private static final int MAX_REQUEST_SIZE = 100_000;

    @Bean
    McpServerCustomizer<WebMvcStatelessServerTransport.Builder> strictTransport() {
        return transport -> transport
                .maxRequestSize(MAX_REQUEST_SIZE)
                // Allows no origin at all: MCP asks for this check, and no web page has a reason to call.
                .securityValidator(DefaultServerTransportSecurityValidator.builder().build());
    }

    /**
     * Registered here and not by the scanner of the library, which lets arguments pass that a tool does not have: a
     * reply with internal=true would then be sent to the requester.
     */
    @Bean
    McpServerCustomizer<StatelessSyncSpecification> strictTools(AssistantTools tools) {
        return server -> SyncMcpAnnotationProviders.statelessToolSpecifications(List.of(tools)).forEach(specification -> {
            var tool = specification.tool();
            var schema = new LinkedHashMap<>(tool.inputSchema());
            schema.put("additionalProperties", false);
            server.toolCall(new Tool(tool.name(), tool.title(), tool.description(), schema, tool.outputSchema(),
                    tool.annotations(), tool.meta(), tool.icons()), specification.callHandler());
        });
    }

    /** The library answers a message it cannot read with the whole exception, stack trace included. */
    @JacksonMixin(McpError.class)
    interface ErrorWithoutStackTrace {

        @JsonValue
        JSONRPCError getJsonRpcError();
    }
}
