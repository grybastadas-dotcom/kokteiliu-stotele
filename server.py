#!/usr/bin/env python3
"""
Kokteilių stotelė — vietinis serveris su PDF generavimu per Chrome headless.
Paleidžiama: python3 server.py
Atidaroma: http://localhost:8090
"""

import http.server
import socketserver
import json
import subprocess
import tempfile
import os
import sys
import base64
from pathlib import Path

# Port iš ENV (Render duoda PORT) arba 8090 lokaliam darbui
PORT = int(os.environ.get('PORT', 8090))
PROJECT_DIR = Path(__file__).parent.resolve()

# Chrome kelias: ENV CHROME_PATH (Docker), Linux Chromium, arba macOS Chrome
CHROME_PATH = os.environ.get('CHROME_PATH') or (
    '/usr/bin/chromium' if os.path.exists('/usr/bin/chromium')
    else '/usr/bin/chromium-browser' if os.path.exists('/usr/bin/chromium-browser')
    else '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome')
    else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
)

# Linux/Docker — reikia papildomų Chrome flags
IS_LINUX = sys.platform.startswith('linux')


def load_logo_base64():
    """Logo (baltas) konvertuotas į base64 — matomas ant tamsaus fono."""
    logo_path = PROJECT_DIR / 'logos' / 'Baltas.png'
    if not logo_path.exists():
        logo_path = PROJECT_DIR / 'logos' / 'logo.png'
    if not logo_path.exists():
        return ''
    return base64.b64encode(logo_path.read_bytes()).decode('ascii')


LOGO_B64 = load_logo_base64()


def money(n):
    """Sveiki skaičiai be nulių (1320), trupmeniniai — 2 ženklai (3436.40)."""
    try:
        v = round(float(n), 2)
    except (TypeError, ValueError):
        return str(n)
    if v == int(v):
        return str(int(v))
    return f"{v:.2f}"


def render_proposal_html(data):
    """Sugeneruoja pasiūlymo HTML pagal duomenis."""
    is_juridinis = data.get('clientType') == 'juridinis'
    name = data.get('name', '')
    event_date = data.get('eventDate', '')
    time_from = data.get('timeFrom', '')
    time_to = data.get('timeTo', '') or '00:30'
    address = data.get('address', '')
    guests = data.get('guests', 0)
    cocktails = data.get('cocktails', 0)
    add_piramide = data.get('addPiramide', False)

    today = data.get('today', '')
    valid_until = data.get('validUntil', '')

    result = data.get('result', {})

    # Logo HTML
    if LOGO_B64:
        logo_html = f'<img src="data:image/png;base64,{LOGO_B64}" alt="Kokteilių stotelė" style="height:50px;width:auto;max-width:280px;object-fit:contain;display:block;">'
    else:
        logo_html = '<div style="font-size:22px;font-weight:800;color:#000">KOKTEILIŲ STOTELĖ</div>'

    # Piramidės blokas (juridiniam — pažymim, kad kaina be PVM)
    piramide_html = ''
    if add_piramide:
        piramide_pvm = '<div style="font-size:9px;color:#a0a0b8;font-weight:600;margin-top:2px;">+ PVM 21%</div>' if is_juridinis else ''
        piramide_html = f"""
        <div class="piramide">
          <div>
            <div class="piramide-title">🥂 ŠAMPANO PIRAMIDĖ — PAPILDOMA PASLAUGA</div>
            <div class="piramide-desc">LED piramidės stalas · Šampano taurės · Sausas ledas · Taurių dekoras<br><em>Atskira paslauga — neįskaičiuota į aukščiau nurodytas kainas. Šampanas į kainą neįskaičiuotas; esant poreikiui, pasirūpinsime juo pagal Jūsų pageidavimus.</em></div>
          </div>
          <div style="text-align:right;"><div class="piramide-price">+190€</div>{piramide_pvm}</div>
        </div>"""

    # Kortelių dalis
    if is_juridinis:
        juridinis = result.get('juridinis', {})
        base = juridinis.get('base', 0)
        qty = juridinis.get('cocktails', cocktails) or cocktails
        # 1 var. — viena kaina (alk.=nealk.); 2 var. — alk. ir nealk. atskirai; visos be PVM
        price1 = juridinis.get('price1', 0)
        alc2 = juridinis.get('alc2', 0)
        non_alc2 = juridinis.get('nonAlc2', 0)

        # 1 variantas — pagal numatomą kiekį (be PVM kortelėje; PVM ir su PVM — pabaigoje)
        cocktails_sum = price1 * qty
        v1_sub = base + cocktails_sum
        v1_pvm = round(v1_sub * 0.21, 2)
        v1_tot = round(v1_sub + v1_pvm, 2)
        # 2 variantas — bazė + PVM, kokteiliai pagal faktą
        v2_pvm = round(base * 0.21, 2)
        v2_tot = round(base + v2_pvm, 2)
        # Šampano piramidė rodoma atskirai (piramide_html), neįskaičiuota į sumas

        company_meta = []
        if data.get('companyCode'):
            company_meta.append(f"Įmonės kodas: {data['companyCode']}")
        if data.get('vatCode'):
            company_meta.append(f"PVM kodas: {data['vatCode']}")
        if data.get('companyAddress'):
            company_meta.append(data['companyAddress'])
        meta_html = f'<div class="client-meta">{" · ".join(company_meta)}</div>' if company_meta else ''

        cards_html = f"""
        <div class="variants cols-2">
          <div class="variant">
            <div class="variant-title">1 VARIANTAS — PAGAL NUMATOMĄ KIEKĮ</div>
            <div class="variant-price">{money(v1_sub)}<span class="currency">€</span></div>
            <div class="variant-price-sub">bendra kaina be PVM · {qty} vnt. kokteilių</div>
            <div class="variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
            <ul>
              <li>Elegantiškas mobilus baras</li>
              <li>Įvairios stiklinės</li>
              <li>Profesionalus aptarnavimas</li>
              <li>Kuro išlaidos</li>
              <li>Ledukai, vaisiai</li>
              <li>Sirupai</li>
              <li>{qty} vnt. kokteilių</li>
            </ul>
            <div class="variant-subsum">Suma be PVM: {money(v1_sub)}€ &nbsp;·&nbsp; PVM 21%: {money(v1_pvm)}€</div>
            <div class="variant-total">VISO SU PVM &nbsp;{money(v1_tot)}€</div>
            <div class="variant-note">Fiksuota suma pagal numatomą kokteilių kiekį</div>
          </div>
          <div class="variant featured">
            <div class="variant-title">2 VARIANTAS — UŽ FAKTIŠKAI SUVARTOTUS KOKTEILIUS</div>
            <div class="variant-price">{money(base)}<span class="currency">€</span></div>
            <div class="variant-price-sub">bazė be PVM + kokteiliai pagal faktą</div>
            <div class="variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
            <ul>
              <li>Elegantiškas mobilus baras</li>
              <li>Įvairios stiklinės</li>
              <li>Profesionalus aptarnavimas</li>
              <li>Kuro išlaidos</li>
              <li>Ledukai, vaisiai</li>
              <li>Sirupai</li>
            </ul>
            <div class="variant-included" style="margin-top:6px;">KOKTEILIO KAINA (be PVM):</div>
            <ul>
              <li>Alkoholinis: <strong>{money(alc2)}€ / vnt.</strong></li>
              <li>Nealkoholinis: <strong>{money(non_alc2)}€ / vnt.</strong></li>
            </ul>
            <div class="variant-note">Mokate pagal faktinį suvartotų kokteilių kiekį · kainos be PVM (+PVM 21%). Galutinė suma suderinama po renginio.</div>
          </div>
        </div>
        {piramide_html}"""
        doc_type = 'KOMERCINIS PASIŪLYMAS'
        label_tag = 'UŽSAKOVAS'
        terms_html = f"""
        <p>Pasiūlymas galioja iki {valid_until}</p>
        <p>Papildoma baro nuoma — 100 €/val.</p>
        <p>Apmokėjimo terminas: 14 d. nuo SF dienos</p>
        <p>Pavedimu pagal SF</p>"""
    else:
        fizinis = result.get('fizinis', {})
        without_alc = fizinis.get('withoutAlcohol', 0)
        with_alc = fizinis.get('withAlcohol', 0)
        per_cocktail = fizinis.get('perCocktail')

        cols_class = 'cols-3' if per_cocktail else 'cols-2'

        per_cocktail_card = ''
        if per_cocktail:
            per_cocktail_card = f"""
            <div class="variant">
              <div class="variant-title">MOBILUS BARAS + KOKTEILIAI PAGAL FAKTINĮ SUVARTOJIMĄ</div>
              <div class="variant-price">{money(per_cocktail['base'])}<span class="currency">€</span></div>
              <div class="variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
              <ul>
                <li>Elegantiškas mobilus baras</li>
                <li>Įvairios stiklinės</li>
                <li>Profesionalus aptarnavimas</li>
                <li>Kuro išlaidos</li>
                <li>Ledukai, vaisiai</li>
                <li>Sirupai</li>
              </ul>
              <div style="font-size:11px;color:#d4a574;letter-spacing:1px;font-weight:700;margin:8px 0 4px;">KOKTEILIO KAINA:</div>
              <ul>
                <li>Alkoholinis: <strong>{money(per_cocktail['alcPrice'])}€ / vnt.</strong></li>
                <li>Nealkoholinis: <strong>{money(per_cocktail['nonAlcPrice'])}€ / vnt.</strong></li>
              </ul>
              <div class="variant-note">Mokate pagal faktinį suvartotų kokteilių kiekį</div>
            </div>"""

        cards_html = f"""
        <div class="variants {cols_class}">
          <div class="variant">
            <div class="variant-title">BE ALKOHOLIO</div>
            <div class="variant-price">{money(without_alc)}<span class="currency">€</span></div>
            <div class="variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
            <ul>
              <li>Elegantiškas mobilus baras</li>
              <li>Įvairios stiklinės</li>
              <li>Profesionalus aptarnavimas</li>
              <li>Kuro išlaidos</li>
              <li>Ledukai</li>
              <li>Pateiksime detalią sąmatą, ko reikia nusipirkti</li>
            </ul>
            <div class="variant-note">Gėrimais pasirūpinate JŪS</div>
          </div>
          <div class="variant featured">
            <div class="variant-title">SU ALKOHOLIU</div>
            <div class="variant-price">{money(with_alc)}<span class="currency">€</span></div>
            <div class="variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
            <ul>
              <li>Elegantiškas mobilus baras</li>
              <li>Įvairios stiklinės</li>
              <li>Profesionalus aptarnavimas</li>
              <li>Kuro išlaidos</li>
              <li>Ledukai, vaisiai</li>
              <li>Sirupai</li>
              <li>{cocktails} vnt. kokteilių</li>
            </ul>
            <div class="variant-note">Gėrimais pasirūpiname MES.<br>Jei kokteilių kiekis baigsis, mes visuomet pasirūpinsime papildymu.</div>
          </div>
          {per_cocktail_card}
        </div>
        {piramide_html}"""
        doc_type = 'PASIŪLYMAS'
        label_tag = 'PARENGTA'
        meta_html = ''
        terms_html = """
        <p>• Pasiūlymas galioja mėnesį nuo pateikimo datos.</p>
        <p>• Jei norėtumėte kitokio kokteilių kiekio, mielai perskaičiuosime pasiūlymą.</p>
        <p>• Rekomenduojame pasirinkti iki 6 kokteilių, kad svečiai galėtų patogiai išbandyti įvairius skonius.</p>
        <p>• Suderiname renginio detales ir pasirašome sutartį.</p>
        <p>• Papildoma baro nuoma — 100 €/val.</p>
        <p>• Rezervacijos mokestis — 200 eurų, likusi suma po renginio.</p>"""

    time_range = f"{time_from} — {time_to}" if time_from else '—'

    return f"""<!DOCTYPE html>
<html lang="lt">
<head>
<meta charset="UTF-8">
<title>Pasiūlymas</title>
<style>
  @page {{ size: A4 portrait; margin: 0; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ background: #0f0f1e; }}
  body {{
    width: 210mm;
    min-height: 297mm;
    padding: 12mm 12mm;
    background: #0f0f1e;
    color: #ffffff;
    font-family: -apple-system, "Helvetica Neue", Arial, sans-serif;
    position: relative;
  }}
  .header {{ display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 10px; border-bottom: 2px solid #d4a574; margin-bottom: 14px; }}
  .logo {{ display: flex; align-items: center; gap: 12px; }}
  .doc-type {{ font-size: 11px; color: #a0a0b8; letter-spacing: 2px; text-align: right; font-weight: 600; }}
  .doc-date {{ font-size: 14px; color: #ffffff; margin-top: 4px; text-align: right; font-weight: 700; }}
  .client {{ margin-bottom: 12px; }}
  .label-tag {{ font-size: 9px; color: #a0a0b8; letter-spacing: 2px; margin-bottom: 4px; font-weight: 600; }}
  .client-name {{ font-size: 26px; font-weight: 400; color: #ffffff; line-height: 1.1; }}
  .client-meta {{ font-size: 11px; color: #a0a0b8; margin-top: 4px; }}
  .event {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; padding: 10px 0; border-top: 1px solid #2d2d4a; border-bottom: 1px solid #2d2d4a; margin-bottom: 12px; }}
  .event-label {{ font-size: 9px; color: #a0a0b8; letter-spacing: 1.5px; margin-bottom: 3px; font-weight: 600; }}
  .event-value {{ font-size: 12px; font-weight: 600; line-height: 1.2; color: #ffffff; }}
  .variants {{ display: grid; gap: 10px; margin-bottom: 12px; }}
  .variants.cols-2 {{ grid-template-columns: 1fr 1fr; }}
  .variants.cols-3 {{ grid-template-columns: 1fr 1fr 1fr; }}
  .variant {{ background: #1a1a2e; border: 1px solid #2d2d4a; border-radius: 8px; padding: 12px 11px; position: relative; }}
  .variant.featured {{ border: 2px solid #d4a574; background: #2a1f1a; }}
  .variant.featured::before {{ content: 'REKOMENDUOJAMA'; position: absolute; top: -9px; right: 10px; font-size: 7px; letter-spacing: 1px; padding: 3px 8px; background: #d4a574; color: #0f0f1e; border-radius: 12px; font-weight: 800; }}
  .variant-title {{ font-size: 10px; color: #d4a574; letter-spacing: 1.2px; line-height: 1.3; min-height: 28px; display: flex; align-items: flex-start; margin-bottom: 6px; font-weight: 800; }}
  .variant-price {{ font-size: 28px; font-weight: 800; color: #ffffff; line-height: 1; margin-bottom: 8px; }}
  .variant-price .currency {{ font-size: 1em; color: #d4a574; }}
  .variant-price-sub {{ font-size: 9px; color: #a0a0b8; margin-bottom: 6px; }}
  .variant-included {{ font-size: 9px; color: #a0a0b8; letter-spacing: 0.8px; margin-bottom: 4px; font-weight: 700; }}
  .variant ul {{ list-style: none; margin-bottom: 6px; }}
  .variant li {{ padding: 1px 0; font-size: 10px; color: #ffffff; line-height: 1.3; }}
  .variant li::before {{ content: '✓  '; color: #d4a574; font-weight: 800; }}
  .variant-note {{ font-size: 9px; color: #a0a0b8; font-style: italic; padding-top: 5px; border-top: 1px solid #2d2d4a; line-height: 1.3; }}
  .variant-subsum {{ font-size: 9.5px; color: #a0a0b8; font-weight: 600; padding-top: 6px; border-top: 1px solid #2d2d4a; margin-bottom: 3px; }}
  .variant-total {{ font-size: 15px; color: #d4a574; font-weight: 800; margin-bottom: 6px; }}
  .piramide {{ background: #2a1f1a; border: 1.5px solid #d4a574; border-radius: 8px; padding: 10px 14px; margin-bottom: 10px; display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; }}
  .piramide-title {{ font-size: 12px; color: #d4a574; font-weight: 800; margin-bottom: 2px; }}
  .piramide-desc {{ font-size: 9px; color: #a0a0b8; line-height: 1.3; }}
  .piramide-price {{ font-size: 22px; font-weight: 800; color: #d4a574; }}
  .footer {{ padding-top: 10px; border-top: 2px solid #d4a574; margin-top: 10px; }}
  .footer-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 10px; }}
  .footer-section {{ margin-bottom: 0; }}
  .footer h4 {{ font-size: 10px; color: #d4a574; letter-spacing: 1.2px; margin-bottom: 6px; font-weight: 800; }}
  .contact {{ font-size: 11px; color: #ffffff; margin-bottom: 2px; }}
  .contact strong {{ color: #d4a574; font-weight: 800; }}
  .terms p {{ font-size: 9px; color: #d8d8e8; margin-bottom: 3px; line-height: 1.3; }}
  .advantages ul {{ list-style: none; padding: 0; margin: 0; }}
  .advantages li {{ font-size: 9px; color: #d8d8e8; margin-bottom: 3px; line-height: 1.3; padding-left: 12px; position: relative; }}
  .advantages li::before {{ content: '✓'; position: absolute; left: 0; color: #d4a574; font-weight: 800; }}
  .invoice-table {{ width: 100%; border-collapse: collapse; margin-bottom: 16px; }}
  .invoice-table th {{ text-align: left; padding: 10px 0; font-size: 10px; color: #a0a0b8; letter-spacing: 1.5px; border-bottom: 2px solid #d4a574; font-weight: 800; }}
  .invoice-table th.right, .invoice-table td.right {{ text-align: right; }}
  .invoice-table td {{ padding: 11px 0; font-size: 13px; border-bottom: 1px solid #2d2d4a; color: #ffffff; }}
  .invoice-table .price-cell {{ font-weight: 700; color: #ffffff; }}
  .invoice-table .sub {{ font-size: 10px; color: #a0a0b8; display: block; margin-top: 3px; }}
  .sums {{ font-size: 12px; color: #a0a0b8; margin-bottom: 10px; }}
  .sums-row {{ display: flex; justify-content: space-between; padding: 5px 0; }}
  .sums-row span:last-child {{ color: #ffffff; font-weight: 600; }}
  .total {{ display: flex; justify-content: space-between; align-items: baseline; padding: 16px 0 8px; border-top: 2px solid #d4a574; margin-top: 8px; }}
  .total-label {{ font-size: 12px; color: #a0a0b8; letter-spacing: 1px; font-weight: 700; }}
  .total-amount {{ font-size: 32px; font-weight: 800; color: #d4a574; }}
  .note {{ font-size: 10px; color: #a0a0b8; margin-top: 10px; padding: 10px 12px; background: #1a1a2e; border-left: 3px solid #d4a574; line-height: 1.5; border-radius: 4px; }}
</style>
</head>
<body>
  <div class="header">
    <div class="logo">
      {logo_html}
      <div><div style="font-size:10px;color:#a0a0b8;letter-spacing:3px;font-weight:600;">MOBILUS BARAS</div></div>
    </div>
    <div>
      <div class="doc-type">{doc_type}</div>
      <div class="doc-date">{today}</div>
    </div>
  </div>
  <div class="client">
    <div class="label-tag">{label_tag}</div>
    <div class="client-name">{name}</div>
    {meta_html}
  </div>
  <div class="event">
    <div><div class="event-label">DATA</div><div class="event-value">{event_date}</div></div>
    <div><div class="event-label">LAIKAS</div><div class="event-value">{time_range}</div></div>
    <div><div class="event-label">VIETA</div><div class="event-value">{address}</div></div>
    <div><div class="event-label">SVEČIAI</div><div class="event-value">{guests} asmenų</div></div>
  </div>
  {cards_html}
  <div class="footer">
    <div class="footer-grid">
      <div class="footer-section terms">
        <h4>SĄLYGOS</h4>
        {terms_html}
      </div>
      <div class="footer-section advantages">
        <h4>PRIVALUMAI</h4>
        <ul>
          <li>Modernus ir išskirtinis šventės akcentas</li>
          <li>Ne tik baras, bet ir pramoga svečiams</li>
          <li>Kokteilis paruošiamas vienu mygtuko paspaudimu</li>
          <li>Vos ~15 sekundžių laukimo — jokių eilių prie baro</li>
          <li>Intuityvus ir paprastas naudojimas</li>
          <li>Kokybiški ingredientai ir profesionaliai subalansuoti receptai</li>
          <li>Automatinė suvartojimo ataskaita — skaidru ir patikima</li>
        </ul>
      </div>
    </div>
    <div class="footer-section">
      <h4>KONTAKTAI</h4>
      <div class="contact"><strong>Neringa</strong> +370 603 49813</div>
      <div class="contact"><strong>Tadas</strong> +370 689 76643</div>
      <div class="contact">info@kokteiliustotele.lt</div>
    </div>
  </div>
</body>
</html>"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path == '/api/pdf' or self.path == '/api/image':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                post_data = self.rfile.read(content_length)
                data = json.loads(post_data)

                html = render_proposal_html(data)

                with tempfile.NamedTemporaryFile(mode='w', suffix='.html', delete=False, encoding='utf-8') as f:
                    f.write(html)
                    html_path = f.name

                import re
                # Pakeičiam lietuviškas raides į latiniškas filename'ui
                lt_map = str.maketrans('ąčęėįšųūžĄČĘĖĮŠŲŪŽ', 'aceeisuuzACEEISUUZ')
                name_safe = (data.get('name') or 'klientas').translate(lt_map).replace(' ', '_')
                name_safe = re.sub(r'[^a-zA-Z0-9_-]', '', name_safe)
                date_safe = data.get('eventDate') or ''

                # Linux/Docker reikalauja papildomų flags
                linux_flags = ['--no-sandbox', '--disable-dev-shm-usage'] if IS_LINUX else []

                if self.path == '/api/image':
                    # PNG generavimas per Chrome screenshot
                    img_path = html_path.replace('.html', '.png')
                    subprocess.run([
                        CHROME_PATH, '--headless', '--disable-gpu',
                        *linux_flags,
                        '--window-size=794,1123', '--hide-scrollbars',
                        f'--screenshot={img_path}', '--virtual-time-budget=2000',
                        f'file://{html_path}'
                    ], check=True, capture_output=True, timeout=20)
                    with open(img_path, 'rb') as f:
                        out_data = f.read()
                    os.unlink(html_path)
                    os.unlink(img_path)
                    filename = f'Pasiulymas-{name_safe}-{date_safe}.png'
                    content_type = 'image/png'
                else:
                    pdf_path = html_path.replace('.html', '.pdf')
                    subprocess.run([
                        CHROME_PATH, '--headless', '--disable-gpu', '--no-pdf-header-footer',
                        *linux_flags,
                        f'--print-to-pdf={pdf_path}', '--virtual-time-budget=2000',
                        f'file://{html_path}'
                    ], check=True, capture_output=True, timeout=20)
                    with open(pdf_path, 'rb') as f:
                        out_data = f.read()
                    os.unlink(html_path)
                    os.unlink(pdf_path)
                    filename = f'Pasiulymas-{name_safe}-{date_safe}.pdf'
                    content_type = 'application/pdf'

                self.send_response(200)
                self.send_header('Content-Type', content_type)
                self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
                self.send_header('Content-Length', str(len(out_data)))
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(out_data)
            except Exception as e:
                print(f"Generavimo klaida ({self.path}): {e}", file=sys.stderr)
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({'error': str(e)}).encode('utf-8'))
            return
        self.send_error(404)


def main():
    os.chdir(PROJECT_DIR)
    # Cloud aplinkoje klausomės visų IP (0.0.0.0), lokaliai — taip pat
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
        print(f"🍸 Kokteilių stotelė serveris veikia ant port {PORT}")
        print(f"📂 Aplankas: {PROJECT_DIR}")
        print(f"📄 Chrome: {CHROME_PATH}")
        print("Sustabdyti: Ctrl+C")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServeris sustabdytas.")


if __name__ == '__main__':
    main()
