package io.github.khalidmhasni.ticketing.notification;

import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs in every replica. Spring logs a failure, such as a lost database, and tries again a minute later. */
@Component
@EnableScheduling
public class NotificationJob {

    private static final int BATCH_SIZE = 1000;

    private final NotificationRepository notifications;

    NotificationJob(NotificationRepository notifications) {
        this.notifications = notifications;
    }

    @Scheduled(cron = "${notification.cron:0 * * * * *}")
    public void run() {
        notifications.addOverdue();
        int deleted;
        do {
            deleted = notifications.deleteOld(BATCH_SIZE);
        } while (deleted == BATCH_SIZE);
    }
}
