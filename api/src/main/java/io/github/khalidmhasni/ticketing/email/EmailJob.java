package io.github.khalidmhasni.ticketing.email;

import java.util.Date;

import jakarta.mail.Message.RecipientType;
import jakarta.mail.MessagingException;
import jakarta.mail.Transport;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.eclipse.angus.mail.smtp.SMTPAddressFailedException;
import org.eclipse.angus.mail.smtp.SMTPSendFailedException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Hands the waiting emails to the mail server, in every replica. During an outage they wait. Never twice: when the
 * connection breaks and nobody knows whether the server has the email, it is given up. The app shows the same news.
 */
@Component
@EnableConfigurationProperties(EmailSettings.class)
public class EmailJob {

    private static final Logger log = LoggerFactory.getLogger(EmailJob.class);

    private final EmailRepository emails;
    private final EmailSettings settings;
    private final ObjectProvider<JavaMailSenderImpl> mailServer;

    EmailJob(EmailRepository emails, EmailSettings settings, ObjectProvider<JavaMailSenderImpl> mailServer) {
        if (emails.isOn() && (isBlank(settings.from()) || isBlank(settings.appUrl()))) {
            throw new IllegalStateException("With spring.mail.host, app.email.from and app.email.app-url are needed too");
        }
        this.emails = emails;
        this.settings = settings;
        this.mailServer = mailServer;
    }

    @Scheduled(cron = "${app.email.cron:*/20 * * * * *}")
    public void run() {
        if (!emails.isOn() || !emails.isAnyDue()) {
            return;
        }
        var server = mailServer.getObject();
        // Connected before the first email is taken: during an outage all of them stay where they are.
        try (var connection = server.getSession().getTransport(server.getProtocol() == null ? "smtp" : server.getProtocol())) {
            connection.connect(server.getHost(), server.getPort(), server.getUsername(), server.getPassword());
            while (connection.isConnected()) {
                var email = emails.take();
                if (email.isEmpty()) {
                    return;
                }
                if (email.get().address() != null) {
                    send(email.get(), server, connection);
                }
            }
        } catch (MessagingException exception) {
            // Not its message, here and below: it may contain an address.
            log.warn("No connection to the mail server ({}), the emails wait", exception.getClass().getSimpleName());
        }
    }

    private void send(Email email, JavaMailSenderImpl server, Transport connection) {
        try {
            var message = new MimeMessage(server.getSession());
            message.setFrom(new InternetAddress(settings.from()));
            message.setRecipient(RecipientType.TO, new InternetAddress(email.address(), true));
            var text = EmailText.of(email, settings.appUrl());
            message.setSubject(text.subject(), "UTF-8");
            message.setText(text.body(), "UTF-8");
            // So that no holiday notice is sent back.
            message.setHeader("Auto-Submitted", "auto-generated");
            message.setSentDate(new Date());
            message.saveChanges();
            connection.sendMessage(message, message.getAllRecipients());
        } catch (MessagingException exception) {
            var code = replyCode(exception);
            if (code >= 400 && code < 500) {
                emails.putBack(email);
            }
            log.warn("Email {} about ticket {} was not accepted: {} {}", email.type(), email.ticketNumber(),
                    exception instanceof AddressException ? "invalid address" : exception.getClass().getSimpleName(), code);
        }
    }

    /** What the mail server answered, or -1 if it did not. The answer about a recipient is wrapped in another one. */
    private static int replyCode(MessagingException exception) {
        for (Exception cause = exception; cause instanceof MessagingException next; cause = next.getNextException()) {
            if (cause instanceof SMTPAddressFailedException refused) {
                return refused.getReturnCode();
            }
            if (cause instanceof SMTPSendFailedException refused && refused.getReturnCode() > 0) {
                return refused.getReturnCode();
            }
        }
        return -1;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
