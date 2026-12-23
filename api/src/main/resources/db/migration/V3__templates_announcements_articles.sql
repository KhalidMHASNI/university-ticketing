-- Ready-made replies. They are written in one language, that of the agent who uses them.
CREATE TABLE template (
    id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title varchar(100) COLLATE "fr-x-icu" NOT NULL,
    body  varchar(5000) NOT NULL
);

-- The API answers 400 when a check fails. Years have four digits in RFC 3339, and some browsers cannot read others.
CREATE TABLE announcement (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    level     text NOT NULL CHECK (level IN ('INFO', 'WARNING', 'OUTAGE')),
    text_fr   varchar(500) NOT NULL,
    text_ar   varchar(500) NOT NULL,
    text_en   varchar(500) NOT NULL,
    starts_at timestamptz NOT NULL CHECK (starts_at >= '0001-01-01 00:00Z' AND starts_at < '9999-12-31 00:00Z'),
    ends_at   timestamptz CHECK (ends_at > starts_at AND ends_at < '9999-12-31 00:00Z')
);

CREATE TABLE article (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category  text NOT NULL CHECK (category IN ('ACCOUNT', 'NETWORK', 'HARDWARE', 'SOFTWARE', 'WEBSITE', 'OTHER')),
    title_fr  varchar(150) COLLATE "fr-x-icu" NOT NULL,
    title_ar  varchar(150) NOT NULL,
    title_en  varchar(150) NOT NULL,
    body_fr   varchar(10000) NOT NULL,
    body_ar   varchar(10000) NOT NULL,
    body_en   varchar(10000) NOT NULL,
    published boolean NOT NULL
);

INSERT INTO template (title, body) VALUES
('Demande de précisions', $$Bonjour,

Pour avancer sur votre demande, nous avons besoin de quelques précisions :

- depuis quand le problème se produit-il ?
- quel équipement ou quel service est concerné, et dans quel bâtiment ou bureau ?
- quel est le texte exact du message d’erreur, s’il y en a un ?

Votre ticket reprendra automatiquement son cours dès que vous aurez répondu ici.

Cordialement,
Le pôle de digitalisation$$),
('Prise en charge de la demande', $$Bonjour,

Votre demande est prise en charge. Nous l’étudions et vous tiendrons au courant de son avancement dans ce ticket.

Si la situation évolue entre-temps, signalez-le ici plutôt que d’ouvrir un second ticket.

Cordialement,
Le pôle de digitalisation$$),
('Solution apportée, à vérifier', $$Bonjour,

Le nécessaire a été fait et nous considérons votre demande comme résolue. Merci de vérifier que tout fonctionne de votre côté.

Si le problème persiste, utilisez « Rouvrir le ticket » et décrivez ce que vous constatez : nous reprendrons le traitement.

Cordialement,
Le pôle de digitalisation$$);

INSERT INTO article (category, title_fr, title_ar, title_en, body_fr, body_ar, body_en, published) VALUES
('ACCOUNT',
'Mot de passe oublié',
'نسيان كلمة المرور',
'Forgotten password',
$$Votre mot de passe est personnel : le pôle de digitalisation ne le connaît pas et ne peut donc pas vous le rappeler. Il peut en revanche vous permettre d’en choisir un nouveau.

Avant de faire une demande

1. Vérifiez que la touche de verrouillage des majuscules est désactivée et que le clavier est dans la bonne langue.
2. Après plusieurs essais infructueux, le compte est bloqué pendant quelques minutes par sécurité. Patientez un quart d’heure, puis réessayez une seule fois.

Si vous ne pouvez toujours pas vous connecter

1. Demandez à un collègue de votre entité d’ouvrir un ticket pour vous, dans la catégorie « Compte et accès ».
2. Le ticket doit indiquer votre nom complet, votre service et un numéro de poste où vous joindre.
3. Un agent vérifie votre identité, puis vous remet un mot de passe provisoire, à remplacer dès la première connexion.

Choisir un bon mot de passe

Préférez une phrase longue et facile à retenir à un mot court et compliqué. N’utilisez pas ce mot de passe ailleurs et ne le communiquez à personne, pas même à un agent du pôle.$$,
$$كلمة المرور شخصية، ولا يعرفها قطب الرقمنة، ولذلك لا يمكنه تذكيركم بها، لكن بإمكانه أن يتيح لكم اختيار كلمة مرور جديدة.

قبل تقديم الطلب

1. تأكدوا من أن مفتاح الأحرف الكبيرة غير مفعل ومن أن لوحة المفاتيح مضبوطة على اللغة الصحيحة.
2. بعد عدة محاولات فاشلة، يُقفل الحساب بضع دقائق حفاظا على أمنه. انتظروا ربع ساعة، ثم أعيدوا المحاولة مرة واحدة فقط.

إذا تعذر عليكم تسجيل الدخول رغم ذلك

1. اطلبوا من أحد زملائكم في الجهة نفسها أن يفتح تذكرة باسمكم في صنف «الحساب والولوج».
2. يجب أن تتضمن التذكرة اسمكم الكامل ومصلحتكم ورقم هاتف داخلي يمكن الاتصال بكم عليه.
3. يتحقق أحد أعوان القطب من هويتكم، ثم يسلمكم كلمة مرور مؤقتة يجب تغييرها عند أول تسجيل دخول.

اختيار كلمة مرور جيدة

عبارة طويلة يسهل تذكرها أفضل من كلمة قصيرة ومعقدة. لا تستعملوا كلمة المرور هذه في أي خدمة أخرى، ولا تطلعوا عليها أحدا، ولو كان من أعوان القطب.$$,
$$Your password is personal: the digitalisation unit does not know it, so it cannot remind you of it. It can, however, let you choose a new one.

Before you ask for help

1. Check that Caps Lock is off and that the keyboard is set to the right language.
2. After several failed attempts the account is locked for a few minutes to protect it. Wait a quarter of an hour, then try once more.

If you still cannot sign in

1. Ask a colleague in your entity to open a ticket for you, in the category “Account and access”.
2. The ticket should give your full name, your department and an extension where we can reach you.
3. An agent checks your identity, then gives you a temporary password, to be replaced the first time you sign in.

Choosing a good password

A long phrase that is easy to remember is better than a short, complicated word. Do not use this password anywhere else, and never tell it to anyone, not even an agent of the unit.$$,
true),
('NETWORK',
'Se connecter au Wi-Fi du campus',
'الاتصال بشبكة الواي فاي في الحرم الجامعي',
'Connecting to the campus Wi-Fi',
$$Le Wi-Fi du campus est ouvert au personnel, avec le compte universitaire habituel.

Se connecter

1. Dans les réglages Wi-Fi de votre appareil, choisissez le réseau réservé au personnel. Son nom est affiché à l’accueil de chaque bâtiment.
2. Saisissez l’identifiant et le mot de passe de votre compte universitaire.
3. L’appareil se reconnectera ensuite de lui-même.

Si la connexion échoue

- Demandez à l’appareil d’oublier ce réseau, puis recommencez. C’est indispensable après un changement de mot de passe.
- Activez puis désactivez le mode avion, ou redémarrez l’appareil.
- Essayez depuis un autre endroit du bâtiment : le signal est plus faible dans les sous-sols et au bout des couloirs.

Si le problème continue, ouvrez un ticket dans la catégorie « Réseau et internet ». Précisez le bâtiment, la salle, l’heure et le type d’appareil, et dites si vos collègues rencontrent la même difficulté.

Évitez les réseaux ouverts dont vous ne connaissez pas l’origine, même si leur nom ressemble à celui de l’université.$$,
$$شبكة الواي فاي في الحرم الجامعي متاحة للموظفين بواسطة حسابهم الجامعي المعتاد.

طريقة الاتصال

1. في إعدادات الواي فاي بجهازكم، اختاروا الشبكة المخصصة للموظفين. ويوجد اسمها معلقا في مكتب الاستقبال بكل بناية.
2. أدخلوا اسم المستخدم وكلمة المرور الخاصين بحسابكم الجامعي.
3. سيتصل الجهاز بعد ذلك بالشبكة تلقائيا.

إذا تعذر الاتصال

- احذفوا هذه الشبكة من الشبكات المحفوظة في الجهاز، ثم أعيدوا المحاولة. وهذه الخطوة ضرورية بعد تغيير كلمة المرور.
- فعلوا وضع الطيران ثم أوقفوه، أو أعيدوا تشغيل الجهاز.
- جربوا من مكان آخر في البناية، فالإشارة أضعف في الطوابق السفلية وفي أطراف الممرات.

إذا استمر المشكل، فافتحوا تذكرة في صنف «الشبكة والإنترنت»، واذكروا البناية والقاعة والساعة ونوع الجهاز، وهل يواجه زملاؤكم الصعوبة نفسها.

تجنبوا الشبكات المفتوحة التي لا تعرفون مصدرها، حتى وإن كان اسمها يشبه اسم الجامعة.$$,
$$The campus Wi-Fi is open to staff, with their usual university account.

Connecting

1. In the Wi-Fi settings of your device, choose the network reserved for staff. Its name is displayed at the reception desk of every building.
2. Enter the user name and password of your university account.
3. From then on, the device reconnects by itself.

If the connection fails

- Tell the device to forget this network, then try again. You must do this after changing your password.
- Turn airplane mode on and off again, or restart the device.
- Try from another part of the building: the signal is weaker in basements and at the ends of corridors.

If the problem continues, open a ticket in the category “Network and internet”. Give the building, the room, the time and the type of device, and say whether your colleagues have the same difficulty.

Avoid open networks whose origin you do not know, even if their name looks like that of the university.$$,
true),
('HARDWARE',
'L’imprimante ne fonctionne pas',
'الطابعة لا تعمل',
'The printer does not work',
$$La plupart des pannes d’impression se règlent en quelques minutes, sans attendre un technicien.

À vérifier dans l’ordre

1. L’imprimante est allumée et n’affiche aucun message : papier absent, bourrage, capot ouvert ou cartouche vide.
2. Le câble réseau ou USB est bien branché aux deux extrémités.
3. L’imprimante choisie dans la fenêtre d’impression est bien celle de votre bureau.
4. Aucun document n’est bloqué dans la file d’attente. Si c’est le cas, annulez-le, puis relancez l’impression.
5. Éteignez l’imprimante, attendez trente secondes, puis rallumez-la.

En cas de bourrage, retirez le papier doucement, dans le sens où il avance. N’utilisez jamais d’objet pointu et ne forcez pas.

Si la panne persiste

Ouvrez un ticket dans la catégorie « Matériel » et indiquez :

- la marque et le modèle de l’imprimante, ainsi que son numéro d’inventaire ;
- le bâtiment et le bureau où elle se trouve ;
- le message affiché, mot pour mot ;
- si la panne touche une seule personne ou tout le service.

Une cartouche à remplacer se demande de la même manière.$$,
$$يمكن حل معظم أعطال الطباعة في بضع دقائق دون انتظار تدخل تقني.

ما ينبغي التحقق منه بالترتيب

1. الطابعة مشغلة ولا تعرض أي رسالة: نفاد الورق، أو انحشاره، أو غطاء مفتوح، أو خرطوشة فارغة.
2. سلك الشبكة أو سلك USB موصول جيدا من الطرفين.
3. الطابعة المختارة في نافذة الطباعة هي فعلا طابعة مكتبكم.
4. لا توجد وثيقة عالقة في قائمة الانتظار. وإن وُجدت، فألغوها ثم أعيدوا الطباعة.
5. أطفئوا الطابعة، وانتظروا ثلاثين ثانية، ثم أعيدوا تشغيلها.

إذا انحشر الورق، فاسحبوه برفق في اتجاه خروجه. لا تستعملوا أبدا أداة حادة ولا تسحبوه بالقوة.

إذا استمر العطل

افتحوا تذكرة في صنف «العتاد»، واذكروا فيها:

- علامة الطابعة وطرازها ورقم جردها؛
- البناية والمكتب اللذين توجد فيهما؛
- نص الرسالة المعروضة كما هو؛
- هل يخص العطل شخصا واحدا أم المصلحة كلها.

ويُطلب استبدال الخرطوشة بالطريقة نفسها.$$,
$$Most printing problems can be solved in a few minutes, without waiting for a technician.

What to check, in this order

1. The printer is on and shows no message: no paper, paper jam, open cover or empty cartridge.
2. The network or USB cable is firmly plugged in at both ends.
3. The printer chosen in the print window really is the one in your office.
4. No document is stuck in the queue. If there is one, cancel it, then print again.
5. Switch the printer off, wait thirty seconds, then switch it on again.

If paper is jammed, pull it out gently, in the direction in which it moves. Never use a sharp object, and do not force it.

If it still does not work

Open a ticket in the category “Hardware” and give:

- the make and model of the printer, and its inventory number;
- the building and the office where it stands;
- the message displayed, word for word;
- whether the problem affects one person or the whole department.

Ask for a new cartridge in the same way.$$,
true),
('SOFTWARE',
'Demander l’installation d’un logiciel',
'طلب تثبيت برنامج معلوماتي',
'Requesting software',
$$Les logiciels des postes de travail sont installés par le pôle de digitalisation. Cela garantit que les licences sont en règle et que les mises à jour de sécurité sont suivies.

Préparer la demande

Ouvrez un ticket dans la catégorie « Logiciel », un par logiciel, et indiquez :

- le nom du logiciel et, si elle compte, la version souhaitée ;
- l’usage prévu : enseignement, recherche ou gestion ;
- les postes concernés, avec leur numéro d’inventaire ;
- la date à laquelle vous en avez besoin.

Ce qui se passe ensuite

1. L’agent vérifie si l’université dispose déjà d’une licence, ou s’il existe un équivalent libre.
2. Si une licence doit être achetée, la demande suit la procédure d’achat de votre entité. Prévoyez alors plusieurs semaines.
3. L’installation se fait à distance ou sur place, à un moment convenu avec vous.

Pour un cours ou un examen, faites votre demande au moins trois semaines avant la première séance.

N’installez pas de logiciel téléchargé sur un site inconnu, ni de version dont la protection a été contournée. C’est l’une des principales sources de virus.$$,
$$يتولى قطب الرقمنة تثبيت البرامج على الحواسيب المهنية، وذلك لضمان سلامة التراخيص وتتبع التحديثات الأمنية.

إعداد الطلب

افتحوا تذكرة لكل برنامج في صنف «البرمجيات»، واذكروا فيها:

- اسم البرنامج، والإصدار المطلوب إن كان ذلك مهما؛
- الغرض من استعماله: التدريس أو البحث أو التدبير؛
- الحواسيب المعنية مع أرقام جردها؛
- التاريخ الذي تحتاجون فيه إلى البرنامج.

المراحل الموالية

1. يتحقق العون المكلف مما إذا كانت الجامعة تتوفر على ترخيص، أو مما إذا كان هناك برنامج حر مماثل.
2. إذا تطلب الأمر شراء ترخيص، يخضع الطلب لمسطرة الشراء المعمول بها في جهتكم، وقد يستغرق ذلك عدة أسابيع.
3. يتم التثبيت عن بعد أو في عين المكان، في وقت يُتفق عليه معكم.

إذا كان البرنامج مخصصا لدرس أو امتحان، فقدموا الطلب قبل الحصة الأولى بثلاثة أسابيع على الأقل.

لا تثبتوا برامج محملة من مواقع مجهولة، ولا نسخا مقرصنة، فهي من أهم مصادر الفيروسات.$$,
$$Software on work computers is installed by the digitalisation unit. This makes sure that licences are in order and that security updates are applied.

Preparing the request

Open a ticket in the category “Software”, one for each program, and give:

- the name of the software and, if it matters, the version you want;
- what it is for: teaching, research or administration;
- the computers concerned, with their inventory numbers;
- the date by which you need it.

What happens next

1. The agent checks whether the university already has a licence, or whether there is a free equivalent.
2. If a licence has to be bought, the request follows the purchasing procedure of your entity. Allow several weeks in that case.
3. The software is installed remotely or on site, at a time agreed with you.

For a course or an exam, send your request at least three weeks before the first session.

Do not install software downloaded from an unknown site, or a version whose protection has been removed. This is one of the main sources of viruses.$$,
true),
('OTHER',
'Reconnaître un courriel suspect',
'التعرف على رسالة إلكترونية مشبوهة',
'Recognising a suspicious email',
$$Des escrocs envoient des messages qui imitent ceux d’une administration, d’une banque ou d’un collègue, pour obtenir un mot de passe ou un paiement.

Les signes qui doivent alerter

- Le message vous presse d’agir : compte bientôt fermé, dernier rappel, sanction.
- L’adresse de l’expéditeur ne correspond pas au nom affiché, ou diffère d’une lettre de l’adresse habituelle.
- On vous demande un mot de passe, un code reçu par téléphone ou des coordonnées bancaires.
- Une pièce jointe que vous n’attendiez pas, ou un lien dont l’adresse réelle est inconnue. Pour la voir, placez le pointeur sur le lien sans cliquer.

Que faire

1. Ne répondez pas, ne cliquez sur aucun lien et n’ouvrez pas la pièce jointe.
2. En cas de doute, appelez l’expéditeur à un numéro que vous connaissez déjà, jamais à celui du message.
3. Ouvrez un ticket dans la catégorie « Autre » : donnez l’adresse de l’expéditeur, l’objet et l’heure de réception. Ne transférez pas le message à vos collègues.

Si vous avez déjà cliqué ou donné votre mot de passe

Ouvrez immédiatement un ticket de priorité « Urgente » et dites exactement ce que vous avez fait. Si un fichier s’est ouvert, débranchez aussi l’ordinateur du réseau et utilisez un autre poste. Personne ne vous le reprochera : une alerte rapide protège toute l’université.

Le pôle de digitalisation ne demande jamais un mot de passe, ni par courriel, ni par téléphone.$$,
$$يرسل بعض المحتالين رسائل تقلد رسائل إدارة أو بنك أو زميل، بهدف الحصول على كلمة مرور أو على أداء مالي.

علامات تستدعي الحذر

- تدفعكم الرسالة إلى التصرف بسرعة: إغلاق وشيك للحساب، أو تذكير أخير، أو عقوبة.
- لا يطابق عنوان المرسل الاسم المعروض، أو يختلف عن العنوان المعتاد بحرف واحد.
- يُطلب منكم إرسال كلمة مرور، أو رمز توصلتم به عبر الهاتف، أو بيانات بنكية.
- مرفق لم تكونوا تنتظرونه، أو رابط يحيل على عنوان مجهول. ولمعرفة العنوان الحقيقي، ضعوا المؤشر على الرابط دون النقر عليه.

ما الذي ينبغي فعله

1. لا تردوا على الرسالة، ولا تنقروا على أي رابط، ولا تفتحوا المرفق.
2. عند الشك، اتصلوا بالمرسل على رقم تعرفونه مسبقا، وليس على الرقم الوارد في الرسالة.
3. افتحوا تذكرة في صنف «أخرى»، واذكروا عنوان المرسل وموضوع الرسالة وساعة التوصل بها. ولا تعيدوا توجيه الرسالة إلى زملائكم.

إذا سبق لكم النقر على الرابط أو إرسال كلمة المرور

افتحوا فورا تذكرة ذات أولوية «مستعجلة»، واذكروا بدقة ما قمتم به. وإذا فُتح ملف ما، فافصلوا الحاسوب أيضا عن الشبكة واستعملوا جهازا آخر. لن يلومكم أحد على ذلك، فالإبلاغ السريع يحمي الجامعة كلها.

لا يطلب قطب الرقمنة أبدا كلمة المرور، لا عبر البريد الإلكتروني ولا عبر الهاتف.$$,
$$Fraudsters send messages that imitate those of a public office, a bank or a colleague, to obtain a password or a payment.

Warning signs

- The message urges you to act at once: account about to be closed, last reminder, penalty.
- The sender’s address does not match the name displayed, or differs from the usual address by one letter.
- You are asked for a password, a code sent to your phone or bank details.
- An attachment you were not expecting, or a link whose real address is unknown. To see it, place the pointer on the link without clicking.

What to do

1. Do not reply, do not click on any link and do not open the attachment.
2. If in doubt, call the sender on a number you already know, never on the one in the message.
3. Open a ticket in the category “Other”: give the sender’s address, the subject and the time you received the message. Do not forward it to your colleagues.

If you have already clicked, or given your password

Open a ticket with the priority “Urgent” immediately and say exactly what you did. If a file opened, also disconnect the computer from the network and use another one. Nobody will blame you: a quick warning protects the whole university.

The digitalisation unit never asks for a password, by email or by phone.$$,
true),
('OTHER',
'Que se passe-t-il après l’ouverture d’un ticket ?',
'ماذا يحدث بعد فتح التذكرة؟',
'What happens after you open a ticket?',
$$Votre ticket reçoit un numéro et arrive aussitôt au pôle de digitalisation. Tous les membres de votre entité peuvent le consulter et y répondre ; les autres entités ne le voient pas.

Les étapes

- Nouveau : le ticket est enregistré et attend d’être pris en charge.
- En cours : un agent s’en occupe.
- En attente du demandeur : l’agent a besoin d’une information. Le traitement reprend dès que vous répondez dans le ticket.
- Résolu : l’agent a apporté une solution. Vérifiez qu’elle vous convient.
- Clos : le ticket est terminé et n’accepte plus de message.

Si la solution ne convient pas

Tant que le ticket est résolu mais pas encore clos, utilisez « Rouvrir le ticket » et expliquez ce qui ne va pas. Une fois le ticket clos, ouvrez-en un nouveau et rappelez le numéro de l’ancien.

Pour être aidé plus vite

- Décrivez un seul problème par ticket.
- Dites ce que vous faisiez, ce que vous attendiez et ce qui s’est produit.
- Réservez la priorité « Urgente » aux situations qui empêchent tout un service de travailler.
- N’ouvrez pas un second ticket pour relancer le premier : ajoutez-y un message.$$,
$$تحصل تذكرتكم على رقم وتصل فورا إلى قطب الرقمنة. ويمكن لجميع أعضاء جهتكم الاطلاع عليها والرد فيها، أما الجهات الأخرى فلا تراها.

المراحل

- جديدة: سُجلت التذكرة وهي في انتظار من يتكفل بها.
- قيد المعالجة: يتولى أحد الأعوان معالجتها.
- في انتظار صاحب الطلب: يحتاج العون إلى معلومة منكم. وتُستأنف المعالجة بمجرد ردكم في التذكرة.
- محلولة: قدم العون حلا. تأكدوا من أنه يناسبكم.
- مغلقة: انتهت معالجة التذكرة ولم تعد تقبل أي رسالة.

إذا لم يكن الحل مناسبا

ما دامت التذكرة محلولة ولم تُغلق بعد، اختاروا «إعادة فتح التذكرة» واشرحوا موضع الخلل. أما إذا أُغلقت، فافتحوا تذكرة جديدة واذكروا فيها رقم التذكرة السابقة.

للحصول على المساعدة بشكل أسرع

- خصصوا كل تذكرة لمشكل واحد.
- اذكروا ما كنتم تقومون به، وما كنتم تنتظرونه، وما حدث فعلا.
- لا تختاروا أولوية «مستعجلة» إلا في الحالات التي تمنع مصلحة بأكملها من العمل.
- لا تفتحوا تذكرة ثانية للتذكير بالأولى، بل أضيفوا إليها رسالة.$$,
$$Your ticket is given a number and reaches the digitalisation unit at once. Everyone in your entity can read it and reply to it; other entities do not see it.

The steps

- New: the ticket is recorded and waiting for an agent.
- In progress: an agent is working on it.
- Waiting for the requester: the agent needs some information. Work resumes as soon as you reply in the ticket.
- Resolved: the agent has provided a solution. Check that it suits you.
- Closed: the ticket is finished and takes no more messages.

If the solution does not suit you

As long as the ticket is resolved but not yet closed, use “Reopen the ticket” and explain what is wrong. Once it is closed, open a new one and mention the number of the old one.

To get help faster

- Describe only one problem in each ticket.
- Say what you were doing, what you expected and what happened.
- Keep the priority “Urgent” for situations that stop a whole department from working.
- Do not open a second ticket to follow up on the first: add a message to it.$$,
true);
