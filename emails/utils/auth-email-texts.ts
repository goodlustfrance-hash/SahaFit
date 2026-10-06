/**
 * Texts of the account e-mails (address confirmation, password reset) in the 7 languages of the site, picked from
 * the member's language (User.locale, stored at sign-up). French when the language is unknown.
 */
export const AUTH_EMAIL_TEXTS = {
  fr: {
    layout: {
      tagline: "Ton profil. Tes objectifs. Ta progression. Un espace pour chaque sportif et chaque coach.",
      signoff: "À bientôt sur le tapis,",
      team: "L'équipe SahaFit",
    },
    verify: {
      subject: "Confirme ton adresse e-mail – SahaFit",
      preview: "Confirme ton adresse e-mail pour SahaFit",
      heading: "Bienvenue sur SahaFit !",
      body: "Merci pour ton inscription. Il ne reste qu'une étape : confirme ton adresse e-mail en cliquant sur le bouton ci-dessous. Tu seras ensuite connecté automatiquement.",
      button: "Confirmer mon adresse e-mail",
      ignore: "Si tu n'es pas à l'origine de cette inscription, ignore simplement cet e-mail.",
      text: "Ouvre ce lien pour confirmer ton adresse e-mail SahaFit :",
    },
    reset: {
      subject: "Réinitialise ton mot de passe – SahaFit",
      preview: "Réinitialise ton mot de passe SahaFit",
      heading: "Nouveau mot de passe",
      body: "Tu as demandé à réinitialiser le mot de passe de ton compte SahaFit. Clique sur le bouton pour en choisir un nouveau. Ce lien reste valable une heure.",
      button: "Choisir un nouveau mot de passe",
      ignore: "Si tu n'es pas à l'origine de cette demande, ignore cet e-mail : ton mot de passe reste inchangé.",
      text: "Choisis un nouveau mot de passe SahaFit en ouvrant ce lien :",
    },
    fallback: "Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :",
  },
  en: {
    layout: {
      tagline: "Your profile. Your goals. Your progress. A space for every athlete and every coach.",
      signoff: "See you on the mat,",
      team: "The SahaFit team",
    },
    verify: {
      subject: "Confirm your e-mail address – SahaFit",
      preview: "Confirm your e-mail address for SahaFit",
      heading: "Welcome to SahaFit!",
      body: "Thanks for signing up. One step left: confirm your e-mail address with the button below. You will then be signed in automatically.",
      button: "Confirm my e-mail address",
      ignore: "If you did not sign up, just ignore this e-mail.",
      text: "Open this link to confirm your SahaFit e-mail address:",
    },
    reset: {
      subject: "Reset your password – SahaFit",
      preview: "Reset your SahaFit password",
      heading: "New password",
      body: "You asked to reset the password of your SahaFit account. Tap the button to choose a new one. This link is valid for one hour.",
      button: "Choose a new password",
      ignore: "If you did not ask for this, ignore this e-mail: your password stays the same.",
      text: "Choose a new SahaFit password by opening this link:",
    },
    fallback: "If the button does not work, copy this link into your browser:",
  },
  es: {
    layout: {
      tagline: "Tu perfil. Tus objetivos. Tu progreso. Un espacio para cada deportista y cada entrenador.",
      signoff: "¡Nos vemos en el tapiz!",
      team: "El equipo de SahaFit",
    },
    verify: {
      subject: "Confirma tu dirección de correo – SahaFit",
      preview: "Confirma tu dirección de correo para SahaFit",
      heading: "¡Bienvenido a SahaFit!",
      body: "Gracias por registrarte. Solo queda un paso: confirma tu dirección de correo con el botón de abajo. Después iniciarás sesión automáticamente.",
      button: "Confirmar mi correo",
      ignore: "Si no te has registrado, simplemente ignora este correo.",
      text: "Abre este enlace para confirmar tu correo de SahaFit:",
    },
    reset: {
      subject: "Restablece tu contraseña – SahaFit",
      preview: "Restablece tu contraseña de SahaFit",
      heading: "Nueva contraseña",
      body: "Pediste restablecer la contraseña de tu cuenta SahaFit. Pulsa el botón para elegir una nueva. Este enlace es válido durante una hora.",
      button: "Elegir una nueva contraseña",
      ignore: "Si no lo pediste, ignora este correo: tu contraseña no cambia.",
      text: "Elige una nueva contraseña de SahaFit abriendo este enlace:",
    },
    fallback: "Si el botón no funciona, copia este enlace en tu navegador:",
  },
  pt: {
    layout: {
      tagline: "O seu perfil. Os seus objetivos. O seu progresso. Um espaço para cada atleta e cada treinador.",
      signoff: "Até breve no tapete,",
      team: "A equipa SahaFit",
    },
    verify: {
      subject: "Confirme o seu endereço de e-mail – SahaFit",
      preview: "Confirme o seu endereço de e-mail para o SahaFit",
      heading: "Bem-vindo ao SahaFit!",
      body: "Obrigado pelo seu registo. Falta só um passo: confirme o seu endereço de e-mail com o botão abaixo. Depois, a sessão é iniciada automaticamente.",
      button: "Confirmar o meu e-mail",
      ignore: "Se não se registou, ignore simplesmente este e-mail.",
      text: "Abra este link para confirmar o seu e-mail SahaFit:",
    },
    reset: {
      subject: "Redefina a sua palavra-passe – SahaFit",
      preview: "Redefina a sua palavra-passe do SahaFit",
      heading: "Nova palavra-passe",
      body: "Pediu para redefinir a palavra-passe da sua conta SahaFit. Toque no botão para escolher uma nova. Este link é válido durante uma hora.",
      button: "Escolher uma nova palavra-passe",
      ignore: "Se não fez este pedido, ignore este e-mail: a sua palavra-passe não muda.",
      text: "Escolha uma nova palavra-passe SahaFit abrindo este link:",
    },
    fallback: "Se o botão não funcionar, copie este link para o seu navegador:",
  },
  ru: {
    layout: {
      tagline: "Ваш профиль. Ваши цели. Ваш прогресс. Пространство для каждого спортсмена и каждого тренера.",
      signoff: "До встречи на коврике,",
      team: "Команда SahaFit",
    },
    verify: {
      subject: "Подтвердите адрес электронной почты – SahaFit",
      preview: "Подтвердите адрес электронной почты для SahaFit",
      heading: "Добро пожаловать в SahaFit!",
      body: "Спасибо за регистрацию. Остался один шаг: подтвердите адрес электронной почты кнопкой ниже. После этого вы войдёте автоматически.",
      button: "Подтвердить адрес",
      ignore: "Если вы не регистрировались, просто проигнорируйте это письмо.",
      text: "Откройте эту ссылку, чтобы подтвердить адрес в SahaFit:",
    },
    reset: {
      subject: "Сброс пароля – SahaFit",
      preview: "Сброс пароля SahaFit",
      heading: "Новый пароль",
      body: "Вы запросили сброс пароля аккаунта SahaFit. Нажмите кнопку, чтобы выбрать новый. Ссылка действует один час.",
      button: "Выбрать новый пароль",
      ignore: "Если вы этого не запрашивали, проигнорируйте письмо: пароль не изменится.",
      text: "Выберите новый пароль SahaFit по этой ссылке:",
    },
    fallback: "Если кнопка не работает, скопируйте эту ссылку в браузер:",
  },
  "zh-CN": {
    layout: {
      tagline: "你的资料，你的目标，你的进步。为每一位运动者和每一位教练打造的专属空间。",
      signoff: "训练垫上见，",
      team: "SahaFit 团队",
    },
    verify: {
      subject: "确认你的电子邮件地址 – SahaFit",
      preview: "确认你在 SahaFit 的电子邮件地址",
      heading: "欢迎来到 SahaFit！",
      body: "感谢注册。只差一步：点击下方按钮确认你的电子邮件地址，之后将自动登录。",
      button: "确认我的电子邮件",
      ignore: "如果不是你本人注册，请忽略此邮件。",
      text: "打开此链接确认你的 SahaFit 电子邮件地址：",
    },
    reset: {
      subject: "重置你的密码 – SahaFit",
      preview: "重置你的 SahaFit 密码",
      heading: "新密码",
      body: "你申请重置 SahaFit 账户的密码。点击按钮设置新密码。此链接一小时内有效。",
      button: "设置新密码",
      ignore: "如果不是你本人申请，请忽略此邮件：你的密码不会改变。",
      text: "打开此链接设置新的 SahaFit 密码：",
    },
    fallback: "如果按钮无效，请将此链接复制到浏览器：",
  },
  ar: {
    layout: { tagline: "ملفك. أهدافك. تقدّمك. مساحة لكل رياضي ولكل مدرّب.", signoff: "نراك قريبًا على البساط،", team: "فريق SahaFit" },
    verify: {
      subject: "أكّد عنوان بريدك الإلكتروني – SahaFit",
      preview: "أكّد عنوان بريدك الإلكتروني في SahaFit",
      heading: "مرحبًا بك في SahaFit!",
      body: "شكرًا على تسجيلك. بقيت خطوة واحدة: أكّد عنوان بريدك الإلكتروني بالزر أدناه، وسيتم تسجيل دخولك تلقائيًا بعد ذلك.",
      button: "تأكيد بريدي الإلكتروني",
      ignore: "إذا لم تقم بالتسجيل، فتجاهل هذه الرسالة ببساطة.",
      text: "افتح هذا الرابط لتأكيد بريدك الإلكتروني في SahaFit:",
    },
    reset: {
      subject: "إعادة تعيين كلمة المرور – SahaFit",
      preview: "إعادة تعيين كلمة مرور SahaFit",
      heading: "كلمة مرور جديدة",
      body: "طلبت إعادة تعيين كلمة مرور حسابك في SahaFit. اضغط على الزر لاختيار كلمة جديدة. هذا الرابط صالح لمدة ساعة.",
      button: "اختيار كلمة مرور جديدة",
      ignore: "إذا لم تطلب ذلك، فتجاهل هذه الرسالة: كلمة مرورك لن تتغير.",
      text: "اختر كلمة مرور جديدة لـ SahaFit عبر هذا الرابط:",
    },
    fallback: "إذا لم يعمل الزر، انسخ هذا الرابط في متصفحك:",
  },
} as const;

export type AuthEmailLocale = keyof typeof AUTH_EMAIL_TEXTS;

export function authEmailTexts(locale: string | null | undefined) {
  return AUTH_EMAIL_TEXTS[(locale && Object.hasOwn(AUTH_EMAIL_TEXTS, locale) ? locale : "fr") as AuthEmailLocale];
}
