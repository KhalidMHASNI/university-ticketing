package io.github.khalidmhasni.ticketing.service;

import java.util.UUID;

/** What a ticket shows of its service. */
public record ServiceSummary(UUID id, String nameFr, String nameAr, String nameEn, Icon icon) {

    /** The pictures the web app has. */
    public enum Icon {
        ACCOUNT, NETWORK, LEARNING, RECORDS, EXAM, VIDEO, EQUIPMENT, SOFTWARE, WEBSITE, PRINTING, OTHER
    }
}
