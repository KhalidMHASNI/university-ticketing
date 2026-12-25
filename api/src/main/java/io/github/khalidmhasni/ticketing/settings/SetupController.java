package io.github.khalidmhasni.ticketing.settings;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SetupController {

    private final SetupRepository setup;

    SetupController(SetupRepository setup) {
        this.setup = setup;
    }

    @GetMapping("/api/setup")
    Setup get() {
        return setup.find();
    }
}
