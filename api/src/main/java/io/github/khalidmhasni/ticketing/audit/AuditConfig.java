package io.github.khalidmhasni.ticketing.audit;

import java.util.Set;

import jakarta.servlet.http.HttpServletRequest;
import org.aopalliance.intercept.MethodInterceptor;
import org.springframework.aop.Advisor;
import org.springframework.aop.support.DefaultPointcutAdvisor;
import org.springframework.aop.support.annotation.AnnotationMatchingPointcut;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Role;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Records every write that the rules in SecurityConfig reserve for administrators. Those rules are the only list:
 * a new admin endpoint is recorded without doing anything for it.
 */
@Configuration(proxyBeanMethods = false)
class AuditConfig {

    private static final Set<String> READS = Set.of("GET", "HEAD", "OPTIONS");

    private static final Authentication NOT_ADMIN =
            new TestingAuthenticationToken("not an admin", null, "ROLE_REQUESTER", "ROLE_AGENT");

    /** Infrastructure: the role Spring looks for when it applies @Transactional and other advisors. */
    @Bean
    @Role(BeanDefinition.ROLE_INFRASTRUCTURE)
    static Advisor auditAdvisor(ObjectProvider<AuditLog> audit, ObjectProvider<SecurityFilterChain> security) {
        var endpoints = new AnnotationMatchingPointcut(RestController.class, RequestMapping.class, true);
        return new DefaultPointcutAdvisor(endpoints, (MethodInterceptor) call -> {
            var request = ((ServletRequestAttributes) RequestContextHolder.currentRequestAttributes()).getRequest();
            return isAdminOnlyWrite(request, security.getObject())
                    ? audit.getObject().perform(call, request)
                    : call.proceed();
        });
    }

    private static boolean isAdminOnlyWrite(HttpServletRequest request, SecurityFilterChain security) {
        return !READS.contains(request.getMethod()) && security.getFilters().stream()
                .filter(AuthorizationFilter.class::isInstance)
                .map(filter -> ((AuthorizationFilter) filter).getAuthorizationManager())
                .noneMatch(rules -> rules.authorize(() -> NOT_ADMIN, request).isGranted());
    }
}
