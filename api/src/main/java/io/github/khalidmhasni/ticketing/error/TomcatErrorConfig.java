package io.github.khalidmhasni.ticketing.error;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.UUID;

import org.apache.catalina.connector.Request;
import org.apache.catalina.connector.Response;
import org.apache.catalina.valves.ErrorReportValve;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;

/** Tomcat refuses some requests, such as those with %00 in the path, before any filter; by default with an HTML page. */
@Configuration(proxyBeanMethods = false)
class TomcatErrorConfig {

    /** Runs after Spring Boot's own customizer, which makes this the inner valve, the one that answers. */
    @Bean
    WebServerFactoryCustomizer<TomcatServletWebServerFactory> problemsFromTomcat() {
        return factory -> factory.addContextCustomizers(context ->
                context.getParent().getPipeline().addValve(new ProblemReportValve()));
    }

    private static class ProblemReportValve extends ErrorReportValve {

        @Override
        protected void report(Request request, Response response, Throwable throwable) {
            var status = HttpStatus.resolve(response.getStatus());
            if (status == null || !status.isError() || response.getContentWritten() > 0 || !response.setErrorReported()) {
                return;
            }
            try {
                if (response.getHeader(RequestIdFilter.HEADER) == null) {
                    response.setHeader(RequestIdFilter.HEADER, UUID.randomUUID().toString());
                }
                Problems.write(response, status);
            } catch (IOException exception) {
                throw new UncheckedIOException(exception);
            }
        }
    }
}
