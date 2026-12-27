-- Runs once, on an empty volume
\getenv owner_password OWNER_DB_PASSWORD
\getenv app_password TICKETING_DB_PASSWORD
\getenv keycloak_password KEYCLOAK_DB_PASSWORD
-- Owns the tables and is used for migrations only
CREATE USER ticketing_owner PASSWORD :'owner_password';
-- Serves requests: it reads and writes rows, but cannot change tables or switch off the protection of the audit log
CREATE USER ticketing PASSWORD :'app_password';
CREATE USER keycloak PASSWORD :'keycloak_password';
CREATE DATABASE ticketing OWNER ticketing_owner;
CREATE DATABASE keycloak OWNER keycloak;
-- By default every user may connect to every database
REVOKE ALL ON DATABASE ticketing, keycloak, postgres FROM PUBLIC;
GRANT CONNECT ON DATABASE ticketing TO ticketing;
\connect ticketing
ALTER DEFAULT PRIVILEGES FOR USER ticketing_owner GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ticketing;
