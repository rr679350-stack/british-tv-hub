import re

CARD_TMPL = '''
    <a href="https://britishtvhub.com/shows/{slug}.html" style="display:flex;flex-direction:column;height:100%;background:#363f58;border:1px solid rgba(201,168,76,0.2);border-radius:12px;overflow:hidden;text-decoration:none;transition:transform .2s ease,border-color .2s ease;">
      <img src="{img}" alt="{name}" loading="lazy" style="width:100%;height:130px;object-fit:cover;display:block;">
      <div style="padding:22px 24px 26px;display:flex;flex-direction:column;flex:1;">
        <div style="font-family:'Playfair Display',serif;font-size:1.05rem;color:var(--text,#f0e8d4);margin:0 0 10px;line-height:1.3;">{name}</div>
        <div style="font-family:'Crimson Text',serif;font-size:14.5px;color:var(--text-muted, #c1cadd);line-height:1.55;margin:0 0 16px;">{desc}</div>
        <span style="display:inline-block;align-self:flex-start;margin-top:auto;font-family:'Raleway',sans-serif;font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:#1a2135;background:var(--gold,#c9a96e);padding:10px 18px;border-radius:2px;">Read Guide &rarr;</span>
      </div>
    </a>
'''

SHOWS = {
    "vera": ("Vera", "/vera-beginners-guide-hero.webp", "Brenda Blethyn's DCI Vera Stanhope, solving murders across the wild Northumberland coast."),
    "shetland": ("Shetland", "/site-default-og-image.webp", "Atmospheric island crime drama in the same character-first vein as Vera."),
    "happy-valley": ("Happy Valley", "/tense-british-crime-drama-hero.webp", "Sarah Lancashire's Sergeant Catherine Cawood in a rawer, harder-edged police drama."),
    "midsomer-murders": ("Midsomer Murders", "/midsomer-murders-beginners-guide-hero.webp", "Nearly 30 years of impossibly picturesque villages with an impossibly high murder rate."),
    "agatha-raisin": ("Agatha Raisin", "/agatha-raisin-hero.webp", "A sharp-tongued ex-PR exec turned amateur sleuth in the Cotswolds."),
    "father-brown": ("Father Brown", "/father-brown-hero.webp", "A mild-mannered Catholic priest with an uncanny gift for solving village murders."),
    "queens-of-mystery": ("Queens of Mystery", "/BTH_Logo.png", "A detective raised by three mystery-novelist aunts, solving cases in a quiet English village."),
    "the-puzzle-lady": ("The Puzzle Lady", "/BTH_Logo.png", "A crossword-constructor-turned-amateur-detective with a knack for puzzles and murder."),
    "death-in-paradise": ("Death in Paradise", "/site-default-og-image.webp", "Sun, sand, and a fish-out-of-water British detective solving Caribbean murders."),
    "dci-banks": ("DCI Banks", "/BTH_Logo.png", "A Yorkshire detective working dark, character-driven cases in the Peter Robinson novels' home turf."),
    "unforgotten": ("Unforgotten", "/tense-british-crime-drama-hero.webp", "Long-buried cold cases surface to devastating effect on present-day lives."),
    "line-of-duty": ("Line of Duty", "/site-default-og-image.webp", "AC-12, an anti-corruption unit, investigates bent coppers from within the force."),
    "the-tower": ("The Tower", "/BTH_Logo.png", "A rookie officer's death triggers an internal-affairs investigation with no easy answers."),
    "the-responder": ("The Responder", "/BTH_Logo.png", "A burnt-out Liverpool night-shift responder, caught between the job and his own unraveling."),
    "london-kills": ("London Kills", "/BTH_Logo.png", "A Met murder squad team working London homicide cases, led by DI David Bradford."),
    "signora-volpe": ("Signora Volpe", "/signora-volpe-hero.webp", "A former British intelligence officer turned amateur sleuth in the Umbrian countryside."),
    "poldark": ("Poldark", "/site-default-og-image.webp", "Cornish costume drama following Ross Poldark's return from war to a changed home and fortune."),
    "the-durrells-in-corfu": ("The Durrells in Corfu", "/site-default-og-image.webp", "A widowed mother and her four children start over on 1930s Corfu."),
}

PAIRS = {
    "vera": ["shetland", "happy-valley"],
    "midsomer-murders": ["agatha-raisin", "father-brown"],
    "agatha-raisin": ["midsomer-murders", "queens-of-mystery"],
    "mcdonald-and-dodds": ["midsomer-murders", "father-brown"],
    "queens-of-mystery": ["agatha-raisin", "the-puzzle-lady"],
    "the-good-ship-murder": ["death-in-paradise", "agatha-raisin"],
    "the-puzzle-lady": ["queens-of-mystery", "agatha-raisin"],
    "dci-banks": ["vera", "unforgotten"],
    "cooper-and-fry": ["vera", "dci-banks"],
    "london-kills": ["line-of-duty", "the-responder"],
    "the-responder": ["the-tower", "london-kills"],
    "the-tower": ["the-responder", "line-of-duty"],
    "suspects": ["line-of-duty", "dci-banks"],
    "signora-volpe": ["death-in-paradise", "agatha-raisin"],
    "a-woman-of-substance": ["poldark", "the-durrells-in-corfu"],
}

MARKER = '<div class="related-links">\n  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;">'

results = []
for page, targets in PAIRS.items():
    path = f"shows/{page}.html"
    with open(path, encoding="utf-8") as f:
        html = f.read()
    if MARKER not in html:
        results.append((page, "MARKER NOT FOUND"))
        continue
    cards = ""
    for t in targets:
        name, img, desc = SHOWS[t]
        cards += CARD_TMPL.format(slug=t, img=img, name=name, desc=desc)
    new_html = html.replace(MARKER, MARKER + cards, 1)
    with open(path, "w", encoding="utf-8") as f:
        f.write(new_html)
    results.append((page, f"added {len(targets)} cards: {', '.join(targets)}"))

for r in results:
    print(r)
