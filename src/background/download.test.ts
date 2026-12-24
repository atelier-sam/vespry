/** Une copie n'existe que si le navigateur l'a écrite en entier. */
import { describe, expect, it, vi } from 'vitest';
import { download, type DownloadsApi } from './download';

function fakeDownloads(state = 'in_progress') {
  const listeners = new Set<(d: chrome.downloads.DownloadDelta) => void>();
  const api = {
    download: vi.fn(async () => 7),
    search: vi.fn(async () => [{ id: 7, state }]),
    onChanged: {
      addListener: (l: (d: chrome.downloads.DownloadDelta) => void) => { listeners.add(l); },
      removeListener: (l: (d: chrome.downloads.DownloadDelta) => void) => { listeners.delete(l); },
    },
  };
  const emit = (id: number, current: string): void => {
    for (const l of [...listeners]) l({ id, state: { current } });
  };
  return { api: api as unknown as DownloadsApi, raw: api, emit, listeners };
}

/** Laisse passer les étapes en attente, puis dit si la promesse est réglée. */
async function pending(p: Promise<unknown>): Promise<boolean> {
  let settled = false;
  p.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((r) => setTimeout(r, 5));
  return !settled;
}

describe('téléchargement attendu jusqu\'au bout', () => {
  it('ne rend la main qu\'à `complete`, pour CE téléchargement', async () => {
    const f = fakeDownloads();
    const p = download(f.api, 'blob:x', 'a.zip', true);
    expect(await pending(p)).toBe(true);
    f.emit(8, 'complete');
    expect(await pending(p)).toBe(true);
    f.emit(7, 'complete');
    await expect(p).resolves.toBeUndefined();
    expect(f.listeners.size).toBe(0);
  });

  it('interrompu (disque plein, annulé) : erreur', async () => {
    const f = fakeDownloads();
    const p = download(f.api, 'blob:x', 'a.zip', true);
    const seen = expect(p).rejects.toThrow('interrupted');
    await new Promise((r) => setTimeout(r, 5));
    f.emit(7, 'interrupted');
    await seen;
    expect(f.listeners.size).toBe(0);
  });

  it('déjà fini avant qu\'on écoute : l\'état lu suffit', async () => {
    await expect(download(fakeDownloads('complete').api, 'blob:x', 'a.zip', true)).resolves.toBeUndefined();
    await expect(download(fakeDownloads('interrupted').api, 'blob:x', 'a.zip', true)).rejects.toThrow();
  });

  it('lancement refusé : erreur, et plus d\'écoute', async () => {
    const f = fakeDownloads();
    f.raw.download.mockRejectedValueOnce(new Error('refusé'));
    await expect(download(f.api, 'blob:x', 'a.zip', true)).rejects.toThrow('refusé');
    expect(f.listeners.size).toBe(0);
  });

  it('sans attente demandée : rend la main dès le lancement', async () => {
    const f = fakeDownloads();
    await download(f.api, 'blob:x', 'a.zip', false);
    expect(f.raw.search).not.toHaveBeenCalled();
  });
});
