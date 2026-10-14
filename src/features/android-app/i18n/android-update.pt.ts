import type { AndroidUpdateTexts } from "./android-update.fr";

/** Textos "android_update" em português europeu, registo formal como o resto da app (ver android-update.fr.ts). */
export const androidUpdatePt: AndroidUpdateTexts = {
  banner_title: "Nova versão do SahaFit",
  banner_text: "A versão {version} está pronta.",
  update_button: "Atualizar",
  later_button: "Mais tarde",
  required_title: "Atualização necessária",
  required_text: "Esta versão do SahaFit já não é suportada. Instale a versão {version} para continuar.",
  install_hint: "Depois de transferir o ficheiro, abra-o e toque em «Atualizar». Os seus dados mantêm-se.",
  samsung_hint:
    "Num Samsung, se o «Bloqueador Automático» bloquear a instalação: Definições > Segurança e privacidade > Bloqueador Automático.",
  in_app_title: "Já está a usar a app",
  installed_version: "Versão instalada: {version}",
  check_button: "Verificar atualizações",
  checking: "A verificar…",
  up_to_date: "Tem a versão mais recente.",
  update_available: "A versão {version} está disponível.",
  check_failed: "Não foi possível verificar. Confirme a sua ligação e tente novamente.",
  share_badge: "Recomendado",
  share_title: "A app Android, GPS com o ecrã desligado",
  share_text: "A sua corrida continua a ser gravada com o ecrã bloqueado, com notificações e voz natural. A mesma conta do site.",
  share_button: "Transferir a app Android",
  share_alternative: "Outra opção, sem ficheiro para transferir: a app web. O GPS dela só funciona com o ecrã ligado.",
  reinstall_title: "Reinstale o SahaFit a partir do site",
  reinstall_text:
    "Esta cópia (Google Play ou versão de teste) não consegue instalar as atualizações de saha-fit.com. Desinstale-a e depois instale a app a partir de saha-fit.com/android: as suas corridas, a sua subscrição e o seu histórico estão na sua conta.",
  reinstall_button: "Abrir saha-fit.com/android",
  reinstall_apk_hint:
    "O ficheiro está a ser transferido no Chrome. Desinstale esta cópia e depois abra o ficheiro a partir das transferências do Chrome.",
  open_in_chrome: "Esta cópia não consegue abrir o Chrome. Copie esta ligação e abra-a no Chrome:",
  copy_link: "Copiar a ligação",
  link_copied: "Ligação copiada",
  app_version: "Versão da app",
};
