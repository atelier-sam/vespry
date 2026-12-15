/**
 * Textes communs du site, anglais et français (accueil : home-strings.mjs). Les guides vivent dans
 * content/guides/<langue>/ (markdown), la confidentialité dans PRIVACY*.md à
 * la racine du dépôt (une seule source, jamais recopiée ici).
 */
export const T = {
  en: {
    locale: 'en_US',
    skip: 'Skip to content',
    nav: { features: 'Features', guides: 'Guides', install: 'Install', support: 'Support' },
    menu: 'Menu',
    cta: 'Get Vespry',
    other: 'Français',
    navGroups: ['Exporting', 'Before you start'],
    footer: {
      lede: 'Discord chats, saved on your computer.',
      project: 'Project', source: 'Source code', changelog: 'Changelog', report: 'Report a bug', format: 'File format',
      privacy: 'Privacy', publisher: 'Published by L’Atelier de Sam',
      legal: 'Vespry is independent and is not affiliated with Discord Inc.',
    },
    guidesTitle: 'Guides to exporting Discord',
    guidesDesc: 'How to export Discord channels, DMs and servers, what the risks are, and how to resume an export that stopped.',
    updated: 'Updated {d}',
    next: 'Read next',
    supportPage: {
      title: 'Support Vespry',
      desc: 'Vespry is free with no message limit. Donations pay for the time it takes to keep it working as Discord changes.',
      h1: 'Support Vespry',
      p: ['Vespry is free, all of it, and it will stay free. One person writes it and keeps it working when Discord changes something.', 'If it saved a conversation that matters to you, you can give what you like. Stripe handles the payment and you need no account.'],
      amounts: 'Choose an amount',
      custom: 'Another amount',
      after: 'You can appear on the supporters wall inside the extension, with a name and a short message, or stay anonymous. A donation unlocks nothing: everyone has the same Vespry.',
      free: 'You can also help for free: <a href="https://github.com/atelier-sam/vespry">put a star on GitHub</a>, leave a review in <a href="{firefox}">the Firefox store</a>, or <a href="https://github.com/atelier-sam/vespry/issues">report what does not work</a>.',
    },
    notFound: ['This page does not exist', 'Back to the home page'],
  },
  fr: {
    locale: 'fr_FR',
    skip: 'Aller au contenu',
    nav: { features: 'Fonctions', guides: 'Guides', install: 'Installer', support: 'Soutenir' },
    menu: 'Menu',
    cta: 'Installer Vespry',
    other: 'English',
    navGroups: ['Exporter', 'Avant de commencer'],
    footer: {
      lede: 'Tes conversations Discord, sur ton ordinateur.',
      project: 'Projet', source: 'Code source', changelog: 'Nouveautés', report: 'Signaler un bug', format: 'Format des fichiers',
      privacy: 'Confidentialité', publisher: 'Édité par L’Atelier de Sam',
      legal: 'Vespry est indépendant et n’a aucun lien avec Discord Inc.',
    },
    guidesTitle: 'Guides pour exporter Discord',
    guidesDesc: 'Comment exporter des salons, des messages privés et des serveurs Discord, quels sont les risques, et comment reprendre un export arrêté.',
    updated: 'Mis à jour le {d}',
    next: 'À lire ensuite',
    supportPage: {
      title: 'Soutenir Vespry',
      desc: 'Vespry est gratuit et sans limite de messages. Les dons paient le temps qu’il faut pour le garder en état quand Discord change.',
      h1: 'Soutenir Vespry',
      p: ['Vespry est gratuit en entier, et il le restera. Une seule personne l’écrit et le répare quand Discord change quelque chose.', 'S’il a sauvé une conversation qui compte pour toi, tu peux donner ce que tu veux. Stripe s’occupe du paiement, sans compte à créer.'],
      amounts: 'Choisis un montant',
      custom: 'Un autre montant',
      after: 'Tu peux apparaître sur le mur des soutiens dans l’extension, avec un nom et un petit message, ou rester anonyme. Un don ne débloque rien : tout le monde a le même Vespry.',
      free: 'Tu peux aussi aider sans payer : <a href="https://github.com/atelier-sam/vespry">mets une étoile sur GitHub</a>, laisse un avis dans <a href="{firefox}">la boutique Firefox</a>, ou <a href="https://github.com/atelier-sam/vespry/issues">signale ce qui ne marche pas</a>.',
    },
    notFound: ['Cette page n’existe pas', 'Revenir à l’accueil'],
  },
};
