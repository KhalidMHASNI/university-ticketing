package io.github.khalidmhasni.ticketing.ticket;

import java.util.List;

public record TicketPage(List<Ticket> items, int page, int totalPages, long totalItems) {
}
