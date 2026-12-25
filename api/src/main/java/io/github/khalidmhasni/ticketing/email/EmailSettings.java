package io.github.khalidmhasni.ticketing.email;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** The sender, and the address of the app that people open, for the links. Needed once spring.mail.host is set. */
@ConfigurationProperties("app.email")
record EmailSettings(String from, String appUrl) {
}
