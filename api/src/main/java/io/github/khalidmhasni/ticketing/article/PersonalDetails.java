package io.github.khalidmhasni.ticketing.article;

import java.text.Normalizer;
import java.text.Normalizer.Form;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import io.github.khalidmhasni.ticketing.ticket.TicketDetail;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.Message;

/**
 * What must not leave a ticket for the help centre: the names of the people who asked, the long numbers and extensions
 * they wrote, addresses and the number of the ticket. An error code of four digits may stay, as others search for it.
 */
class PersonalDetails {

    private static final Pattern NUMBER = Pattern.compile("\\p{Nd}(?:[ .-]?\\p{Nd}){4,}");
    private static final Pattern EXTENSION = Pattern.compile("(?iu)(?:poste|extension|تحويلة|الهاتف)\\s*:?\\s*(\\p{Nd}{3,})");
    private static final String ADDRESS = "[^\\s@<>]+@[^\\s@<>]+\\.\\p{L}+";

    private final Pattern details;

    PersonalDetails(TicketDetail detail) {
        var ticket = detail.ticket();
        var asked = detail.messages().stream().filter(message -> !message.fromStaff()).toList();
        var texts = Stream.concat(Stream.of(ticket.subject(), detail.description()), asked.stream().map(Message::body))
                .collect(Collectors.joining("\n"));
        var names = Stream.concat(Stream.of(ticket.requester()), asked.stream().map(Message::author))
                .flatMap(person -> Stream.concat(Stream.of(person.name()),
                        Stream.of(person.name().split("[\\s'’-]+")).filter(word -> word.length() > 2)))
                .map(PersonalDetails::withoutMarks).filter(name -> !name.isBlank());

        Set<String> patterns = new LinkedHashSet<>();
        patterns.add(ADDRESS);
        patterns.add("(?:#|n°|رقم|ticket)\\s*" + ticket.number() + "(?!\\p{Nd})");
        // Written with other accents it is still the name
        names.forEach(name -> patterns.add("(?<!\\p{L})" + spelled(name, "\\p{M}*") + "\\p{M}*(?!\\p{L})"));
        Stream.concat(NUMBER.matcher(texts).results().map(match -> match.group()),
                EXTENSION.matcher(texts).results().map(match -> match.group(1)))
                .map(number -> number.replaceAll("\\P{Nd}", ""))
                // A telephone number is the same with and without the code of the country
                .forEach(digits -> patterns.add("(?<![\\p{Nd}\\p{L}])" + (digits.length() < 9
                        ? spelled(digits, "[ .-]?")
                        : "(?:\\+?\\p{Nd}[\\p{Nd} .-]{0,6})?" + spelled(digits.substring(digits.length() - 9), "[ .-]?"))
                        + "(?!\\p{Nd})"));
        details = Pattern.compile(String.join("|", patterns), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }

    boolean isIn(String text) {
        return details.matcher(Normalizer.normalize(text, Form.NFD)).find();
    }

    String removedFrom(String text) {
        return Normalizer.normalize(details.matcher(Normalizer.normalize(text, Form.NFD)).replaceAll("…"), Form.NFC);
    }

    private static String withoutMarks(String text) {
        return Normalizer.normalize(text, Form.NFD).replaceAll("\\p{M}", "");
    }

    /** Each letter as it is, with what may stand between two. */
    private static String spelled(String word, String between) {
        return word.codePoints().mapToObj(letter -> Pattern.quote(Character.toString(letter)))
                .collect(Collectors.joining(between));
    }
}
