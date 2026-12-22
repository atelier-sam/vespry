#!/bin/sh
# Toutes les images de l'interface, les deux langues en parallèle (dans l'image vespry-video-capture).
node video/capture/stills.mjs en-US & a=$!
node video/capture/stills.mjs fr-FR & b=$!
wait $a && wait $b
