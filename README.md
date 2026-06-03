# 🍸 Kokteilių stotelė — kainos skaičiuoklė

Mobilus baras kainos skaičiavimo programėlė (PWA).
Veikia telefone ir kompiuteryje.

## Kaip naudoti vietoje

```bash
cd ~/kokteiliu-stotele
python3 -m http.server 8090
```

Atidaryk: http://localhost:8090

## Funkcijos

### ✅ Veikia dabar
- **Skaičiavimas** — fizinis / juridinis asmuo, automatinis kainos paskaičiavimas pagal taisykles
- **Nuotraukos nuskaitymas (OCR)** — įkeli kliento žinutės nuotrauką, apso užpildo laukus
- **2 variantai fiziniam** — su alkoholiu / be
- **PVM skaičiavimas juridiniam** — 21%
- **Šampano piramidė** — +200€ priedas
- **PDF pasiūlymas** — sugeneruoja gražų PDF su kliento duomenimis
- **Užsakymų istorija** — saugoma vietoje, gali atidaryti senus
- **Canva atidarymas** — atidaro tavo Canva šabloną; duomenys nukopijuojami į iškarpinę

### 🔜 Bus pridėta
- **Google Maps** — automatinis atstumas nuo Kauno
- **Firebase** — bendri užsakymai darbuotojams
- **Auto Canva** — automatiškas šablono užpildymas

## Skaičiavimo taisyklės

| Komponentas | Taisyklė |
|---|---|
| Kokteilis (fiziniam) | 1–20 žm → 4€; 21+ → 3€ |
| Ledukai | 1–20 → 20€; 21–50 → 30€; 51–89 → 40€; 90–150 → 60€ |
| Aparato nuoma | 300€ iki 00:30; +100€/val po to |
| Darbuotojo bazė | iki 69 žm → 120€; 70+ → 240€ |
| Kelionės laikas | 5€/val (apvalinama į viršų) |
| Transportas | 0–50 → 15€; 51–100 → 30€; 101–150 → 45€; 151–200 → 60€; 201–300 → 80€; 301–400 → 100€ |
| Šampano piramidė | +200€ fiksuota |

## Deploy į Vercel (kad veiktų telefone)

1. Eik į https://vercel.com → Sign up (su GitHub paskyra)
2. Įdiek Vercel CLI:
   ```bash
   npm install -g vercel
   ```
3. Iš projekto aplanko:
   ```bash
   cd ~/kokteiliu-stotele
   vercel
   ```
4. Atsakyk į klausimus:
   - Set up and deploy? **Y**
   - Project name: **kokteiliu-stotele**
   - Directory: **./**
5. Gausi nuorodą — pvz., `kokteiliu-stotele.vercel.app`
6. Atidaryk telefone, "Add to Home Screen" → veikia kaip apso

## Failai

```
kokteiliu-stotele/
├── index.html              # Pagrindinis HTML
├── css/style.css           # Stilius
├── js/app.js               # Logika + skaičiavimas + PDF
├── icons/                  # PWA ikonos
├── manifest.json           # PWA manifestas
├── preview-pdf.html        # PDF dizaino peržiūra
├── pasiulymas-pavyzdys.pdf # Pavyzdinis PDF
├── vercel.json             # Vercel deploy konfigūracija
└── README.md
```

## Kontaktai

Kokteilių stotelė
- Neringa +370 603 49813
- Tadas +370 689 76643
- info@kokteiliustotele.lt
