# Archipelag Zagadek

Izometryczna gra survivalowa w przeglądarce. Zbierasz surowce, rozwiązujesz zagadki, budujesz szałas i płyniesz łodzią na kolejne wyspy, a potem przez kamienny pierścień na Księżyc i obcą planetę Veyra.

## Jak uruchomić

Otwórz `index.html` przez serwer HTTP (muzyka i dźwięki ładują się z folderów `music/` i `sfx/`):

```
python3 -m http.server 8000
```

i wejdź na http://localhost:8000. Gra działa też z GitHub Pages.

## Sterowanie

- Klik / stuknięcie: chodzenie, zbieranie, walka
- Stawianie (ognisko, namiot, zagroda…): wybierz przedmiot z plecaka, potem stuknij podświetlone pole obok postaci. Esc, „Anuluj” albo stuknięcie gdzie indziej przerywa
- Przeciągnięcie lewym przyciskiem myszy lub wciśniętą rolką: przesuwanie mapy
- Rolka: przybliżanie, C: powrót kamery do postaci
- Q / E: obrót kamery
- Telefon: stuknięcie to ruch, przeciągnięcie palcem przesuwa mapę, dwa palce przybliżają. Przyciski z boku chowają się pod ⋯, a ramka celu zwija się po chwili (stuknięcie ją rozwija)
- Łowienie: z wędką stuknij morze, a gdy spławik zanurkuje, stuknij „Zacinaj!” (albo Spacja)
- B: album odkryć

## Zawartość

- 17 map plus Wyspa dnia: Wyspa Latarni, Wyspa Mgieł, Jaskinia Echa, Wyspa Szronu, Wyspa Ognia, Wyspa Piasków, Wyspa Pierścienia, Księżyc, Veyra
- Głód, pragnienie, temperatura, tlen, pogoda, dzień i noc
- Lis Rudek: oswojony jedzeniem chodzi za tobą i wywęsza pamiątki, po jednej na wyspie
- Album odkryć: wyspy, ryby i stworzenia
- Ozdoby Przystani (Warsztat → Ozdoby): lampion, flaga, rabatka, ławka i kolor żagla
- Delfiny, mewy, ławice i spadające gwiazdy, a między wyspami widok płynącej łodzi (stuknięcie pomija)
- Kreator postaci, umiejętności, warsztat, zadania od postaci
- Muzyka i efekty dźwiękowe wygenerowane w Magnific

## Wyspa dnia

Codziennie nowa wyspa z jednego ziarna (data UTC), ta sama dla wszystkich graczy. Menu ☰ → „Wyspa dnia” albo link z `?daily`. Po ukończeniu gra tworzy kartę wyniku (miniatura wyspy, czas, wynik) do udostępnienia.

## Timelapse Przystani

W obozie na Przystani: palenisko → „Timelapse Przystani”. Gra odtwarza rozbudowę obozu i nagrywa ją jako klip (MP4 albo WebM, zależnie od przeglądarki).

## Reklamy

Trzy reklamy nagradzane: naprawa narzędzia, powrót w miejscu omdlenia, podwójny plon z ogrodu. SDK CrazyGames ładuje się tylko na CrazyGames (lub z `?useLocalSdk=true`). Podgląd bez portalu: `?adtest`.

## Kontrola rozwiązywalności

```
npm i --no-save playwright-core@1
node tests/check.mjs 60
```

Sprawdza, czy na każdej wyspie da się dojść do wszystkich kluczowych obiektów, czy generator Wyspy dnia daje rozwiązywalne wyspy przez 60 kolejnych dni i czy bot przechodzi dzisiejszą wyspę. `node tests/touch.mjs` sprawdza sterowanie dotykiem, myszą i klawiszem C.

`node tests/return.mjs` sprawdza powroty: zapis nie ginie z ekranu tytułowego, obóz rośnie pod nieobecność (jeden dzień obozu na 8 godzin, najwyżej trzy), seria dni na Wyspie dnia odblokowuje nakrycia głowy.

`node tests/fox.mjs` sprawdza lisa, łowienie, album i zwinięte przyciski na telefonie.

`node tests/extras.mjs` sprawdza lot przedmiotów do plecaka, ozdoby, morze i rejs.

Testy uruchamiają się też automatycznie w GitHub Actions przy każdym pushu.
