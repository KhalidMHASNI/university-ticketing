-- What can be asked for. Never deleted, because tickets refer to it: active says whether it can still be chosen.
CREATE TABLE service (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name_fr        varchar(100) COLLATE "fr-x-icu" NOT NULL,
    name_ar        varchar(100) NOT NULL,
    name_en        varchar(100) NOT NULL,
    description_fr varchar(300) NOT NULL,
    description_ar varchar(300) NOT NULL,
    description_en varchar(300) NOT NULL,
    hint_fr        varchar(1000) NOT NULL,
    hint_ar        varchar(1000) NOT NULL,
    hint_en        varchar(1000) NOT NULL,
    category       text NOT NULL
                   CHECK (category IN ('ACCOUNT', 'NETWORK', 'HARDWARE', 'SOFTWARE', 'WEBSITE', 'OTHER')),
    priority       text NOT NULL CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    icon           text NOT NULL CHECK (icon IN ('ACCOUNT', 'NETWORK', 'LEARNING', 'RECORDS', 'EXAM', 'VIDEO',
                                                 'EQUIPMENT', 'SOFTWARE', 'WEBSITE', 'PRINTING', 'OTHER')),
    position       integer NOT NULL,
    active         boolean NOT NULL
);

ALTER TABLE ticket ADD COLUMN service_id uuid REFERENCES service;
CREATE INDEX ON ticket (service_id, updated_at, number);

INSERT INTO service (position, category, priority, icon, active, name_fr, name_ar, name_en,
                     description_fr, description_ar, description_en, hint_fr, hint_ar, hint_en) VALUES
(10, 'ACCOUNT', 'NORMAL', 'ACCOUNT', true,
'Compte et messagerie', 'الحساب والبريد الإلكتروني', 'Account and email',
$$Créer, modifier ou débloquer un compte universitaire et son adresse électronique.$$,
$$إنشاء حساب جامعي وعنوانه الإلكتروني أو تعديلهما أو فتح حساب مقفل.$$,
$$Create, change or unlock a university account and its email address.$$,
$$Le nom complet de la personne concernée et son service
Ce qu’il faut faire : créer, modifier, débloquer ou fermer le compte
Le message affiché, s’il y en a un
N’indiquez jamais de mot de passe$$,
$$الاسم الكامل للشخص المعني ومصلحته
المطلوب: إنشاء الحساب أو تعديله أو فتحه أو إغلاقه
نص الرسالة المعروضة، إن وُجدت
لا تذكروا أبدا أي كلمة مرور$$,
$$The full name of the person concerned and their department
What is needed: create, change, unlock or close the account
The message displayed, if there is one
Never give a password$$),
(20, 'NETWORK', 'NORMAL', 'NETWORK', true,
'Wi-Fi et réseau du campus', 'الواي فاي وشبكة الحرم الجامعي', 'Campus Wi-Fi and network',
$$Connexion absente ou lente, sans fil ou par câble, et nouvelles prises réseau.$$,
$$انقطاع الاتصال أو بطؤه، لاسلكيا أو عبر السلك، وتركيب مقابس شبكة جديدة.$$,
$$No connection or a slow one, wireless or by cable, and new network sockets.$$,
$$Le bâtiment, l’étage et la salle
Sans fil ou par câble, et le type d’appareil
Depuis quand, et à quels moments de la journée
Si vos collègues ont la même difficulté$$,
$$البناية والطابق والقاعة
اتصال لاسلكي أو عبر السلك، ونوع الجهاز
منذ متى، وفي أي أوقات من اليوم
هل يواجه زملاؤكم الصعوبة نفسها$$,
$$The building, the floor and the room
Wireless or by cable, and the type of device
Since when, and at what times of day
Whether your colleagues have the same difficulty$$),
(30, 'SOFTWARE', 'NORMAL', 'LEARNING', true,
'Plateforme d’apprentissage en ligne', 'منصة التعلم عن بعد', 'E-learning platform',
$$Ouvrir un espace de cours, y inscrire des groupes ou signaler un problème sur la plateforme.$$,
$$فتح فضاء للدروس، أو تسجيل المجموعات فيه، أو التبليغ عن مشكل في المنصة.$$,
$$Open a course space, enrol groups in it or report a problem with the platform.$$,
$$La filière, le semestre et le module
Les enseignants responsables de l’espace
Les groupes d’étudiants à inscrire
Pour un problème : la page concernée et le message affiché$$,
$$المسلك والفصل والوحدة
الأساتذة المشرفون على الفضاء
مجموعات الطلبة المراد تسجيلها
في حالة وجود مشكل: الصفحة المعنية ونص الرسالة المعروضة$$,
$$The degree programme, the semester and the module
The teachers in charge of the space
The groups of students to enrol
For a problem: the page concerned and the message displayed$$),
(40, 'SOFTWARE', 'NORMAL', 'RECORDS', true,
'Application de scolarité', 'تطبيق تدبير شؤون الطلبة', 'Student records application',
$$Accès, inscriptions, saisie des notes et édition des documents de scolarité.$$,
$$الولوج والتسجيل وإدخال النقط واستخراج وثائق الطلبة.$$,
$$Access, enrolments, entering marks and printing student documents.$$,
$$L’opération en cours : inscription, notes, attestation, relevé
L’année universitaire, la filière et le semestre
Le message affiché, mot pour mot
Pour un accès : les droits demandés et le responsable qui les valide
Désignez un étudiant par son numéro, sans joindre ses documents personnels$$,
$$العملية المعنية: التسجيل أو النقط أو الشهادة أو كشف النقط
السنة الجامعية والمسلك والفصل
نص الرسالة المعروضة كما هو
لطلب الولوج: الصلاحيات المطلوبة والمسؤول الذي يصادق عليها
أشيروا إلى الطالب برقمه، دون إرفاق وثائقه الشخصية$$,
$$What you were doing: enrolment, marks, certificate, transcript
The academic year, the degree programme and the semester
The message displayed, word for word
For access: the rights requested and the manager who approves them
Refer to a student by their number, without attaching their personal documents$$),
(50, 'SOFTWARE', 'HIGH', 'EXAM', true,
'Examens numériques', 'الامتحانات الرقمية', 'Digital exams',
$$Préparer une épreuve sur ordinateur, réserver les salles équipées et être assisté le jour même.$$,
$$إعداد امتحان على الحاسوب، وحجز القاعات المجهزة، والحصول على المواكبة في اليوم نفسه.$$,
$$Prepare an exam on computers, book equipped rooms and get support on the day.$$,
$$La date, l’heure et la durée de l’épreuve
Session ordinaire ou de rattrapage
Le module et le nombre d’étudiants
Les salles prévues et les aménagements nécessaires
Prévenez-nous au moins trois semaines avant l’épreuve$$,
$$تاريخ الامتحان وساعته ومدته
الدورة العادية أو الدورة الاستدراكية
الوحدة وعدد الطلبة
القاعات المقررة والترتيبات الخاصة اللازمة
أخبرونا قبل الامتحان بثلاثة أسابيع على الأقل$$,
$$The date, time and length of the exam
Ordinary or resit session
The module and the number of students
The rooms planned and any special arrangements
Tell us at least three weeks before the exam$$),
(60, 'SOFTWARE', 'NORMAL', 'VIDEO', true,
'Visioconférence', 'التناظر المرئي', 'Videoconference',
$$Organiser une réunion, un cours ou une soutenance à distance, avec ou sans salle équipée.$$,
$$تنظيم اجتماع أو درس أو مناقشة عن بعد، في قاعة مجهزة أو بدونها.$$,
$$Hold a meeting, a class or a thesis defence remotely, with or without an equipped room.$$,
$$La date, l’heure de début et la durée
Le nombre de participants sur place et à distance
La salle, si elle est déjà réservée
S’il faut enregistrer la séance ou être assisté pendant celle-ci$$,
$$التاريخ وساعة البداية والمدة
عدد المشاركين حضوريا وعن بعد
القاعة، إذا سبق حجزها
هل يلزم تسجيل الجلسة أو المواكبة أثناءها$$,
$$The date, start time and length
The number of participants on site and remote
The room, if it is already booked
Whether you need a recording, or support during the session$$),
(70, 'HARDWARE', 'NORMAL', 'EQUIPMENT', true,
'Matériel informatique', 'العتاد المعلوماتي', 'Computer equipment',
$$Panne, remplacement ou demande d’un ordinateur, d’un écran ou d’un vidéoprojecteur.$$,
$$عطل في حاسوب أو شاشة أو جهاز عرض، أو طلب استبداله أو الحصول على جهاز جديد.$$,
$$A fault, a replacement or a request for a computer, a screen or a projector.$$,
$$Le type d’appareil et son numéro d’inventaire
Le bâtiment et le bureau ou la salle
Ce qui se passe, et depuis quand
Pour une demande : l’usage prévu et la date souhaitée$$,
$$نوع الجهاز ورقم جرده
البناية والمكتب أو القاعة
ما الذي يحدث، ومنذ متى
لطلب جهاز: الغرض من استعماله والتاريخ المرغوب فيه$$,
$$The type of device and its inventory number
The building and the office or room
What happens, and since when
For a request: what it is for and when you need it$$),
(80, 'SOFTWARE', 'LOW', 'SOFTWARE', true,
'Logiciels', 'البرمجيات', 'Software',
$$Installer, mettre à jour ou renouveler la licence d’un logiciel sur un poste de travail.$$,
$$تثبيت برنامج على حاسوب مهني أو تحديثه أو تجديد ترخيصه.$$,
$$Install or update software on a work computer, or renew its licence.$$,
$$Le nom du logiciel et la version souhaitée
L’usage prévu : enseignement, recherche ou gestion
Les postes concernés et leur numéro d’inventaire
La date à laquelle vous en avez besoin$$,
$$اسم البرنامج والإصدار المطلوب
الغرض من استعماله: التدريس أو البحث أو التدبير
الحواسيب المعنية وأرقام جردها
التاريخ الذي تحتاجون فيه إلى البرنامج$$,
$$The name of the software and the version you want
What it is for: teaching, research or administration
The computers concerned and their inventory numbers
The date by which you need it$$),
(90, 'WEBSITE', 'NORMAL', 'WEBSITE', true,
'Site web', 'الموقع الإلكتروني', 'Website',
$$Publier une annonce, corriger une page ou créer l’espace d’une entité ou d’un événement.$$,
$$نشر إعلان أو تصحيح صفحة أو إنشاء فضاء خاص بجهة أو بتظاهرة.$$,
$$Publish a notice, correct a page or create a space for an entity or an event.$$,
$$L’adresse de la page concernée
Le texte exact à publier ou à corriger, dans chaque langue
La date de publication et, s’il y a lieu, la date de retrait
Le responsable qui a validé le contenu$$,
$$عنوان الصفحة المعنية
النص المراد نشره أو تصحيحه بدقة، بكل لغة
تاريخ النشر، وتاريخ السحب عند الاقتضاء
المسؤول الذي صادق على المحتوى$$,
$$The address of the page concerned
The exact text to publish or correct, in each language
The publication date and, if there is one, the removal date
The manager who approved the content$$),
(100, 'HARDWARE', 'NORMAL', 'PRINTING', true,
'Impression', 'الطباعة', 'Printing',
$$Imprimante en panne, cartouche à remplacer ou poste à relier à une imprimante partagée.$$,
$$طابعة معطلة أو خرطوشة يجب استبدالها أو حاسوب يراد ربطه بطابعة مشتركة.$$,
$$A printer that does not work, a cartridge to replace or a computer to connect to a shared printer.$$,
$$Le numéro d’inventaire de l’imprimante
Le bâtiment et le bureau où elle se trouve
Le message affiché, mot pour mot
Si la panne touche une seule personne ou tout le service$$,
$$رقم جرد الطابعة
البناية والمكتب اللذان توجد فيهما
نص الرسالة المعروضة كما هو
هل يخص العطل شخصا واحدا أم المصلحة كلها$$,
$$The inventory number of the printer
The building and the office where it stands
The message displayed, word for word
Whether the problem affects one person or the whole department$$);
