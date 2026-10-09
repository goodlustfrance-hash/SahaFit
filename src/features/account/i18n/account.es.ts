/**
 * "account" namespace, Spanish, informal "tú": deleting one's account (profile card and public page), and the news e-mails
 * (profile switch, unsubscribe page).
 */
export const accountEs = {
  delete: {
    title: "Eliminar mi cuenta",
    hint: "Borra definitivamente tu cuenta y tus datos.",
    button: "Eliminar mi cuenta",
    dialog_title: "¿Eliminar tu cuenta?",
    what: "Tu perfil, tus sesiones, tus carreras, tus programas, tu seguimiento y tus ajustes se eliminan definitivamente. No se puede deshacer.",
    web_subscription: "Tu suscripción contratada en la web se cancela de inmediato.",
    store_subscription: "Tu suscripción de {store} no se cancela automáticamente: cancélala en {store}; si no, se seguirá cobrando.",
    store_manage: "Cancelar en {store}",
    web_subscription_app: "Tu suscripción actual se cancela de inmediato.",
    store_subscription_other:
      "Tu suscripción contratada en otro teléfono no se cancela automáticamente: cancélala desde el teléfono donde la contrataste; si no, se seguirá cobrando.",
    confirm_label: "Para confirmar, escribe tu correo electrónico: {email}",
    cancel: "Cancelar",
    confirm: "Eliminar definitivamente",
    deleting: "Eliminando…",
    error_email: "Esta dirección no corresponde a tu cuenta.",
    error_admin: "Una cuenta de administrador no puede eliminarse a sí misma.",
    error_billing: "No se pudo cancelar tu suscripción: no se ha eliminado nada. Inténtalo de nuevo en un momento.",
    error: "La eliminación ha fallado. Inténtalo de nuevo.",
  },
  deletion_page: {
    title: "Eliminar tu cuenta de SahaFit",
    intro: "Puedes eliminar tu cuenta y tus datos en cualquier momento, desde la aplicación o la web.",
    steps_title: "Desde la aplicación o saha-fit.com",
    step_1: "Inicia sesión en tu cuenta.",
    step_2: "Abre tu perfil.",
    step_3: "Toca «Eliminar mi cuenta», escribe tu correo electrónico y confirma.",
    no_access_title: "Sin acceso a tu cuenta",
    no_access: "Escríbenos a {email} desde la dirección de tu cuenta: eliminamos tu cuenta en un plazo de 30 días y te lo confirmamos.",
    deleted_title: "Lo que se elimina, de inmediato",
    deleted:
      "Tu perfil y todos los datos vinculados a tu cuenta: sesiones y series, carreras, programas, favoritos, seguimiento, conversaciones con el coach IA, ajustes y notificaciones.",
    kept_title: "Lo que se conserva",
    kept:
      "Las facturas de los pagos, que la ley obliga a conservar, en nuestro proveedor de pagos. Las compras hechas en Google Play o en la App Store siguen en el historial de tu cuenta de Google o de Apple. Las copias de seguridad técnicas desaparecen solas en un plazo de 30 días.",
    subscription_title: "¿Y tu suscripción?",
    subscription:
      "Una suscripción contratada en la web se cancela automáticamente. Una suscripción contratada en la aplicación se cancela en Google Play o en la App Store.",
    kept_ios:
      "Las facturas de los pagos, que la ley obliga a conservar. Las compras hechas en la App Store siguen en el historial de tu cuenta de Apple. Las copias de seguridad técnicas desaparecen solas en un plazo de 30 días.",
    kept_android:
      "Las facturas de los pagos, que la ley obliga a conservar. Las compras hechas en Google Play siguen en el historial de tu cuenta de Google. Las copias de seguridad técnicas desaparecen solas en un plazo de 30 días.",
    subscription_ios:
      "Una suscripción de la App Store no se cancela con la cuenta: cancélala en tu iPhone en Ajustes › tu nombre › Suscripciones; si no, se seguirá cobrando. Antes de que confirmes la eliminación, la app te muestra qué pasa con tu suscripción.",
    subscription_android:
      "Una suscripción de Google Play no se cancela con la cuenta: cancélala en Google Play › Pagos y suscripciones › Suscripciones; si no, se seguirá cobrando. Antes de que confirmes la eliminación, la app te muestra qué pasa con tu suscripción.",
  },
  /** The profile's switch for the announcement e-mails (off by default) */
  news_email: {
    label: "Recibir las novedades por e-mail",
    hint: "Novedades, noticias y eventos de SahaFit. Puedes darte de baja en cualquier momento.",
    error: "No se pudo guardar el ajuste. Inténtalo de nuevo.",
  },
  /** The page an e-mail's unsubscribe link opens (no account needed) */
  unsubscribed_page: {
    meta_title: "Baja de las novedades",
    ok_title: "Te has dado de baja",
    ok_text: "Ya no recibirás las novedades de SahaFit por e-mail. Los correos sobre tu cuenta seguirán llegando.",
    ok_reenable: "¿Cambiaste de opinión? Puedes volver a activarlas desde tu perfil.",
    ok_button: "Reactivar en mi perfil",
    invalid_title: "Este enlace no funciona",
    invalid_text:
      "El enlace para darte de baja está incompleto o se ha modificado. Puedes desactivar los correos de novedades desde tu perfil.",
    invalid_button: "Abrir mi perfil",
    home: "Volver al inicio",
  },
} as const;
