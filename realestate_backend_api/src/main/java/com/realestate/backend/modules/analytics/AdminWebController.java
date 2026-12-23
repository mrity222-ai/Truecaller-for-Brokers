package com.realestate.backend.modules.analytics;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class AdminWebController {

    @GetMapping({"/", "/admin", "/admin/login", "/dashboard", "/user", "/user/login", "/broker", "/portal", "/login", "/signin", "/profile"})
    public String forwardToReactSpa() {
        return "forward:/index.html";
    }
}
