/**
 * "account" namespace, Portuguese: deleting one's account (profile card and public page), and the news e-mails
 * (profile switch, unsubscribe page).
 */
export const accountPt = {
  delete: {
    title: "Eliminar a minha conta",
    hint: "Apaga definitivamente a sua conta e os seus dados.",
    button: "Eliminar a minha conta",
    dialog_title: "Eliminar a sua conta?",
    what: "O seu perfil, treinos, corridas, programas, acompanhamento e definições são eliminados definitivamente. Não é possível anular.",
    web_subscription: "A sua assinatura feita no site é cancelada de imediato.",
    store_subscription: "A sua assinatura {store} não é cancelada automaticamente: cancele-a na {store}; caso contrário, continua a ser cobrada.",
    store_manage: "Cancelar na {store}",
    web_subscription_app: "A sua assinatura atual é cancelada de imediato.",
    store_subscription_other:
      "A sua assinatura feita noutro telemóvel não é cancelada automaticamente: cancele-a a partir do telemóvel onde a fez; caso contrário, continua a ser cobrada.",
    confirm_label: "Para confirmar, escreva o seu endereço de e-mail: {email}",
    cancel: "Cancelar",
    confirm: "Eliminar definitivamente",
    deleting: "A eliminar…",
    error_email: "Este endereço não corresponde à sua conta.",
    error_admin: "Uma conta de administrador não se pode eliminar a si própria.",
    error_billing: "Não foi possível cancelar a sua assinatura: nada foi eliminado. Tente de novo dentro de instantes.",
    error: "A eliminação falhou. Tente de novo.",
  },
  deletion_page: {
    title: "Eliminar a sua conta SahaFit",
    intro: "Pode eliminar a sua conta e os seus dados a qualquer momento, na aplicação ou no site.",
    steps_title: "Na aplicação ou em saha-fit.com",
    step_1: "Inicie sessão na sua conta.",
    step_2: "Abra o seu perfil.",
    step_3: "Toque em «Eliminar a minha conta», escreva o seu e-mail e confirme.",
    no_access_title: "Sem acesso à sua conta",
    no_access: "Escreva-nos para {email} a partir do endereço da sua conta: eliminamos a sua conta no prazo de 30 dias e confirmamos-lho.",
    deleted_title: "O que é eliminado, de imediato",
    deleted:
      "O seu perfil e todos os dados ligados à sua conta: treinos e séries, corridas, programas, favoritos, acompanhamento, conversas com o coach IA, definições e notificações.",
    kept_title: "O que é conservado",
    kept:
      "As faturas dos pagamentos, que a lei obriga a conservar, junto do nosso prestador de pagamentos. As compras feitas na Google Play ou na App Store continuam no histórico da sua conta Google ou Apple. As cópias de segurança técnicas desaparecem sozinhas no prazo de 30 dias.",
    subscription_title: "E a sua assinatura?",
    subscription:
      "Uma assinatura feita no site é cancelada automaticamente. Uma assinatura feita na aplicação cancela-se na Google Play ou na App Store.",
    kept_ios:
      "As faturas dos pagamentos, que a lei obriga a conservar. As compras feitas na App Store continuam no histórico da sua conta Apple. As cópias de segurança técnicas desaparecem sozinhas no prazo de 30 dias.",
    kept_android:
      "As faturas dos pagamentos, que a lei obriga a conservar. As compras feitas na Google Play continuam no histórico da sua conta Google. As cópias de segurança técnicas desaparecem sozinhas no prazo de 30 dias.",
    subscription_ios:
      "Uma assinatura da App Store não é cancelada com a conta: cancele-a no iPhone em Definições › o seu nome › Subscrições; caso contrário, continua a ser cobrada. Antes de confirmar a eliminação, a app mostra o que acontece à sua assinatura.",
    subscription_android:
      "Uma assinatura da Google Play não é cancelada com a conta: cancele-a na Google Play › Pagamentos e subscrições › Subscrições; caso contrário, continua a ser cobrada. Antes de confirmar a eliminação, a app mostra o que acontece à sua assinatura.",
  },
  /** The profile's switch for the announcement e-mails (off by default) */
  news_email: {
    label: "Receber as novidades por e-mail",
    hint: "Novidades, notícias e eventos da SahaFit. Pode cancelar a subscrição a qualquer momento.",
    error: "Não foi possível guardar a definição. Tente novamente.",
  },
  /** The page an e-mail's unsubscribe link opens (no account needed) */
  unsubscribed_page: {
    meta_title: "Cancelar a subscrição das novidades",
    ok_title: "Subscrição cancelada",
    ok_text: "Deixa de receber as novidades da SahaFit por e-mail. Os e-mails sobre a sua conta continuam a chegar.",
    ok_reenable: "Mudou de ideias? Pode voltar a ativá-las no seu perfil.",
    ok_button: "Reativar no meu perfil",
    invalid_title: "Este link não funciona",
    invalid_text:
      "O link para cancelar a subscrição está incompleto ou foi alterado. Pode desativar os e-mails de novidades no seu perfil.",
    invalid_button: "Abrir o meu perfil",
    home: "Voltar ao início",
  },
} as const;
