Vespry salva le tue conversazioni di Discord in un file .zip sul tuo computer: server, canali, thread, forum, messaggi diretti e gruppi, con le loro immagini, video, messaggi vocali e file.

La richiesta dati ufficiale di Discord contiene solo i messaggi che hai scritto tu. Vespry tiene l'intera conversazione, risposte comprese.

**Come funziona**

1. Apri discord.com in {{browser}} e accedi come sempre.
2. Clicca sul pulsante di Vespry, in alto a destra su Discord. Sopra la pagina si apre un pannello.
3. Seleziona i canali o le conversazioni che vuoi e, se ti va, leggili prima.
4. Scegli i formati e avvia. Lo .zip arriva nei tuoi download.

Non devi creare nessun account né copiare nessun token. Un breve tour ti mostra tutto la prima volta.

**Cosa ottieni**

- Pagine HTML impaginate come la chat originale, che si aprono offline in qualsiasi browser, immagini comprese
- JSON con un formato documentato, per script e strumenti di IA
- CSV per i fogli di calcolo e TXT per una lettura semplice
- Cartelle di lavoro Excel, PDF con un clic dalla pagina HTML, esportazione dei soli contenuti multimediali e tutte le emoji e gli sticker di un server
- Più formati in un solo export, con i media ordinati in cartelle

**Pensato per export lunghi**

- Ogni blocco di messaggi viene scritto su disco appena arriva. Se una scheda si chiude o il browser va in crash, l'export riparte dall'ultimo blocco.
- Un nuovo export dello stesso server scarica solo ciò che è stato pubblicato dopo l'ultimo.
- Un backup giornaliero o settimanale parte da solo finché c'è una scheda di Discord aperta.
- I canali molto grandi si possono dividere in file da 5.000, 10.000 o 25.000 messaggi.

**Tieni solo ciò che conta**

- Filtra per data, autore, parola chiave, menzione, messaggi fissati, immagini, video, sticker o link
- Combina i filtri con E, O e NON
- Seleziona i singoli messaggi nell'anteprima
- Metti una password AES-256 allo .zip

**Elimina in blocco i tuoi messaggi**

- Elimina o riscrivi i messaggi e togli le tue reazioni in un server, nei canali scelti o nei messaggi privati
- Filtra per data, parola, allegato o link; i messaggi fissati restano, salvo scelta diversa
- Nulla cambia prima che tu abbia visto un'anteprima (20 messaggi al massimo) e il totale, e scritto la parola di conferma
- Se vuoi, prima una copia .zip: se manca un messaggio o un allegato, non viene eliminato nulla. Emoji, sticker e miniature possono mancare
- Lento di proposito. L'eliminazione in massa è ciò che Discord controlla di più

**Perché Vespry chiede questi permessi**

{{permissions}}

**Che fine fanno i tuoi dati**

I tuoi messaggi finiscono nel file che scarichi e da nessun'altra parte. Nessun server di Vespry li riceve. La tua sessione Discord resta nel tuo browser. Non ci sono pubblicità, analytics né tracciamento.

Quando si apre il pannello, Vespry carica l'elenco pubblico dei sostenitori e i crediti. Queste richieste non contengono nulla su di te o sul tuo account Discord. Se vuoi verificare, il codice sorgente è pubblico e l'informativa sulla privacy elenca ogni connessione dell'estensione.

**Da leggere prima di esportare**

I termini di Discord non permettono di automatizzare un account utente. Da marzo 2026 alcune persone segnalano sanzioni dopo aver usato strumenti di export, dalla disconnessione forzata all'account sospeso. Per impostazione predefinita Vespry va piano: un canale alla volta, da 1,5 a 3,5 secondi tra una lettura e l'altra e una pausa di circa dieci minuti ogni 40 o 50 minuti. Si ferma al primo rifiuto e ti dice perché.

Questo abbassa il rischio. Non lo elimina, e nessuno strumento può prometterlo. Vespry chiede il tuo consenso prima del tuo primo export. Se non puoi permetterti alcun rischio, usa la richiesta ufficiale di Discord: Impostazioni, Dati & Privacy, Richiedi dati.

**Domande**

*Quanto ci vuole?* Circa quattro minuti per 10.000 messaggi, più le immagini e i video. È lento di proposito.

*Può recuperare i messaggi eliminati?* No. Salva quello che c'è su Discord nel momento in cui lo avvii.

*Salva ruoli e permessi?* No. Salva messaggi e file, non la struttura di un server.

*Può creare un PDF?* Non direttamente. Apri la pagina HTML e stampala in PDF dal browser.

*È gratis?* Sì, tutto, senza limiti di messaggi. Puoi lasciare una donazione se ti è stato utile. Non sblocca niente.

**Chi lo fa**

Vespry è scritto da Samuel Muselet, sviluppatore indipendente in Francia, ed è pubblicato dalla sua azienda, L'Atelier de Sam. Il codice è open source con licenza MIT. Se qualcosa non funziona, scrivimi su GitHub e lo leggerò.

- Sito e guide: https://vespry.atelier-sam.fr
- Quello che sappiamo sui ban degli account: https://vespry.atelier-sam.fr/guides/discord-export-ban-risk/
- Informativa sulla privacy: https://vespry.atelier-sam.fr/privacy/
- Codice sorgente: https://github.com/atelier-sam/vespry
- Segnala un problema: https://github.com/atelier-sam/vespry/issues

L'interfaccia è disponibile in 15 lingue: inglese, francese, tedesco, spagnolo, italiano, portoghese, olandese, polacco, finlandese, turco, russo, giapponese, coreano, cinese e hindi.

Vespry è indipendente. Non è affiliato né approvato da Discord Inc.
