package io.github.khalidmhasni.ticketing.followup;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs in every replica, like NotificationJob. */
@Component
public class FollowUpJob {

    private final FollowUpRepository followUps;

    FollowUpJob(FollowUpRepository followUps) {
        this.followUps = followUps;
    }

    @Scheduled(cron = "${notification.cron:0 * * * * *}")
    public void run() {
        var settings = followUps.find();
        if (settings.remindAfterDays() != null) {
            followUps.remind(settings.remindAfterDays());
        }
        if (settings.closeAfterDays() != null) {
            followUps.close();
            followUps.announceClosing(settings.closeAfterDays());
        }
    }
}
