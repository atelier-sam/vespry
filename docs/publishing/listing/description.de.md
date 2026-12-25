Vespry speichert deine Discord-Unterhaltungen als .zip-Datei auf deinem eigenen Computer: Server, Kanäle, Threads, Foren, Direktnachrichten und Gruppenchats, samt Bildern, Videos, Sprachnachrichten und Dateien.

Discords eigene Datenanfrage enthält nur die Nachrichten, die du selbst geschrieben hast. Vespry behält die ganze Unterhaltung, Antworten inklusive.

**So funktioniert's**

1. Öffne discord.com in {{browser}} und melde dich wie gewohnt an.
2. Klicke oben rechts in Discord auf den Vespry-Button. Über der Seite öffnet sich ein Panel.
3. Hake die Kanäle oder Unterhaltungen an, die du willst, und lies sie vorher durch, wenn du magst.
4. Wähle deine Formate und starte. Die .zip landet in deinen Downloads.

Du musst weder ein Konto anlegen noch einen Token kopieren. Beim ersten Mal zeigt dir eine kurze Tour alles.

**Das bekommst du**

- HTML-Seiten, die wie der ursprüngliche Chat aufgebaut sind und sich offline in jedem Browser öffnen lassen, Bilder inklusive
- JSON in einem dokumentierten Format, für Skripte und KI-Tools
- CSV für Tabellenkalkulationen und TXT zum einfachen Lesen
- Excel-Arbeitsmappen, PDF mit einem Klick aus der HTML-Seite, Export nur der Medien und alle Emojis und Sticker eines Servers
- Mehrere Formate in einem Export, mit den Medien in Ordnern sortiert

**Gemacht für lange Exporte**

- Jedes Nachrichtenpaket wird auf die Festplatte geschrieben, sobald es ankommt. Schließt sich ein Tab oder stürzt der Browser ab, macht der Export beim letzten Paket weiter.
- Ein neuer Export desselben Servers holt nur ab, was seit dem letzten Mal gepostet wurde.
- Tägliche oder wöchentliche Backups starten von allein, solange ein Discord-Tab offen ist.
- Sehr große Kanäle lassen sich in Dateien mit 5.000, 10.000 oder 25.000 Nachrichten aufteilen.

**Behalte nur, was zählt**

- Filtere nach Datum, Autor, Stichwort, Erwähnung, angehefteten Nachrichten, Bildern, Videos, Stickern oder Links
- Kombiniere Filter mit UND, ODER und NICHT
- Hake einzelne Nachrichten in der Vorschau an
- Schütze die .zip mit einem AES-256-Passwort

**Eigene Nachrichten gesammelt löschen**

- Nachrichten löschen oder umschreiben und Reaktionen entfernen: auf einem Server, in ausgewählten Kanälen oder in Direktnachrichten
- Filtern nach Datum, Wort, Anhang oder Link; angepinnte bleiben standardmäßig erhalten
- Nichts ändert sich, bevor du die Vorschau (höchstens 20 Nachrichten) und die Gesamtzahl gesehen und das Bestätigungswort eingegeben hast
- Auf Wunsch zuerst eine .zip-Kopie: Fehlt eine Nachricht oder ein Anhang, wird nichts gelöscht. Emojis, Sticker und Vorschaubilder können fehlen
- Absichtlich langsam. Massenlöschen beobachtet Discord am genauesten

**Warum Vespry diese Berechtigungen braucht**

{{permissions}}

**Was mit deinen Daten passiert**

Deine Nachrichten landen in der Datei, die du herunterlädst, und sonst nirgends. Kein Vespry-Server bekommt sie. Deine Discord-Sitzung bleibt in deinem Browser. Es gibt keine Werbung, keine Analyse und kein Tracking.

Beim Öffnen des Panels lädt Vespry die öffentliche Liste der Unterstützer und die Credits. Diese Anfragen enthalten nichts über dich oder dein Discord-Konto. Wenn du es prüfen willst: Der Quellcode ist öffentlich, und die Datenschutzerklärung listet jede Verbindung der Erweiterung auf.

**Vor dem Export lesen**

Die Bedingungen von Discord erlauben es nicht, ein Benutzerkonto zu automatisieren. Seit März 2026 berichten einige Leute von Sanktionen nach der Nutzung von Export-Tools, von der erzwungenen Abmeldung bis zum gesperrten Konto. Standardmäßig geht Vespry langsam vor: ein Kanal nach dem anderen, 1,5 bis 3,5 Sekunden zwischen zwei Abrufen und eine Pause von etwa zehn Minuten alle 40 bis 50 Minuten. Bei der ersten Ablehnung hält es an und sagt dir, warum.

Das senkt das Risiko. Es beseitigt es nicht, und das kann kein Tool versprechen. Vespry fragt vor deinem ersten Export nach deiner Zustimmung. Wenn du kein Risiko eingehen kannst, nutze Discords eigene Anfrage: Einstellungen, Daten & Datenschutz, Daten anfordern.

**Fragen**

*Wie lange dauert das?* Etwa vier Minuten für 10.000 Nachrichten, plus die Bilder und Videos. Es ist absichtlich langsam.

*Kann es gelöschte Nachrichten wiederherstellen?* Nein. Es speichert, was zum Zeitpunkt des Starts auf Discord steht.

*Speichert es Rollen und Berechtigungen?* Nein. Es speichert Nachrichten und Dateien, nicht die Struktur eines Servers.

*Kann es ein PDF erzeugen?* Ja. Öffne die HTML-Seite und klicke oben auf „Drucken oder als PDF speichern“.

*Ist es kostenlos?* Ja, komplett und ohne Limit bei den Nachrichten. Du kannst etwas spenden, wenn es dir geholfen hat. Das schaltet nichts frei.

**Wer dahintersteckt**

Vespry wird von Samuel Muselet geschrieben, einem unabhängigen Entwickler in Frankreich, und von seiner Firma L'Atelier de Sam veröffentlicht. Der Code ist Open Source unter der MIT-Lizenz. Wenn etwas nicht funktioniert, schreib mir auf GitHub, ich lese es.

- Website und Anleitungen: https://vespry.atelier-sam.fr
- Was wir über Account-Sperren wissen: https://vespry.atelier-sam.fr/guides/discord-export-ban-risk/
- Datenschutzerklärung: https://vespry.atelier-sam.fr/privacy/
- Quellcode: https://github.com/atelier-sam/vespry
- Ein Problem melden: https://github.com/atelier-sam/vespry/issues

Die Oberfläche gibt es in 15 Sprachen: Englisch, Französisch, Deutsch, Spanisch, Italienisch, Portugiesisch, Niederländisch, Polnisch, Finnisch, Türkisch, Russisch, Japanisch, Koreanisch, Chinesisch und Hindi.

Vespry ist unabhängig. Es ist weder mit Discord Inc. verbunden noch von Discord Inc. unterstützt.
