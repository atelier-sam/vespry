Vespry zapisuje twoje rozmowy z Discorda w pliku .zip na twoim komputerze: serwery, kanały, wątki, fora, wiadomości prywatne i czaty grupowe, razem z obrazami, wideo, wiadomościami głosowymi i plikami.

Oficjalny wniosek o dane od Discorda zawiera tylko wiadomości napisane przez ciebie. Vespry zachowuje całą rozmowę, razem z odpowiedziami.

**Jak to działa**

1. Otwórz discord.com w {{browser}} i zaloguj się jak zwykle.
2. Kliknij przycisk Vespry w prawym górnym rogu Discorda. Nad stroną otworzy się panel.
3. Zaznacz kanały lub rozmowy, które chcesz zapisać, a jeśli wolisz, najpierw je przeczytaj.
4. Wybierz formaty i uruchom. Plik .zip trafi do pobranych.

Nie trzeba zakładać konta ani kopiować tokenu. Krótki przewodnik pokaże ci wszystko za pierwszym razem.

**Co dostajesz**

- Strony HTML wyglądające jak oryginalna rozmowa, które otwierają się offline w każdej przeglądarce, razem z obrazami
- JSON w udokumentowanym formacie, dla skryptów i narzędzi SI
- CSV do arkuszy kalkulacyjnych i TXT do zwykłego czytania
- Skoroszyty Excela, PDF jednym kliknięciem ze strony HTML, eksport samych multimediów oraz wszystkie emoji i naklejki serwera
- Kilka formatów w jednym eksporcie, z mediami posortowanymi w folderach

**Stworzone do długich eksportów**

- Każda partia wiadomości trafia na dysk od razu po nadejściu. Jeśli karta się zamknie albo przeglądarka ulegnie awarii, eksport rusza dalej od ostatniej partii.
- Nowy eksport tego samego serwera pobiera tylko to, co opublikowano od poprzedniego.
- Codzienne lub cotygodniowe kopie zapasowe uruchamiają się same, dopóki otwarta jest karta Discorda.
- Bardzo duże kanały można podzielić na pliki po 5000, 10 000 lub 25 000 wiadomości.

**Zostaw tylko to, co ważne**

- Filtruj według daty, autora, słowa kluczowego, wzmianki, przypiętych wiadomości, obrazów, wideo, naklejek lub linków
- Łącz filtry za pomocą I, LUB i NIE
- Zaznaczaj pojedyncze wiadomości w podglądzie
- Zabezpiecz plik .zip hasłem AES-256

**Usuwaj hurtem swoje wiadomości**

- Usuwaj lub przepisuj wiadomości i cofaj swoje reakcje na serwerze, w wybranych kanałach albo w wiadomościach prywatnych
- Filtruj po dacie, słowie, załączniku lub linku; przypięte domyślnie zostają
- Nic się nie zmienia, dopóki nie zobaczysz podglądu (najwyżej 20 wiadomości) i łącznej liczby i nie wpiszesz słowa potwierdzającego
- Jeśli chcesz, najpierw kopia .zip: gdy brakuje wiadomości lub załącznika, nic nie jest usuwane. Może brakować emoji, naklejek i miniatur
- Celowo powoli. Masowe usuwanie Discord obserwuje najuważniej

**Dlaczego Vespry prosi o te uprawnienia**

{{permissions}}

**Co dzieje się z twoimi danymi**

Twoje wiadomości trafiają do pobieranego pliku i nigdzie indziej. Żaden serwer Vespry ich nie odbiera. Twoja sesja Discorda zostaje w przeglądarce. Nie ma reklam, analityki ani śledzenia.

Po otwarciu panelu Vespry wczytuje publiczną listę wspierających oraz podziękowania. Te żądania nie zawierają nic o tobie ani o twoim koncie Discord. Jeśli chcesz to sprawdzić, kod źródłowy jest publiczny, a polityka prywatności wymienia każde połączenie rozszerzenia.

**Przeczytaj przed eksportem**

Regulamin Discorda nie pozwala na automatyzowanie konta użytkownika. Od marca 2026 część osób zgłasza sankcje po użyciu narzędzi do eksportu, od wymuszonego wylogowania po zawieszone konto. Domyślnie Vespry działa wolno: jeden kanał naraz, od 1,5 do 3,5 sekundy między odczytami i przerwa około dziesięciu minut co 40 do 50 minut. Zatrzymuje się przy pierwszej odmowie i mówi ci dlaczego.

To zmniejsza ryzyko. Nie usuwa go, a żadne narzędzie nie może tego obiecać. Vespry prosi o twoją zgodę przed pierwszym eksportem. Jeśli nie możesz podjąć żadnego ryzyka, skorzystaj z oficjalnego wniosku Discorda: Ustawienia, Dane i prywatność, Zażądaj danych.

**Pytania**

*Ile to trwa?* Około czterech minut na 10 000 wiadomości, plus obrazy i wideo. To celowo wolne.

*Czy odzyska usunięte wiadomości?* Nie. Zapisuje to, co jest na Discordzie w chwili uruchomienia.

*Czy zapisuje role i uprawnienia?* Nie. Zapisuje wiadomości i pliki, a nie strukturę serwera.

*Czy potrafi zrobić PDF?* Nie bezpośrednio. Otwórz stronę HTML i wydrukuj ją do PDF z poziomu przeglądarki.

*Czy jest darmowe?* Tak, w całości i bez limitu wiadomości. Możesz zostawić darowiznę, jeśli ci pomogło. Niczego nie odblokowuje.

**Kto za tym stoi**

Vespry napisał Samuel Muselet, niezależny programista z Francji, a wydaje je jego firma, L'Atelier de Sam. Kod jest otwarty, na licencji MIT. Jeśli coś nie działa, napisz do mnie na GitHubie, przeczytam.

- Strona i poradniki: https://vespry.atelier-sam.fr
- Co wiemy o banach kont: https://vespry.atelier-sam.fr/guides/discord-export-ban-risk/
- Polityka prywatności: https://vespry.atelier-sam.fr/privacy/
- Kod źródłowy: https://github.com/atelier-sam/vespry
- Zgłoś problem: https://github.com/atelier-sam/vespry/issues

Interfejs jest dostępny w 15 językach: angielskim, francuskim, niemieckim, hiszpańskim, włoskim, portugalskim, niderlandzkim, polskim, fińskim, tureckim, rosyjskim, japońskim, koreańskim, chińskim i hindi.

Vespry jest niezależne. Nie jest powiązane z Discord Inc. ani przez nią zatwierdzone.
