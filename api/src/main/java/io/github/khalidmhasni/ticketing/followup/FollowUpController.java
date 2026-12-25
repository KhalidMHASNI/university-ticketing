package io.github.khalidmhasni.ticketing.followup;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings/follow-up")
class FollowUpController {

    private final FollowUpRepository followUps;

    FollowUpController(FollowUpRepository followUps) {
        this.followUps = followUps;
    }

    @GetMapping
    FollowUp get() {
        return followUps.find();
    }

    @PutMapping
    FollowUp set(@Valid @RequestBody FollowUp followUp) {
        followUps.save(followUp);
        return followUps.find();
    }
}
