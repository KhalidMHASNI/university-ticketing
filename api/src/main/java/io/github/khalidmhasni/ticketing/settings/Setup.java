package io.github.khalidmhasni.ticketing.settings;

/** What an administrator has done of the first steps, and how many people still wait for an entity. */
record Setup(boolean entities, boolean people, boolean calendar, boolean timeLimits, boolean article, int unattached) {
}
