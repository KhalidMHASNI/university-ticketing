-- The example entities no longer look like real ones. One that an administrator has renamed is theirs, and stays.
UPDATE entity e
SET name_fr = new.name_fr, name_ar = new.name_ar, name_en = new.name_en
FROM (VALUES
    ('Faculté des Sciences', 'كلية العلوم', 'Faculty of Sciences',
     'Établissement A', 'المؤسسة أ', 'Institution A'),
    ('École Supérieure de Technologie', 'المدرسة العليا للتكنولوجيا', 'Higher School of Technology',
     'Établissement B', 'المؤسسة ب', 'Institution B'),
    ('Bibliothèque universitaire', 'المكتبة الجامعية', 'University Library',
     'Service central A', 'المصلحة المركزية أ', 'Central service A'),
    ('Présidence - Ressources humaines', 'الرئاسة - الموارد البشرية', 'Presidency - Human Resources',
     'Service central B', 'المصلحة المركزية ب', 'Central service B')
) AS new (old_fr, old_ar, old_en, name_fr, name_ar, name_en)
WHERE (e.name_fr, e.name_ar, e.name_en) = (new.old_fr, new.old_ar, new.old_en);
