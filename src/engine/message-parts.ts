/**
 * Contenus imbriqués d'un message Discord.
 *
 * Deux fonctions récentes rangent leur contenu ailleurs que dans `content` :
 *  - un message TRANSFÉRÉ arrive avec `content` vide ; le texte, les pièces
 *    jointes et les embeds sont dans `message_snapshots[].message` ;
 *  - les composants « V2 » (conteneurs, textes, galeries, fichiers) portent
 *    tout le message d'une application dans `components`.
 *
 * Sans ce module, ces messages sortaient vides des exports lisibles (ils
 * n'étaient complets que dans le JSON brut) et leurs médias n'étaient pas
 * téléchargés. Le collecteur de médias, les rendus et le JSON enrichi passent
 * tous par ici pour ne jamais diverger.
 */
import type { RawComponent, RawMessage } from './types';

/** Types de composants Discord utilisés par les rendus. */
export const ComponentType = {
  ActionRow: 1, Button: 2, Section: 9, TextDisplay: 10, Thumbnail: 11,
  MediaGallery: 12, File: 13, Separator: 14, Container: 17,
  Collapsible: 24, OverflowMenu: 25, MenuActionItem: 26,
} as const;

/**
 * Messages transférés, remis sous la forme d'un message ordinaire. Discord ne
 * donne pas l'auteur d'origine : on garde celui qui transfère, sans jamais
 * l'afficher comme auteur du texte cité.
 */
export function snapshotsOf(m: RawMessage): RawMessage[] {
  return (m.message_snapshots ?? []).map(({ message }) => ({
    ...message,
    id: m.id,
    channel_id: m.channel_id,
    author: m.author,
    type: message.type ?? 0,
    content: message.content ?? '',
    timestamp: message.timestamp ?? m.timestamp,
    attachments: message.attachments ?? [],
    embeds: message.embeds ?? [],
  }));
}

/**
 * Enfants d'un composant, dans l'ordre d'affichage. Les titres des blocs
 * repliables et des groupes de menu ne sont pas des composants chez Discord :
 * on les rend sous forme de textes (10) pour qu'aucun export ne les perde.
 */
function childrenOf(c: RawComponent): RawComponent[] {
  const titles = (...values: (string | undefined)[]): RawComponent[] => values
    .filter((v): v is string => Boolean(v))
    .map((content) => ({ type: ComponentType.TextDisplay, content }));
  return [
    ...(c.components ?? []),
    ...(c.accessory ? [c.accessory] : []),
    ...(c.type === ComponentType.Collapsible ? c.items ?? [] : [])
      .flatMap((i) => [...titles(i.label, i.description), ...(i.components ?? [])]),
    ...(c.groups ?? []).flatMap((g) => [...titles(g.label), ...(g.components ?? [])]),
  ];
}

/** Parcourt l'arbre des composants, accessoires de section compris. */
export function walkComponents(
  components: RawComponent[] | undefined,
  visit: (c: RawComponent) => void,
): void {
  for (const c of components ?? []) {
    visit(c);
    walkComponents(childrenOf(c), visit);
  }
}

/** Adresses des médias portés par les composants V2. */
export function componentMediaUrls(components: RawComponent[] | undefined): string[] {
  const urls: string[] = [];
  walkComponents(components, (c) => {
    for (const media of [c.media, c.file, ...(c.items ?? []).map((i) => i.media)]) {
      // `attachment://` renvoie à une pièce jointe du message, déjà collectée.
      if (media?.url && /^https?:/i.test(media.url)) urls.push(media.url);
    }
  });
  return urls;
}

/** Textes des composants V2, dans l'ordre d'affichage. */
export function componentTexts(components: RawComponent[] | undefined): string[] {
  const texts: string[] = [];
  walkComponents(components, (c) => {
    if (c.type === ComponentType.TextDisplay && c.content?.trim()) texts.push(c.content);
  });
  return texts;
}
