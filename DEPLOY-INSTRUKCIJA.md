# 🚀 Įkėlimas į internetą (Render.com)

Po šių žingsnių apso veiks **24/7 iš bet kur** — net kai kompas išjungtas.

## ⏱ Trukmė: ~20 min

---

## 1. Susikurk GitHub paskyrą (jei dar neturi)

1. Eik į: **https://github.com**
2. Spausk **"Sign up"**
3. Sukurk paskyrą:
   - El. paštas
   - Slaptažodis
   - Vartotojo vardas (pvz., `tadasgrybas`)
4. Patvirtink el. paštą

✅ Turi GitHub paskyrą.

---

## 2. Įdiek GitHub Desktop (lengviau nei terminalu)

1. Eik į: **https://desktop.github.com**
2. Atsisiųsk macOS versiją
3. Įdiek (perkelk į Applications)
4. Atidaryk GitHub Desktop
5. **"Sign in to GitHub.com"** → įvesk savo paskyrą

✅ Turi GitHub Desktop.

---

## 3. Sukurk naują repositoriją (saugyklą)

GitHub Desktop programoje:

1. **File → New repository**
2. **Name:** `kokteiliu-stotele`
3. **Local path:** spausk "Choose..." → **pasirink `/Users/tadasgrybas/kokteiliu-stotele`**
4. ⚠️ Atsiras klausimas "Folder already exists" — pasirink **"Use existing folder"**
5. **Description:** `Mobilus baras pasiūlymų skaičiuoklė`
6. **Public/Private:** pasirink **Private** (kad tik tu matytum)
7. Spausk **"Create repository"**

Tada GitHub Desktop atsidarys su tavo failais.

1. Pamatysi sąrašą failų (Changes)
2. Apačioje kairėje yra **"Summary"** laukas — įvesk: `Pirmas įkėlimas`
3. Spausk **"Commit to main"**
4. Viršuje spausk **"Publish repository"** → **"Publish repository"**

✅ Projektas įkeltas į GitHub.

---

## 4. Susikurk Render.com paskyrą

1. Eik į: **https://render.com**
2. Spausk **"Get Started"** arba **"Sign Up"**
3. Pasirink **"GitHub"** prisijungimui — naudosim tą pačią paskyrą
4. Autorizuok Render — leisk pasiekti tavo GitHub

✅ Turi Render paskyrą.

---

## 5. Deploy

Render paskyroje:

1. Spausk **"+ New"** (viršuje dešinėje) → **"Web Service"**
2. **"Connect a repository"** — pasirink `kokteiliu-stotele`
3. Užpildyk:
   - **Name:** `kokteiliu-stotele`
   - **Region:** Frankfurt (arčiausiai Lietuvos)
   - **Branch:** `main`
   - **Runtime:** **Docker** *(svarbu! Render auto-detect Dockerfile)*
   - **Instance Type:** **Free**
4. Spausk **"Create Web Service"**

Render pradės **building** (užtruks 5-10 min — Chrome dideli).

✅ Kai pamatysi "Live" — apso veikia!

---

## 6. Gauk savo nuorodą

Render duos nuorodą tipo:
**`https://kokteiliu-stotele.onrender.com`**

Šitą nuorodą:
- **Atidaryk kompiuteryje** — veiks
- **Atidaryk telefone** — veiks (bet kuriame Wi-Fi/duomenyse)
- **"Add to Home Screen"** — veikia kaip apso ikona

---

## ⚠️ Svarbu žinoti

### Free planas
- ✅ Nemokama amžinai
- ✅ Veikia 24/7
- ⚠️ Po 15 min nenaudojimo "užmiega" — pirmasis paspaudimas užtrunka ~30 sek
- ⚠️ Tada vėl greitai veikia

Jei dažnai naudoji — galima pereiti į **Starter** ($7/mėn) — visada paleista.

### Atnaujinimai (jei pridėsi naujų funkcijų)

Kai noriai pakeitimų:
1. Pakeitimai failuose (Claude darys)
2. GitHub Desktop → įveskk Summary → "Commit to main" → "Push origin"
3. Render automatiškai persideploy (5 min)

---

## ❓ Pagalba

Jei kažkas neveikia — atsiųsk man:
1. Render screenshot'ą su klaida
2. arba "Build logs" tab'o tekstą

Ir aš pataisysiu.
