Vespry tallentaa Discord-keskustelusi .zip-tiedostoon omalle koneellesi: palvelimet, kanavat, ketjut, foorumit, yksityisviestit ja ryhmäkeskustelut kuvineen, videoineen, ääniviesteineen ja tiedostoineen.

Discordin oma tietopyyntö sisältää vain itse kirjoittamasi viestit. Vespry säilyttää koko keskustelun, vastaukset mukaan lukien.

**Näin se toimii**

1. Avaa discord.com selaimessa {{browser}} ja kirjaudu sisään kuten aina.
2. Napsauta Vespry-painiketta Discordin oikeassa yläkulmassa. Sivun päälle avautuu paneeli.
3. Valitse haluamasi kanavat tai keskustelut ja lue ne ensin, jos haluat.
4. Valitse formaatit ja käynnistä. .zip ilmestyy latauksiisi.

Tiliä ei tarvitse luoda eikä tokenia kopioida. Lyhyt esittely näyttää kaiken ensimmäisellä kerralla.

**Mitä saat**

- HTML-sivut, jotka on aseteltu kuten alkuperäinen keskustelu ja jotka aukeavat offline-tilassa missä tahansa selaimessa, kuvat mukaan lukien
- JSON dokumentoidussa muodossa skripteille ja tekoälytyökaluille
- CSV taulukkolaskentaan ja TXT pelkkään lukemiseen
- Excel-työkirjat, PDF yhdellä napsautuksella HTML-sivulta, pelkän median vienti sekä palvelimen kaikki emojit ja tarrat
- Useita formaatteja yhdessä viennissä, media lajiteltuna kansioihin

**Tehty pitkiä vientejä varten**

- Jokainen viestierä kirjoitetaan levylle heti sen saavuttua. Jos välilehti sulkeutuu tai selain kaatuu, vienti jatkuu viimeisestä erästä.
- Uusi vienti samalta palvelimelta hakee vain sen, mitä on julkaistu edellisen viennin jälkeen.
- Päivittäinen tai viikoittainen varmuuskopio käynnistyy itsestään, kunhan Discord-välilehti on auki.
- Hyvin suuret kanavat voi jakaa 5 000, 10 000 tai 25 000 viestin tiedostoihin.

**Säilytä vain olennainen**

- Suodata päivämäärän, lähettäjän, sanan, maininnan, kiinnitettyjen viestien, kuvien, videoiden, tarrojen tai linkkien mukaan
- Yhdistä suodattimia operaattoreilla JA, TAI ja EI
- Valitse yksittäisiä viestejä esikatselussa
- Suojaa .zip AES-256-salasanalla

**Poista omat viestisi kerralla**

- Poista tai muokkaa viestejäsi ja poista reaktiosi palvelimella, valituilla kanavilla tai yksityisviesteissä
- Suodata päivämäärän, sanan, liitteen tai linkin mukaan; kiinnitetyt säilyvät oletuksena
- Mikään ei muutu ennen kuin olet nähnyt esikatselun (enintään 20 viestiä) ja kokonaismäärän ja kirjoittanut vahvistussanan
- Halutessasi ensin .zip-kopio: jos viesti tai liite puuttuu, mitään ei poisteta. Emojit, tarrat ja pikkukuvat voivat puuttua
- Tarkoituksella hidas. Joukkopoistoa Discord valvoo tarkimmin

**Miksi Vespry pyytää nämä käyttöoikeudet**

{{permissions}}

**Mitä tiedoillesi tapahtuu**

Viestisi päätyvät lataamaasi tiedostoon eivätkä minnekään muualle. Mikään Vespryn palvelin ei vastaanota niitä. Discord-istuntosi pysyy selaimessasi. Mainoksia, analytiikkaa tai seurantaa ei ole.

Kun paneeli avautuu, Vespry lataa tukijoiden julkisen listan ja tekijätiedot. Nämä pyynnöt eivät sisällä mitään sinusta tai Discord-tilistäsi. Jos haluat tarkistaa, lähdekoodi on julkinen ja tietosuojakäytäntö luettelee jokaisen yhteyden, jonka laajennus muodostaa.

**Lue tämä ennen vientiä**

Discordin käyttöehdot eivät salli käyttäjätilin automatisointia. Maaliskuusta 2026 lähtien jotkut ovat kertoneet saaneensa seuraamuksia vientityökalujen käytön jälkeen, pakotetusta uloskirjautumisesta tilin jäädyttämiseen. Oletuksena Vespry etenee hitaasti: yksi kanava kerrallaan, 1,5–3,5 sekuntia lukujen välillä ja noin kymmenen minuutin tauko 40–50 minuutin välein. Se pysähtyy ensimmäiseen kieltoon ja kertoo syyn.

Tämä pienentää riskiä, mutta ei poista sitä, eikä mikään työkalu voi luvata muuta. Vespry pyytää suostumuksesi ennen ensimmäistä vientiä. Jos et voi ottaa mitään riskiä, käytä Discordin omaa pyyntöä: Asetukset, Tiedot ja yksityisyys, Pyydä kaikki tietoni (Request Data).

**Kysymyksiä**

*Kuinka kauan se kestää?* Noin neljä minuuttia 10 000 viestille, plus kuvat ja videot. Se on hidas tahallaan.

*Voiko se palauttaa poistettuja viestejä?* Ei. Se tallentaa sen, mitä Discordissa on ajohetkellä.

*Tallentaako se roolit ja oikeudet?* Ei. Se tallentaa viestit ja tiedostot, ei palvelimen rakennetta.

*Osaako se tehdä PDF:n?* Kyllä. Avaa HTML-sivu ja paina ylhäältä ”Tulosta tai tallenna PDF:nä”.

*Onko se ilmainen?* Kyllä, kokonaan ja ilman viestirajaa. Voit jättää lahjoituksen, jos siitä oli apua. Se ei avaa mitään.

**Kuka sen tekee**

Vespryn kirjoittaa Samuel Muselet, itsenäinen kehittäjä Ranskassa, ja sen julkaisee hänen yrityksensä L'Atelier de Sam. Koodi on avointa lähdekoodia MIT-lisenssillä. Jos jokin ei toimi, kirjoita minulle GitHubissa, niin luen viestisi.

- Verkkosivusto ja oppaat: https://vespry.atelier-sam.fr
- Mitä tiedetään tilien porttikielloista: https://vespry.atelier-sam.fr/guides/discord-export-ban-risk/
- Tietosuojakäytäntö: https://vespry.atelier-sam.fr/privacy/
- Lähdekoodi: https://github.com/atelier-sam/vespry
- Ilmoita ongelmasta: https://github.com/atelier-sam/vespry/issues

Käyttöliittymä on 15 kielellä: englanti, ranska, saksa, espanja, italia, portugali, hollanti, puola, suomi, turkki, venäjä, japani, korea, kiina ja hindi.

Vespry on riippumaton. Sillä ei ole yhteyttä Discord Inc. -yhtiöön, eikä Discord ole hyväksynyt sitä.
