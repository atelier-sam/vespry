/**
 * Téléchargement d'un fichier, commun au service worker Chrome et à l'event
 * page Firefox.
 *
 * `chrome.downloads.download` rend la main dès le LANCEMENT : disque plein,
 * annulation ou erreur d'écriture arrivent ensuite, en silence. Quand un ménage
 * attend cette copie pour effacer des messages, `untilSaved` attend l'état
 * `complete`, et tout autre dénouement lève une erreur.
 */
export type DownloadsApi = Pick<typeof chrome.downloads, 'download' | 'search' | 'onChanged'>;

export async function download(
  api: DownloadsApi, url: string, filename: string, untilSaved: boolean,
): Promise<void> {
  if (!untilSaved) {
    await api.download({ url, filename });
    return;
  }
  /** Dénouements vus, par téléchargement : un petit fichier peut finir avant qu'on connaisse son id. */
  const ended = new Map<number, string>();
  let check = (): void => {};
  const onChanged = (d: chrome.downloads.DownloadDelta): void => {
    const state = d.state?.current;
    if (!state || state === 'in_progress') return;
    ended.set(d.id, state);
    check();
  };
  api.onChanged.addListener(onChanged);
  try {
    const id = await api.download({ url, filename });
    const [now] = await api.search({ id });
    if (now && now.state !== 'in_progress') ended.set(id, now.state);
    const state = await new Promise<string>((resolve) => {
      check = () => {
        const s = ended.get(id);
        if (s) resolve(s);
      };
      check();
    });
    if (state !== 'complete') throw new Error(`téléchargement interrompu (${state})`);
  } finally {
    api.onChanged.removeListener(onChanged);
  }
}
