# Générer le PDF d'un ebook

Le texte fait foi dans `docs/ebooks/<nom>.md`. Pour régénérer le PDF après une modification :

```bash
D=$(mktemp -d)
cp docs/ebooks/build/build.py docs/ebooks/build/pdf.js "$D"/
cp src/assets/brand/ds-coaching.jpg "$D"/logo.jpg
# Polices Poppins 300/400/600/800 (licence OFL) depuis npm :
(cd "$D" && npm pack @fontsource/poppins@5.0.8 >/dev/null && tar xzf fontsource-poppins-5.0.8.tgz \
  && cp package/files/poppins-latin-{300,400,600,800}-normal.woff2 .)
pip install markdown beautifulsoup4
python3 "$D"/build.py docs/ebooks/20-minutes-chrono.md "$D"/ebook.html
node "$D"/pdf.js "$D"/ebook.html "$PWD"/docs/ebooks/20-minutes-chrono.pdf   # Playwright (Chromium)
```

Mise en page : couverture et 4e de couverture anthracite `#2d2d2f`, sommaire pleine page, un chapitre par page, encadrés « à retenir » au bord en dégradé DS (`> ★ …` dans le texte), parties de séance et recettes (titre `####`, « Ingrédients » / « Préparation ») dans des cadres ombrés, tableaux à en-tête anthracite, cases à cocher pour le calendrier.
