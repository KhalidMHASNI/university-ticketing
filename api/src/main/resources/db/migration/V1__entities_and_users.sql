-- The French collation sorts "École" with the E, not after the Z.
CREATE TABLE entity (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name_fr varchar(150) COLLATE "fr-x-icu" NOT NULL,
    name_ar varchar(150) NOT NULL,
    name_en varchar(150) NOT NULL
);

-- A copy of what Keycloak says about each user, plus the entity an administrator attached them to.
CREATE TABLE app_user (
    id        uuid PRIMARY KEY,
    name      text COLLATE "fr-x-icu" NOT NULL,
    email     text,
    role      text NOT NULL CHECK (role IN ('REQUESTER', 'AGENT', 'ADMIN')),
    entity_id uuid REFERENCES entity
);

INSERT INTO entity (name_fr, name_ar, name_en) VALUES
    ('Faculté des Sciences', 'كلية العلوم', 'Faculty of Sciences'),
    ('École Supérieure de Technologie', 'المدرسة العليا للتكنولوجيا', 'Higher School of Technology'),
    ('Bibliothèque universitaire', 'المكتبة الجامعية', 'University Library'),
    ('Présidence - Ressources humaines', 'الرئاسة - الموارد البشرية', 'Presidency - Human Resources');
