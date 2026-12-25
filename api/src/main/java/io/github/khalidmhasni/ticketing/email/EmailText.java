package io.github.khalidmhasni.ticketing.email;

/** What an email says: only the number of the ticket and a link, because mailboxes are read by others and forwarded. */
record EmailText(String subject, String body) {

    static EmailText of(Email email, String appUrl) {
        var number = email.ticketNumber();
        var text = switch (email.language()) {
            case "ar" -> switch (email.type()) {
                case QUESTION -> new EmailText("التذكرة رقم %d: ننتظر جوابكم".formatted(number),
                        "نحتاج إلى معلومة منكم لمتابعة معالجة التذكرة رقم %d. يمكنكم الاطلاع على السؤال والجواب عنه هنا:".formatted(number));
                case RESOLVED -> new EmailText("التذكرة رقم %d: تم الحل".formatted(number),
                        "تم حل التذكرة رقم %d. إذا استمر المشكل فيمكنكم إعادة فتحها هنا:".formatted(number));
                case ATTACHED -> new EmailText("يمكنكم الآن فتح التذاكر",
                        "تم ربط حسابكم بجهتكم. يمكنكم الآن فتح تذكرة هنا:");
            };
            case "en" -> switch (email.type()) {
                case QUESTION -> new EmailText("Ticket no. %d: we need your answer".formatted(number),
                        "We need some information from you to go on with ticket no. %d. Read the question and answer it here:".formatted(number));
                case RESOLVED -> new EmailText("Ticket no. %d: resolved".formatted(number),
                        "Ticket no. %d has been resolved. If the problem is still there, you can reopen the ticket here:".formatted(number));
                case ATTACHED -> new EmailText("You can now open tickets",
                        "Your account has been attached to your entity. You can now open a ticket here:");
            };
            default -> switch (email.type()) {
                case QUESTION -> new EmailText("Ticket n° %d : nous attendons votre réponse".formatted(number),
                        "Nous avons besoin d’une information de votre part pour traiter le ticket n° %d. Lisez la question et répondez ici :".formatted(number));
                case RESOLVED -> new EmailText("Ticket n° %d : résolu".formatted(number),
                        "Le ticket n° %d est résolu. Si le problème persiste, vous pouvez le rouvrir ici :".formatted(number));
                case ATTACHED -> new EmailText("Vous pouvez maintenant ouvrir des tickets",
                        "Votre compte est rattaché à votre entité. Vous pouvez maintenant ouvrir un ticket ici :");
            };
        };
        var link = "%s/%s/tickets/%s".formatted(appUrl.replaceFirst("/+$", ""), email.language(), number == null ? "new" : number);
        return new EmailText(text.subject(), text.body() + "\n\n" + link + "\n");
    }
}
