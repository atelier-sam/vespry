/**
 * La visite guidée assombrit toute la page : hors de l'application (connexion,
 * inscription, vérification) elle masque le formulaire et montre un bouton qui
 * ne peut encore rien exporter. Constaté le 28/12/2026 sur /register.
 */
export function isAppPage(pathname: string): boolean {
  return pathname.startsWith('/channels/');
}

/**
 * Appelle `run` une fois la personne dans l'application. Discord passe de la
 * connexion aux salons sans recharger la page, d'où la relecture périodique.
 */
export function whenOnAppPage(run: () => void, everyMs = 1000): void {
  if (isAppPage(location.pathname)) {
    run();
    return;
  }
  const timer = setInterval(() => {
    if (!isAppPage(location.pathname)) return;
    clearInterval(timer);
    run();
  }, everyMs);
}
