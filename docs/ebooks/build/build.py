import re, sys, markdown, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
out = pathlib.Path(sys.argv[2])
# Corps : à partir du sommaire ; la mention © finale part en 4e de couverture.
body = src[src.index("## Sommaire"):]
body = re.sub(r"\n---\n\n\*© DS Coaching.*$", "\n", body, flags=re.S)
# python-markdown : ligne vide avant une liste, et 4 espaces pour une liste imbriquée.
lines=body.split("\n"); fixed=[]
for i,l in enumerate(lines):
    if l.startswith("  - "): l="    - "+l[4:]
    is_item = l.lstrip().startswith("- ") or bool(re.match(r"\s*\d+\. ", l))
    prev = fixed[-1] if fixed else ""
    prev_item = prev.lstrip().startswith("- ") or bool(re.match(r"\s*\d+\. ", prev))
    if is_item and prev.strip() and not prev_item and not prev.startswith("|"):
        fixed.append("")
    fixed.append(l)
body="\n".join(fixed)
body = body.replace("🌱", '<span class="veg">végé</span>')
html = markdown.markdown(body, extensions=["tables"])
html = html.replace("☐", '<span class="box"></span>')
html = re.sub(r"<hr\s*/?>", "", html)
# Chaque chapitre (h2) démarre sur une nouvelle page, avec un badge numéroté.
def chap(m):
    t = m.group(1)
    n = re.match(r"(\d+)\.\s*(.*)", t)
    if n:
        return f'<section class="chapter"><div class="num">{n.group(1).zfill(2)}</div><h2>{n.group(2)}</h2>'
    return f'<section class="chapter"><h2>{t}</h2>'
parts = re.split(r"(?=<h2>)", html)
html = "".join((re.sub(r"<h2>(.*?)</h2>", chap, p, count=1) + "</section>") if p.startswith("<h2>") else p for p in parts)
css = """
@font-face{font-family:P;src:url(poppins-latin-300-normal.woff2);font-weight:300}
@font-face{font-family:P;src:url(poppins-latin-400-normal.woff2);font-weight:400}
@font-face{font-family:P;src:url(poppins-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:P;src:url(poppins-latin-800-normal.woff2);font-weight:800}
@page{size:A4;margin:18mm 16mm 20mm}
@page cover{margin:0}
:root{--ink:#232325;--anth:#2d2d2f;--from:#ffc533;--to:#ff3d2b;--hot:#e8501f;--muted:#6d6a66;--line:#e7e2dc;--soft:#faf7f3}
*{box-sizing:border-box}
html{font-family:P,"DejaVu Sans",sans-serif;font-size:10.4pt;line-height:1.55;color:var(--ink)}
body{margin:0}
.grad{color:#ff9a2e}
.cover,.back{page:cover;width:210mm;height:297mm;background:var(--anth);color:#f4f2ef;position:relative;overflow:hidden;break-after:page;padding:22mm 18mm;display:flex;flex-direction:column}
.cover .logo{width:30mm;height:30mm;border-radius:50%}
.cover .brand{font-weight:800;font-size:13pt;letter-spacing:.06em;margin-top:6mm}
.cover h1{font-weight:800;font-size:58pt;line-height:.95;margin:auto 0 0;letter-spacing:-.01em;text-transform:uppercase}
.cover .sub{font-weight:600;font-size:22pt;margin:6mm 0 0}
.cover .bar{height:3mm;width:40mm;border-radius:2mm;background:linear-gradient(90deg,var(--from),var(--to));margin:10mm 0}
.cover .tag{font-weight:300;font-size:14pt;max-width:140mm}
.cover .by{margin-top:auto;font-size:10pt;color:#c9c5bf}
.cover .ring{position:absolute;right:-95mm;top:-40mm;width:170mm;height:170mm;border-radius:50%;border:2.5mm solid transparent;background:linear-gradient(var(--anth),var(--anth)) padding-box,linear-gradient(135deg,var(--from),var(--to)) border-box;opacity:.35}
.chapter{break-before:page}
.num{font-weight:800;font-size:40pt;line-height:1}
.num{color:#ff7a2f}
h2{font-weight:800;font-size:22pt;line-height:1.15;margin:2mm 0 6mm;text-transform:uppercase}
h2::after{content:"";display:block;height:1.2mm;width:22mm;border-radius:1mm;margin-top:3mm;background:linear-gradient(90deg,var(--from),var(--to))}
h3{font-weight:800;font-size:13pt;margin:8mm 0 3mm;color:var(--anth);break-after:avoid}
p{margin:0 0 3mm}
p:has(> strong:only-child){break-after:avoid;margin-top:5mm}
ul,table{break-before:avoid}
strong{font-weight:600}
ul,ol{margin:0 0 3mm;padding-left:6mm}
li{margin:0 0 1.2mm}
li::marker{color:var(--hot)}
blockquote{margin:4mm 0;padding:3mm 5mm;background:var(--soft);border-left:1.2mm solid var(--hot);border-radius:0 2mm 2mm 0;color:var(--muted)}
blockquote p{margin:0}
table{width:100%;border-collapse:collapse;margin:3mm 0 5mm;font-size:9.2pt;break-inside:avoid}
th{background:var(--anth);color:#fff;font-weight:600;text-align:left;padding:2mm 2.5mm}
th:first-child{border-radius:2mm 0 0 0}th:last-child{border-radius:0 2mm 0 0}
td{padding:2mm 2.5mm;border-bottom:.3mm solid var(--line);vertical-align:top}
tr:nth-child(even) td{background:var(--soft)}
td em{color:var(--muted)}
.box{display:inline-block;width:4.5mm;height:4.5mm;border:.5mm solid var(--hot);border-radius:1mm;vertical-align:middle}
.veg{display:inline-block;font-size:7pt;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:#1f7a4f;background:#e3f3ea;border-radius:1mm;padding:.2mm 1.5mm;margin-right:1mm;vertical-align:middle}
h3.bloc{display:flex;flex-direction:column;gap:1mm;margin:8mm 0 5mm;padding:5mm 6mm;border-radius:4mm;background:var(--anth);color:#fff;position:relative;overflow:hidden;break-after:avoid}
h3.bloc::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1.6mm;background:linear-gradient(90deg,var(--from),var(--to))}
h3.bloc .bloc-tag{font-size:20pt;font-weight:800;text-transform:uppercase;letter-spacing:.02em;color:#ff9a2e}
h3.bloc .bloc-sub{font-size:13pt;font-weight:600;color:#f4f2ef}
h3.bloc.new-page{break-before:page;margin-top:0}
.toc ol{list-style:none;padding:0;margin:6mm 0 0;height:226mm;display:flex;flex-direction:column;justify-content:space-between;counter-reset:t}
.toc li{counter-increment:t;display:flex;align-items:center;gap:6mm;font-size:15pt;font-weight:600;padding-bottom:3mm;border-bottom:.3mm solid var(--line);margin:0}
.toc li::before{content:counter(t,decimal-leading-zero);font-weight:800;font-size:20pt;color:#ff7a2f;min-width:14mm}
blockquote.key{background:linear-gradient(#fff,#fff) padding-box,linear-gradient(135deg,var(--from),var(--to)) border-box;border:1mm solid transparent;border-radius:4mm;padding:4mm 6mm;margin:6mm 0;color:var(--ink);font-size:11.5pt;break-inside:avoid}
blockquote.key p{margin:0}
blockquote.key strong{color:#d9421c}
.seance{margin:6mm 0 4mm;break-inside:auto}
.seance-title{font-size:11pt;padding:2.5mm 4mm;border-radius:2.5mm;background:var(--anth);color:#fff;margin-bottom:3mm;break-after:avoid}
.seance-title strong{color:#ffb02e}
.part{background:#fff;border-radius:3mm;padding:3mm 4.5mm;margin:0 0 3mm;box-shadow:0 .6mm 2.5mm rgba(0,0,0,.16);border:.2mm solid #eee;break-inside:avoid}
.part ul{margin:1.5mm 0 0}
.part>strong:first-child{color:#d9421c}
.part-note{margin:2mm 0 0;font-size:9.5pt;color:var(--muted)}
h4{font-weight:800;font-size:12pt;margin:0 0 3mm;color:var(--anth)}
.recipe{background:#fff;border-radius:3mm;padding:4mm 5mm;margin:0 0 5mm;box-shadow:0 .6mm 2.5mm rgba(0,0,0,.16);border:.2mm solid #eee;break-inside:avoid}
.recipe-cols{display:grid;grid-template-columns:1fr 1.25fr;gap:6mm}
.recipe-label{margin:0 0 1.5mm;font-size:8.5pt;text-transform:uppercase;letter-spacing:.08em;color:#d9421c}
.recipe ul{margin:0;padding-left:5mm;font-size:9.6pt}
.recipe li{margin:0 0 .8mm}
.back{justify-content:center;align-items:flex-start;break-after:auto;break-before:page}
.back h2{font-size:30pt;color:#fff}
.back p{font-size:13pt;color:#e6e2dc}
.back .cta{margin:6mm 0;padding:5mm 7mm;border-radius:4mm;background:linear-gradient(90deg,var(--from),var(--to));color:#1d1d1f;font-weight:800;font-size:15pt}
.back .small{margin-top:auto;font-size:8.5pt;color:#a9a49e}
"""
cover = """<div class="cover"><div class="ring"></div>
<img class="logo" src="logo.jpg"><div class="brand"><span class="grad">CORPUS</span> PROGRAM · DS COACHING</div>
<h1><span class="grad">20 minutes</span><br>chrono</h1>
<p class="sub">90 jours pour se mettre en forme</p>
<div class="bar"></div>
<p class="tag">Passé 40 ans, on ne s'entraîne pas moins. On s'entraîne mieux. Le programme pour les parents et les 40 ans et plus : 3 séances de 20 minutes par semaine, à la maison ou à la salle.</p>
<p class="by">Par Damien, coach, papa et athlète passé 40 ans</p></div>"""
back = """<div class="back"><h2>Et maintenant,<br><span class="grad">on continue ?</span></h2>
<p>Corpus Program, profil Functional : une nouvelle semaine chaque lundi, tes charges en kg, une vidéo pour chaque mouvement et un retour au coach après chaque séance.</p>
<div class="cta">www.dscoachonline.com/partage</div>
<p><strong>Ton 1er mois à moitié prix</strong> avec le code <strong>EBOOK50</strong>.</p>
<p>Une question ? Instagram <strong>@ds.coach.online</strong></p>
<p class="small">© DS Coaching · Corpus Program. Ce guide ne remplace pas un avis médical. Écoute ton corps, adapte les charges, et arrête-toi en cas de douleur.</p></div>"""
from bs4 import BeautifulSoup, NavigableString
soup = BeautifulSoup(html, "html.parser")
# Sommaire pleine page
for sec in soup.select("section.chapter"):
    h = sec.find("h2")
    if h and h.get_text(strip=True).lower() == "sommaire":
        sec["class"] = ["chapter", "toc"]
# Encadrés « à retenir »
for bq in soup.find_all("blockquote"):
    first = bq.find("p")
    if first and first.get_text().lstrip().startswith("★"):
        bq["class"] = ["key"]
        for t in first.find_all(string=True):
            if "★" in t:
                t.replace_with(t.replace("★", "", 1).lstrip()); break
for h3 in soup.find_all("h3"):
    t = h3.get_text(strip=True)
    if t.startswith("Bloc "):
        h3["class"] = ["bloc"] + (["new-page"] if t.startswith("Bloc 2") else [])
        m = t.split(":", 1)
        h3.clear()
        tag = soup.new_tag("span", attrs={"class": "bloc-tag"}); tag.string = m[0].strip()
        h3.append(tag)
        if len(m) > 1:
            sub = soup.new_tag("span", attrs={"class": "bloc-sub"}); sub.string = m[1].strip()
            h3.append(sub)
# Séances : titre + parties dans des cadres ombrés
LABELS = ("Préparation", "Travail", "Retour au calme")
def nxt(el):
    n = el.next_sibling
    while isinstance(n, NavigableString) and not n.strip():
        n = n.next_sibling
    return n
for para in list(soup.find_all("p")):
    st = para.find("strong")
    if not (st and para.contents and para.contents[0] is st and st.get_text().startswith("Séance")):
        continue
    card = soup.new_tag("div", attrs={"class": "seance"})
    title = soup.new_tag("div", attrs={"class": "seance-title"})
    for c in list(para.contents): title.append(c.extract())
    card.append(title)
    ul = nxt(para)
    if ul is not None and getattr(ul, "name", None) == "ul":
        ul = ul.extract()
        items = ul.find_all("li", recursive=False)
        labelled = any(li.get_text().strip().startswith(LABELS) for li in items)
        if labelled:
            last = None
            for li in items:
                if li.get_text().strip().startswith(LABELS) or last is None:
                    box = soup.new_tag("div", attrs={"class": "part"})
                    for c in list(li.contents): box.append(c.extract())
                    card.append(box); last = box
                else:
                    extra = soup.new_tag("p", attrs={"class": "part-note"})
                    for c in list(li.contents): extra.append(c.extract())
                    last.append(extra)
        else:
            box = soup.new_tag("div", attrs={"class": "part"}); box.append(ul); card.append(box)
    para.replace_with(card)
# Recettes : fiche ombrée, ingrédients | préparation
for h4 in list(soup.find_all("h4")):
    card = soup.new_tag("div", attrs={"class": "recipe"})
    h4.insert_before(card)
    card.append(h4.extract())
    cols = soup.new_tag("div", attrs={"class": "recipe-cols"}); card.append(cols)
    n = nxt(card); col = None
    while n is not None and getattr(n, "name", None) in ("p", "ul"):
        nn = nxt(n)
        if n.name == "p":
            col = soup.new_tag("div", attrs={"class": "recipe-col"}); cols.append(col)
            n["class"] = ["recipe-label"]
        (col or cols).append(n.extract())
        n = nn
html = str(soup)
out.write_text(f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>20 minutes chrono</title><style>{css}</style></head><body>{cover}{html}{back}</body></html>', encoding="utf-8")
