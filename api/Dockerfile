FROM eclipse-temurin:21.0.13.1_2-jdk-alpine-3.24 AS build
WORKDIR /build
# Changes less often than the code, so the downloads are a layer of their own that is kept until pom.xml changes
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q package -Dmaven.test.skip=true \
  && java -Djarmode=tools -jar target/app.jar extract --layers --destination layers

# Without a compiler and Maven. Java has time zones of its own: this version knows that Morocco moved to UTC+0
FROM eclipse-temurin:21.0.13.1_2-jre-alpine-3.24
# Security fixes that are newer than the image
RUN apk upgrade --no-cache
WORKDIR /app
# The libraries first: they stay the same in most releases, and a layer that did not change is not sent again
COPY --from=build /build/layers/dependencies/ ./
COPY --from=build /build/layers/snapshot-dependencies/ ./
COPY --from=build /build/layers/application/ ./
# A number: Kubernetes cannot tell from a name whether it is root
USER 10001:10001
EXPOSE 8080
# Java would take a quarter of the container's memory for its heap
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-XX:+ExitOnOutOfMemoryError", "-jar", "app.jar"]
