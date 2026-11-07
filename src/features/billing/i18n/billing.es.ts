/** "billing" namespace, Spanish (Spain, informal "tú"): offers page, locks on the Premium features, "My subscription". */
export const billingEs = {
  meta_title: "Suscripciones de SahaFit: Premium y planes para entrenadores",
  meta_description:
    "SahaFit Premium: todos los programas de todos los niveles, carrera con GPS, asaltos guiados, pulso con la cámara, Coach IA y Chef IA cada mes. Planes para entrenadores de 5 alumnos a ilimitados. Prueba gratis, sin permanencia.",
  page_title: "Elige tu plan",
  page_subtitle: "Entrena sin límites o haz crecer tu actividad de entrenador con tu propia marca.",
  tab_athlete: "Deportista",
  tab_coach: "Entrenador",
  monthly: "Mensual",
  yearly: "Anual",
  yearly_saving: "-{percent} %",
  per_month: "/ mes",
  per_year: "/ año",
  equivalent: "equivale a {price} / mes",
  trial: "{days} días gratis",
  trial_24h: "24 h gratis",
  no_commitment: "Sin permanencia",
  popular: "El más elegido",
  plans: {
    free: { name: "Gratis", tagline: "Para descubrir SahaFit" },
    premium: { name: "Premium", tagline: "Para ir más lejos, en todos los niveles" },
    coach_starter: { name: "Coach Starter", tagline: "Para lanzar tu actividad", students: "Hasta 5 alumnos" },
    coach_pro: { name: "Coach Pro", tagline: "Para entrenadores de gimnasio", students: "Hasta 30 alumnos" },
    coach_elite: { name: "Coach Elite", tagline: "Clubes, gimnasios e influencers", students: "Alumnos ilimitados" },
    premium_monthly: "Premium mensual",
    premium_yearly: "Premium anual",
  },
  features: {
    free_workout: "Sesión a medida y seguimiento de tus series",
    free_timers: "Temporizadores Tabata, HIIT y de asaltos",
    free_calculators: "Calculadoras: IMC, calorías, 1RM, zonas cardíacas",
    free_beginner: "Programas de nivel Principiante: fitness, Pilates y combate",
    free_videos: "Sesiones en vídeo para seguir, todos los niveles",
    free_ai: "2 análisis de fotos con IA y 20 mensajes al coach IA, gratis",
    premium_levels: "Todos los programas, todos los niveles: fitness, Pilates, boxeo, MMA, muay thai, grappling",
    premium_gps: "Carrera con GPS: recorrido, ritmo, pasos y calorías",
    premium_rounds: "Asaltos guiados en el saco y de sombra, todos los niveles",
    premium_fridge: "Chef IA: 30 análisis de fotos o menús al mes (recetas y macros)",
    premium_heart: "Pulso medido con la cámara del móvil",
    premium_ai: "Coach IA: 100 mensajes al mes",
    coach_premium: "Premium incluido para ti",
    coach_logo: "Tu logo en tus programas y tus correos",
    coach_programs: "Programas personalizados enviados a tus alumnos",
    coach_alerts: "Alertas del coach IA sobre tus alumnos (dolores, motivación)",
    coach_discount: "-20 % en Premium para tus alumnos",
  },
  cta_trial: "Probar {days} días gratis",
  cta_trial_24h: "Probar 24 h gratis",
  cta_subscribe: "Suscribirme",
  cta_current: "Tu plan actual",
  cta_change: "Cambiar de plan",
  cta_signup: "Crear mi cuenta para empezar",
  cta_free: "Empezar gratis",
  consent_terms: "Acepto las {link} de SahaFit.",
  consent_terms_link: "condiciones generales de venta",
  consent_withdrawal: "Solicito el acceso inmediato y renuncio a mi derecho de desistimiento de 14 días.",
  consent_required: "Marca las dos casillas para continuar.",
  payments_off: "El pago en línea estará disponible muy pronto.",
  error_checkout: "No se ha podido iniciar el pago. Inténtalo de nuevo en un momento.",
  redirecting: "Redirigiendo al pago seguro…",
  secure: "Pago seguro con Stripe (tarjeta, Apple Pay, Google Pay). Cancela cuando quieras en pocos clics. Impuestos incluidos.",
  student_discount: "Tu entrenador te ofrece un -{percent} % en Premium: el descuento se aplica al pagar.",
  current: {
    title: "Mi suscripción",
    free: "Usas la versión gratuita de SahaFit.",
    plan: "Plan: {plan}",
    trial_until: "Prueba gratuita hasta el {date}",
    renews: "Se renueva el {date}",
    ends: "Tu suscripción termina el {date}",
    past_due: "El último pago ha fallado: actualiza tu tarjeta para conservar tu acceso.",
    grant: "Acceso Premium ofrecido por SahaFit",
    grant_until: "Acceso Premium ofrecido hasta el {date}",
    admin: "Cuenta de administrador: todo está desbloqueado.",
    manage: "Gestionar mi suscripción",
    manage_hint: "Cambiar de plan o de tarjeta, facturas, cancelación.",
    see_offers: "Ver los planes",
    students: "Alumnos: {used} / {max}",
    students_unlimited: "Alumnos: {used} (ilimitados)",
  },
  success: {
    title: "¡Te damos la bienvenida a SahaFit {plan}!",
    text: "Tu acceso está activo. Stripe te envía el recibo por correo electrónico.",
    pending: "Pago recibido: tu acceso se activará en unos segundos. Recarga la página si hace falta.",
  },
  cancelled: "Pago cancelado: no se ha cobrado nada.",
  faq_title: "Preguntas frecuentes",
  faq: {
    cancel_q: "¿Puedo cancelar cuando quiera?",
    cancel_a: "Sí, en pocos clics desde «Gestionar mi suscripción». Conservas tu acceso hasta el final del periodo pagado.",
    cancel_a_ios:
      "Sí, en cualquier momento: toca «{manage}» en «{section}», o abre los ajustes de tu cuenta de Apple y luego Suscripciones. Cancela al menos 24 horas antes de la renovación. Conservas tu acceso hasta el final del periodo pagado.",
    trial_q: "¿Cómo funciona la prueba gratuita?",
    trial_a: "No pagas nada durante la prueba. Si cancelas antes de que termine, no se cobra nada. Una sola prueba por cuenta.",
    trial_a_ios:
      "Cuando se indica una prueba gratuita debajo del botón, no pagas nada durante la prueba. Si cancelas al menos 24 horas antes de que termine, no se cobra nada. Una sola prueba por cuenta de Apple.",
    coach_q: "¿Qué pasa cuando alcanzo el límite de alumnos?",
    coach_a: "Tus alumnos actuales conservan sus programas. Para añadir más, pasa al plan superior en un clic.",
    student_q: "Soy alumno de un entrenador, ¿tengo descuento?",
    student_a: "Sí: si tu entrenador tiene el plan Pro o Elite, tienes un -20 % en Premium, aplicado automáticamente al pagar.",
  },
  lock: {
    badge: "Premium",
    cta: "Desbloquear con Premium",
    cta_coach: "Ver los planes para entrenadores",
    close: "Cerrar",
    gps: {
      title: "La carrera con GPS es exclusiva de Premium",
      text: "Recorrido en el mapa, ritmo, pasos, calorías e historial completo vienen con Premium.",
    },
    heart_live: {
      title: "La medición con la cámara es exclusiva de Premium",
      text: "En la versión gratuita, marca tu pulso tocando la pantalla o escríbelo. Premium mide tu corazón con la cámara.",
    },
    bag_levels: {
      title: "Niveles intermedio y avanzado: Premium",
      text: "El nivel Principiante es gratis. Premium desbloquea todas las combinaciones guiadas en el saco y de sombra.",
    },
    programs: {
      title: "Este programa es exclusivo de Premium",
      text: "Los programas de nivel Principiante son gratis. Premium desbloquea todos los programas de fitness, de Pilates y de combate.",
    },
    fridge: {
      title: "Ya has usado tus análisis gratuitos",
      text: "Con Premium: 30 análisis de fotos o menús al mes, con recetas y macros. Después, tus créditos IA toman el relevo.",
    },
    coach: {
      title: "Elige tu plan de entrenador",
      text: "Tu logo, el envío de programas a tus alumnos y las alertas del coach IA vienen con los planes para entrenadores.",
    },
    coach_seats: {
      title: "Límite de alumnos alcanzado",
      text: "Tu plan incluye {max} alumnos. Pasa al plan superior para entrenar a más.",
    },
    coach_full: "Este entrenador ha alcanzado el límite de alumnos de su plan. Pídele que pase al plan superior.",
  },
  terms: {
    title: "Condiciones generales de venta",
    updated: "Última actualización: 12 de octubre de 2026",
    seller:
      "Las suscripciones de SahaFit las vende Software4u LLC, editor de SahaFit (saha-fit.com). Contacto: a través del formulario de contacto de la aplicación.",
    offers:
      "Ofertas: SahaFit Premium (mensual o anual) y los planes Coach Starter, Pro y Elite (mensuales). El contenido de cada oferta se describe en la página de suscripciones. Los precios incluyen impuestos.",
    payment:
      "Pago en saha-fit.com y en la aplicación de Android: con tarjeta, Apple Pay o Google Pay, a través de Stripe. SahaFit nunca ve ni guarda los datos de tu tarjeta. La suscripción se paga por adelantado para cada periodo.",
    store:
      "Suscripciones contratadas en la aplicación de iPhone: se pagan como compras integradas, a través de la App Store y el método de pago de tu cuenta de Apple, al precio indicado en la aplicación (impuestos incluidos). Se renuevan y se cancelan en los ajustes de suscripciones de tu cuenta de Apple o desde «Mi suscripción» en la aplicación; el acceso sigue abierto hasta el final del periodo pagado. Los reembolsos y el derecho de desistimiento de estas compras se rigen por las condiciones de la App Store. La aplicación de Android usa el mismo pago que el sitio web.",
    renewal:
      "Duración y renovación: la suscripción se renueva automáticamente al final de cada periodo (mes o año) hasta que se cancele. Se envía un recordatorio antes de la renovación anual.",
    trial:
      "Prueba gratuita: cuando una oferta incluye una prueba gratuita, su duración (de 24 horas a 7 días) se indica en la página de suscripciones y antes del pago. Solo se concede una vez por cuenta. Si no cancelas antes del final de la prueba, se cobra el primer periodo.",
    cancel:
      "Cancelación: en cualquier momento, en pocos clics, desde «Gestionar mi suscripción». El acceso sigue abierto hasta el final del periodo ya pagado; un periodo iniciado no se reembolsa a prorrata.",
    withdrawal:
      "Derecho de desistimiento: el acceso al contenido digital comienza con el pago. Al marcar la casilla que se muestra antes del pago, solicitas este acceso inmediato y renuncias expresamente a tu derecho de desistimiento de 14 días (artículo L221-28 del Código de Consumo francés).",
    student:
      "Descuento para alumnos: el alumno de un entrenador con el plan Pro o Elite obtiene un 20 % de descuento en Premium, aplicado al pagar, durante toda la vigencia de su suscripción.",
    coach:
      "Planes para entrenadores: cada plan fija un número máximo de alumnos (5, 30 o ilimitados). Un alumno cuenta en cuanto sigue uno de los programas del entrenador o se le ha enviado una invitación.",
    credits:
      "Créditos IA: se pueden comprar paquetes de 100, 300 o 1000 créditos con un pago único, sin suscripción, en saha-fit.com y en la aplicación de Android, o en la aplicación de iPhone (compra integrada, según las condiciones de la App Store). Se usan una vez agotados los mensajes y usos gratuitos de la cuenta (o las cuotas mensuales con Premium): 1 crédito por mensaje al Coach IA, 5 créditos por análisis de foto o menú del Chef IA. Un crédito usado en una solicitud que falla se devuelve automáticamente. Los créditos no caducan, no son reembolsables (salvo obligación legal) ni canjeables por dinero, y se eliminan con la cuenta. La renuncia al derecho de desistimiento descrita más arriba se aplica también a su compra en el sitio web y en la aplicación de Android.",
    credits_web:
      "Créditos IA: se pueden comprar paquetes de 100, 300 o 1000 créditos con un pago único, sin suscripción, en saha-fit.com y en la aplicación de Android. Se usan una vez agotados los mensajes y usos gratuitos de la cuenta (o las cuotas mensuales con Premium): 1 crédito por mensaje al Coach IA, 5 créditos por análisis de foto o menú del Chef IA. Un crédito usado en una solicitud que falla se devuelve automáticamente. Los créditos no caducan, no son reembolsables (salvo obligación legal) ni canjeables por dinero, y se eliminan con la cuenta. La renuncia al derecho de desistimiento descrita más arriba se aplica también a su compra en el sitio web y en la aplicación de Android.",
    changes:
      "Cambios de precio: un nuevo precio nunca se aplica a una suscripción en curso sin haberse anunciado antes por correo electrónico con al menos 30 días de antelación, con la posibilidad de cancelar.",
    law: "Legislación aplicable: estas condiciones se rigen por el derecho francés para los consumidores que residen en Francia. En caso de litigio, puedes recurrir gratuitamente a un mediador de consumo.",
  },
  /** Terms of sale in the iPhone app: purchases through the App Store only ({store}), nothing about the website's payment. */
  terms_store: {
    /** The store's name inside a sentence (with its article where the language needs one) */
    store_ios: "la App Store",
    seller:
      "En la aplicación, las suscripciones de SahaFit y los créditos IA los ofrece Software4u LLC, editor de SahaFit, y se venden a través de {store}, que cobra el pago. Contacto: a través del formulario de contacto de la aplicación.",
    offers:
      "Ofertas: SahaFit Premium (mensual o anual), los planes Coach Starter, Pro y Elite (mensuales) y paquetes de créditos IA. El contenido de cada oferta, su precio y su periodo se muestran en la aplicación antes de la compra. Los precios los fija {store} en la moneda de tu país.",
    payment:
      "Pago: cada compra en la aplicación es una compra integrada. La cobra {store} con el método de pago de tu cuenta cuando confirmas la compra, o al final de la prueba gratuita. SahaFit nunca ve tus datos de pago.",
    account:
      "Tu cuenta de SahaFit: las compras pertenecen a la cuenta de SahaFit con la que has iniciado sesión al comprar, en cada móvil donde la uses. El botón «{restore}» de la página de suscripciones las recupera tras reinstalar la aplicación o en un móvil nuevo.",
    renewal_ios:
      "Duración y renovación: la suscripción se renueva automáticamente al final de cada periodo (mes o año), salvo que se cancele al menos 24 horas antes del final del periodo. La renovación se cobra en las 24 horas anteriores al final del periodo.",
    trial_ios:
      "Prueba gratuita: cuando tu cuenta de Apple puede disfrutarla, la aplicación muestra su duración y el precio que se cobra después, antes de la compra. Apple la concede una sola vez por cuenta de Apple. Si no cancelas al menos 24 horas antes del final de la prueba, se cobra el primer periodo.",
    cancel_ios:
      "Cancelación: en cualquier momento en los ajustes de tu cuenta de Apple (Suscripciones), o con «{manage}» en la página de suscripciones. El acceso sigue abierto hasta el final del periodo ya pagado.",
    refunds:
      "Reembolsos y derecho de desistimiento: las compras integradas se rigen por las condiciones de {store}, donde se solicitan los reembolsos.",
    credits:
      "Créditos IA: los paquetes de 100, 300 o 1000 créditos se compran en la aplicación con una compra integrada única, sin suscripción. Se usan una vez agotados los mensajes y usos gratuitos de la cuenta (o las cuotas mensuales con Premium): 1 crédito por mensaje al Coach IA, 5 créditos por análisis de foto o menú del Chef IA. Un crédito usado en una solicitud que falla se devuelve automáticamente. Los créditos no caducan, no son canjeables por dinero y se eliminan con la cuenta.",
    changes:
      "Cambios de precio: antes de que un nuevo precio se aplique a una suscripción en curso, te avisa {store} y, cuando sus reglas lo exigen, te pide tu consentimiento.",
  },
  /** iPhone app (App Store, through RevenueCat): purchases through the store, {store} is its name. */
  store: {
    loading: "Cargando las ofertas de {store}…",
    unavailable: "Las ofertas de {store} no están disponibles por ahora. Inténtalo más tarde.",
    error: "La compra no se completó. Inténtalo de nuevo.",
    pending: "Compra pendiente de confirmación por {store}: tu acceso se abrirá en cuanto se confirme.",
    success: "Listo: tu suscripción está activa.",
    restore: "Restaurar mis compras",
    restored: "Compras restauradas.",
    nothing_to_restore: "No se encontró ninguna suscripción de SahaFit en esta cuenta de {store}.",
    manage: "Gestionar en {store}",
    managed_in_store: "Gestionada en {store}",
    managed_elsewhere: "Esta suscripción no se contrató en esta app: se gestiona donde la contrataste.",
    secure: "Pago seguro con {store}. Cancelable en cualquier momento en {store}.",
    terms: "Al suscribirte, aceptas las {link}.",
    /** Under each purchase button: the trial (when the store account can get it), then the price and its period */
    price_after_trial: "{trial}, después {price} {period}",
    price: "{price} {period}",
    /** App Store: Apple asks for the 24-hour notice and where to cancel */
    renewal_ios:
      "Se renueva automáticamente salvo que la canceles al menos 24 horas antes del final del periodo, en los ajustes de tu cuenta de Apple.",
  },
  /** Android app: Stripe's pages open in a browser tab, then the member comes back into the app */
  app_payment: {
    tab_hint: "El pago se abre en tu navegador y después vuelves a la app.",
    refreshing: "De vuelta en la app: actualizando…",
  },
  /** The page at the end of that tab (no session there): how it went, and the way back into the app */
  app_return: {
    success_title: "Pago confirmado",
    checkout_text: "Tu suscripción se está activando. Vuelve a la app SahaFit para disfrutarla.",
    credits_text: "Tus créditos IA están llegando a tu cuenta. Vuelve a la app SahaFit para usarlos.",
    cancel_title: "Pago cancelado",
    cancel_text: "No se ha cobrado nada. Puedes volver a la app SahaFit.",
    back_title: "Volver a SahaFit",
    portal_text: "Los cambios de tu suscripción aparecen en la app SahaFit en unos segundos.",
    button: "Volver a la app SahaFit",
    close_hint: "¿No se abre la app? Cierra esta pestaña.",
  },
} as const;
