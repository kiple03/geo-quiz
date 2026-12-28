# The hosted backend (ADR 0033). Build from the repo root:
#   docker build -f deploy/backend/Dockerfile -t geo-quiz-backend .
FROM eclipse-temurin:25-jdk AS build
# The Maven wrapper's checksum is the .zip's; without unzip it fetches the .tar.gz.
RUN apt-get update -q && apt-get install -yq --no-install-recommends unzip
WORKDIR /src/backend
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
# The dependencies in a layer of their own, so a code change doesn't download them again.
RUN ./mvnw -B -q dependency:go-offline
COPY backend/src/main src/main
# The build copies these files onto the classpath, to check saved rounds (ADRs 0012, 0069): the same
# ones as in pom.xml, which skips a missing one without a word.
COPY frontend/public/data/countries.json frontend/public/data/cities.json /src/frontend/public/data/
COPY frontend/public/data/areas/no.json frontend/public/data/areas/us.json /src/frontend/public/data/areas/
# Tests run in CI before this image is built.
RUN ./mvnw -B -q package -DskipTests \
  && java -Djarmode=tools -jar target/*.jar extract --destination /app \
  && mv /app/*.jar /app/app.jar

FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
COPY --from=build /app/lib lib
COPY --from=build /app/app.jar .
USER 10001
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60", "-XX:+ExitOnOutOfMemoryError", "-jar", "app.jar"]
