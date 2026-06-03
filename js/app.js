// === KOKTEILIŲ STOTELĖ — Kainos skaičiuoklė ===

// --- LOGOTIPAS ---
let LOGO_DATA_URL = null;       // baltas — apso headeriui (tamsus fonas)
let LOGO_DARK_DATA_URL = null;  // juodas — PDF pasiūlymui (šviesus fonas)

async function loadLogoFile(path) {
  try {
    const r = await fetch(path + '?t=' + Date.now());
    if (!r.ok) return null;
    const blob = await r.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// --- TAISYKLĖS ---
const RULES = {
  // Kokteilio kaina pagal žmonių skaičių (fiziniam) + metus
  // 2026: ≤20 → 4€, 21+ → 3€   |   2027: ≤20 → 4€, 21+ → 3.3€
  cocktailPrice(guests, year) {
    if (guests <= 20) return 4;
    return Number(year) >= 2027 ? 3.3 : 3;
  },

  // Ledukai
  iceFee(guests) {
    if (guests <= 20) return 20;
    if (guests <= 50) return 30;
    if (guests <= 89) return 40;
    return 60; // 90-150
  },

  // Bario nuoma (bazė + papildomos val po 00:30)
  // 2026: 300€   |   2027: 320€   |   po 00:30 — +100€ už kiekvieną pilną val (apvalinama į viršų)
  rentFee(timeFrom, timeTo, year) {
    const base = Number(year) >= 2027 ? 320 : 300;
    if (!timeTo || !timeFrom) return base; // nenurodyta pabaiga = iki 00:30

    const [fromH, fromM] = timeFrom.split(':').map(Number);
    const [toH, toM] = timeTo.split(':').map(Number);

    const fromMin = fromH * 60 + fromM;
    let endMin = toH * 60 + toM;
    // jei pabaiga "anksčiau" už pradžią — vadinasi, kita diena (po vidurnakčio)
    if (endMin <= fromMin) endMin += 24 * 60;

    // 00:30 kitos dienos = 24*60 + 30 = 1470 min (skaičiuojant nuo pradžios dienos 00:00)
    const cutoff = 24 * 60 + 30;
    if (endMin <= cutoff) return base;

    const extraHours = Math.ceil((endMin - cutoff) / 60);
    return base + extraHours * 100;
  },

  // Darbuotojų bazė
  staffBase(guests) {
    if (guests <= 69) return 120;
    return 240; // 70+
  },

  // Darbuotojo kelionės laikas (apvalinam į viršų)
  staffTravelFee(hours) {
    if (!hours || hours <= 0) return 0;
    return Math.ceil(hours) * 5;
  },

  // Transportas pagal atstumą (į abi puses)
  transportFee(km) {
    if (!km || km <= 0) return 0;
    if (km <= 50) return 15;
    if (km <= 100) return 30;
    if (km <= 150) return 45;
    if (km <= 200) return 60;
    if (km <= 300) return 80;
    if (km <= 400) return 100;
    return 100; // virš 400 — taip pat 100 (arba kreipsies asmeniškai)
  },

  // Šampano piramidė (190€ — tiek 2026, tiek 2027)
  piramideFee(enabled) {
    return enabled ? 190 : 0;
  }
};

// --- STATE ---
let currentResult = null;

// --- DOM ---
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

// --- NAV ---
$$('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.nav-btn').forEach(b => b.classList.remove('active'));
    $$('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    $(`view-${btn.dataset.view}`).classList.add('active');
    if (btn.dataset.view === 'list') renderOrders();
  });
});

// --- Fizinis/Juridinis togglinimas ---
$$('input[name="clientType"]').forEach(r => {
  r.addEventListener('change', () => {
    const isJuridinis = r.value === 'juridinis' && r.checked;
    $('juridinisFields').classList.toggle('hidden', !isJuridinis);
    $('clientNameLabel').textContent = isJuridinis ? 'Įmonės pavadinimas' : 'Vardas';
    // Kainų blokai: fiziniam — vienas (Moka už kokteilį), juridiniam — du variantai
    $('cocktailPrices').classList.toggle('hidden', isJuridinis);
    $('juridinisPrices').classList.toggle('hidden', !isJuridinis);
  });
});

// --- Kokteilių auto skaičiavimas ---
$('guests').addEventListener('input', (e) => {
  const guests = parseInt(e.target.value) || 0;
  if (guests > 0 && !$('cocktails').dataset.manual) {
    $('cocktails').value = guests * 4;
  }
});

$('cocktails').addEventListener('input', (e) => {
  e.target.dataset.manual = '1';
});

// --- Metai automatiškai pagal renginio datą (jei 2026/2027) ---
$('eventDate').addEventListener('change', (e) => {
  const y = (e.target.value || '').slice(0, 4);
  if (y === '2026' || y === '2027') {
    $('year').value = y;
  }
});

// --- Atstumo skaičiavimas (placeholder, vėliau Google Maps) ---
$('btnCalcDistance').addEventListener('click', async () => {
  const address = $('address').value.trim();
  if (!address) {
    alert('Įvesk adresą');
    return;
  }
  // TODO: Google Maps API
  alert('Google Maps integracija dar nepridėta — kol kas įvesk atstumą ir kelionės laiką ranka.\n\nBazė: Kauno centras.');
});

// --- SKAIČIAVIMAS ---
$('btnCalc').addEventListener('click', () => {
  const data = collectFormData();
  if (!data) return;
  currentResult = calculate(data);
  renderResult(currentResult, data);
});

function collectFormData() {
  const guests = parseInt($('guests').value);
  if (!guests || guests < 1) {
    alert('Įvesk žmonių skaičių');
    return null;
  }

  const name = $('clientName').value.trim();
  if (!name) {
    alert('Įvesk kliento vardą');
    return null;
  }

  const eventDate = $('eventDate').value;
  if (!eventDate) {
    alert('Įvesk datą');
    return null;
  }

  const timeFrom = $('timeFrom').value;
  if (!timeFrom) {
    alert('Įvesk pradžios laiką');
    return null;
  }

  return {
    clientType: document.querySelector('input[name="clientType"]:checked').value,
    year: parseInt($('year').value) || 2026,
    name,
    companyCode: $('companyCode').value.trim(),
    vatCode: $('vatCode').value.trim(),
    companyAddress: $('companyAddress').value.trim(),
    phone: $('phone').value.trim(),
    email: $('email').value.trim(),
    eventDate,
    timeFrom,
    timeTo: $('timeTo').value,
    address: $('address').value.trim(),
    distanceKm: parseFloat($('distanceKm').value) || 0,
    travelHours: parseFloat($('travelHours').value) || 0,
    guests,
    cocktails: parseInt($('cocktails').value) || guests * 4,
    addPiramide: $('addPiramide').checked,
    alcPrice: parseFloat($('alcPrice').value) || 0,
    nonAlcPrice: parseFloat($('nonAlcPrice').value) || 0,
    // Juridinis: 1 var. — viena kaina (alk.=nealk.); 2 var. — alk. ir nealk. atskirai (be PVM)
    jurPrice1: parseFloat($('jurPrice1').value) || 0,
    jurAlc2: parseFloat($('jurAlc2').value) || 0,
    jurNonAlc2: parseFloat($('jurNonAlc2').value) || 0,
  };
}

function calculate(d) {
  // Bendros dalys (visiems)
  const rent = RULES.rentFee(d.timeFrom, d.timeTo, d.year);
  const ice = RULES.iceFee(d.guests);
  const staffBase = RULES.staffBase(d.guests);
  const travel = RULES.staffTravelFee(d.travelHours);
  const transport = RULES.transportFee(d.distanceKm);
  const piramide = RULES.piramideFee(d.addPiramide);

  const baseSum = rent + ice + staffBase + travel + transport;

  const result = {
    breakdown: {
      rent, ice, staffBase, travel, transport, piramide
    },
    baseSum
  };

  if (d.clientType === 'fizinis') {
    // 3 variantai
    const round2 = (n) => Math.round(n * 100) / 100; // apsauga nuo float artefaktų (pvz. 3.3 × 200)
    const cocktailPrice = RULES.cocktailPrice(d.guests, d.year);
    const cocktailsTotal = round2(cocktailPrice * d.cocktails);
    const hasPerCocktailPrices = (d.alcPrice > 0 || d.nonAlcPrice > 0);

    // SVARBU: šampano piramidė NEįskaičiuojama į kainas — rodoma atskirai pasiūlyme.
    result.fizinis = {
      cocktailPrice,
      cocktails: d.cocktails,
      cocktailsTotal,
      // 1: klientas turi savo alkoholį
      withoutAlcohol: round2(baseSum),
      // 2: mūsų alkoholis (paket'as — fiksuota kaina už kokteilį pagal žmonių sk.)
      withAlcohol: round2(baseSum + cocktailsTotal),
      // 3: moka už kokteilį (kaip juridiniam — bazė + atskira kokteilio kaina)
      perCocktail: hasPerCocktailPrices ? {
        base: round2(baseSum),
        alcPrice: d.alcPrice,
        nonAlcPrice: d.nonAlcPrice
      } : null
    };
  } else {
    // Juridinis: 2 variantai (piramidė — atskirai, neįskaičiuota)
    //  V1: pagal numatomą kiekį (konkreti suma + PVM)
    //  V2: už faktiškai suvartotus kokteilius (bazė + kaina/vnt, galutinė suma po renginio)
    result.juridinis = {
      base: baseSum,
      cocktails: d.cocktails,
      price1: d.jurPrice1,   // 1 var. — pagal numatomą kiekį (alk.=nealk.)
      alc2: d.jurAlc2,       // 2 var. — alkoholinio kaina (už faktą)
      nonAlc2: d.jurNonAlc2  // 2 var. — nealkoholinio kaina (už faktą)
    };
  }

  return result;
}

function renderResult(r, d) {
  const el = $('resultDetails');
  const br = r.breakdown;

  let html = `
    <div class="result-section">
      <h3>Detalizacija</h3>
      <div class="result-line"><span>Aparato nuoma</span><strong>${br.rent}€</strong></div>
      <div class="result-line"><span>Ledukai</span><strong>${br.ice}€</strong></div>
      <div class="result-line"><span>Darbuotojo bazė</span><strong>${br.staffBase}€</strong></div>
      <div class="result-line"><span>Kelionės laikas</span><strong>${br.travel}€</strong></div>
      <div class="result-line"><span>Transportas</span><strong>${br.transport}€</strong></div>
      ${br.piramide ? `<div class="result-line"><span>Šampano piramidė <em style="color:var(--text-muted);font-style:normal;font-size:11px;">(atskirai, neįsk. į kainą)</em></span><strong>${br.piramide}€</strong></div>` : ''}
    </div>
  `;

  if (d.clientType === 'fizinis') {
    const perCocktail = r.fizinis.perCocktail;
    html += `
      <div class="result-variants">
        <div class="variant">
          <h4>Be alkoholio</h4>
          <div class="price">${r.fizinis.withoutAlcohol}€</div>
          <p style="font-size:11px;color:var(--text-muted);margin-top:6px;">Gėrimais pasirūpinate JŪS</p>
        </div>
        <div class="variant">
          <h4>Su alkoholiu</h4>
          <div class="price">${r.fizinis.withAlcohol}€</div>
          <p style="font-size:11px;color:var(--text-muted);margin-top:6px;">${r.fizinis.cocktails} vnt × ${r.fizinis.cocktailPrice}€ = ${r.fizinis.cocktailsTotal}€<br>Gėrimais pasirūpiname MES</p>
        </div>
        ${perCocktail ? `
        <div class="variant">
          <h4>Moka už kokteilį</h4>
          <div class="price">${perCocktail.base}€ <span style="font-size:14px;color:var(--text-muted);">+ kokteiliai</span></div>
          <p style="font-size:11px;color:var(--text-muted);margin-top:6px;">Bazė: ${perCocktail.base}€<br>Alk: ${perCocktail.alcPrice}€/vnt · Nealk: ${perCocktail.nonAlcPrice}€/vnt</p>
        </div>` : `
        <div class="variant" style="border-style:dashed;opacity:0.6;">
          <h4>Moka už kokteilį</h4>
          <p style="font-size:12px;color:var(--text-muted);margin-top:6px;">Įvesk alk. / nealk. kokteilio kainas viršuje, kad būtų pateiktas šis variantas.</p>
        </div>`}
      </div>
    `;
  } else {
    const ju = r.juridinis;
    const qty = ju.cocktails || d.cocktails;
    const round2 = (n) => Math.round(n * 100) / 100;
    // 1 variantas — pagal numatomą kiekį
    const cocktailsSum = round2(ju.price1 * qty);
    const v1sub = round2(ju.base + cocktailsSum);
    const v1pvm = round2(v1sub * 0.21);
    const v1tot = round2(v1sub + v1pvm);
    // 2 variantas — bazė be PVM
    const v2pvm = round2(ju.base * 0.21);
    const v2tot = round2(ju.base * 1.21);
    html += `
      <div class="result-section">
        <h3>1 variantas — pagal numatomą kiekį (${qty} vnt.)</h3>
        <div class="result-line"><span>Mobilus baras (be PVM)</span><strong>${ju.base}€</strong></div>
        <div class="result-line"><span>Kokteiliai ${ju.price1}€ × ${qty}</span><strong>${cocktailsSum}€</strong></div>
        <div class="result-line"><span>Suma be PVM</span><strong>${v1sub}€</strong></div>
        <div class="result-line"><span>PVM 21%</span><strong>${v1pvm}€</strong></div>
        <div class="result-line"><span><strong>VISO su PVM</strong></span><strong>${v1tot}€</strong></div>
      </div>
      <div class="result-section">
        <h3>2 variantas — už suvartotus kokteilius ⭐ rekomenduojama</h3>
        <div class="result-line"><span>Mobilus baras (be PVM)</span><strong>${ju.base}€</strong></div>
        <div class="result-line"><span>Alkoholinis kokteilis</span><strong>${ju.alc2}€/vnt</strong></div>
        <div class="result-line"><span>Nealkoholinis kokteilis</span><strong>${ju.nonAlc2}€/vnt</strong></div>
        <div class="result-line"><span>Bazė + PVM 21%</span><strong>${v2tot}€</strong></div>
        <p style="font-size:11px;color:var(--text-muted);margin-top:6px;">Kainos be PVM. Galutinė suma — bazė + faktiškai suvartoti kokteiliai, pridėjus PVM 21%.</p>
      </div>
    `;
  }

  el.innerHTML = html;
  $('result').classList.remove('hidden');
  $('proposalPreviewCard').classList.add('hidden');
  previewCanvas = null;
  previewData = null;
  previewResult = null;
  $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// --- IŠSAUGOJIMAS ---
$('btnSave').addEventListener('click', () => {
  if (!currentResult) return;
  const d = collectFormData();
  if (!d) return;
  saveOrder(d, currentResult);
  alert('✓ Užsakymas išsaugotas');
});

function saveOrder(d, result) {
  const orders = JSON.parse(localStorage.getItem('orders') || '[]');
  // jei jau buvo išsaugotas šiame kontekste — atnaujinam
  const existingIdx = orders.findIndex(o => o.editId === window.currentEditId);
  const order = {
    id: window.currentEditId || Date.now(),
    editId: window.currentEditId || Date.now(),
    ...d,
    result,
    createdAt: new Date().toISOString()
  };
  if (existingIdx >= 0) orders[existingIdx] = order;
  else orders.unshift(order);
  localStorage.setItem('orders', JSON.stringify(orders));
  window.currentEditId = order.editId;
}

// --- PASIŪLYMO PERŽIŪRA + PDF ---
let previewCanvas = null;
let previewData = null;
let previewResult = null;

// Pasiūlymo HTML įstatomas tiesiai į preview konteinerį, matomas vartotojui
async function renderProposalHTML(d, result) {
  const html = buildProposalHTML(d, result);
  const previewEl = $('proposalPreview');
  previewEl.innerHTML = html;
  // Palaukiam, kol paveikslėliai užsikrauna
  const images = previewEl.querySelectorAll('img');
  await Promise.all(Array.from(images).map(img => {
    if (img.complete && img.naturalHeight) return Promise.resolve();
    return new Promise(resolve => {
      img.onload = resolve;
      img.onerror = resolve;
      setTimeout(resolve, 3000);
    });
  }));
  // Palaukiam layout/reflow ir sumažinam pasiūlymą, kad tilptų į puslapio plotį
  await new Promise(r => setTimeout(r, 100));
  fitProposalToContainer();
  // Backup — pakartojam dar kartą po short delay (kartais pirmas iteration nepavykse)
  setTimeout(() => fitProposalToContainer(), 300);
}

function fitProposalToContainer() {
  const previewEl = $('proposalPreview');
  const target = previewEl.querySelector('.pdf-page');
  if (!target) return;
  // Atstatom į originalų dydį prieš matavimą
  target.style.transform = '';
  target.style.transformOrigin = 'top left';
  const naturalWidth = target.offsetWidth;
  const naturalHeight = target.offsetHeight;
  const containerWidth = previewEl.clientWidth - 16;
  if (naturalWidth > containerWidth) {
    const scale = containerWidth / naturalWidth;
    target.style.transform = `scale(${scale})`;
    previewEl.style.height = `${naturalHeight * scale + 8}px`;
  } else {
    previewEl.style.height = `${naturalHeight + 8}px`;
  }
}

async function captureProposalCanvas() {
  if (!previewData || !previewResult) throw new Error('Nėra pasiūlymo duomenų');
  // Sukurkim laikiną off-screen konteinerį su pilnu A4 dydžiu
  const tempContainer = document.createElement('div');
  tempContainer.style.cssText = 'position:absolute;left:0;top:0;width:210mm;background:#ffffff;z-index:-1;';
  // Pridedam į body, bet už matomos zonos (zindex -1 ir už scroll)
  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'position:fixed;left:0;top:100vh;width:210mm;pointer-events:none;';
  wrapper.appendChild(tempContainer);
  document.body.appendChild(wrapper);
  try {
    tempContainer.innerHTML = buildProposalHTML(previewData, previewResult);
    // Laukiam, kol images užsikrauna
    const images = tempContainer.querySelectorAll('img');
    await Promise.all(Array.from(images).map(img => {
      if (img.complete && img.naturalHeight) return Promise.resolve();
      return new Promise(resolve => {
        img.onload = resolve;
        img.onerror = resolve;
        setTimeout(resolve, 3000);
      });
    }));
    await new Promise(r => setTimeout(r, 100));
    const target = tempContainer.querySelector('.pdf-page');
    if (!target) throw new Error('Nepavyko sugeneruoti pasiūlymo');
    const canvas = await html2pdf().set({
      html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, allowTaint: true }
    }).from(target).toCanvas().get('canvas');
    return cropCanvasToContent(canvas);
  } finally {
    document.body.removeChild(wrapper);
  }
}

// Suranda, kur baigiasi turinys (paskutinė ne-balta eilutė) ir apkerpa
function cropCanvasToContent(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  let lastContentRow = 0;
  // Skenuojam iš apačios į viršų — rasti paskutinę eilutę, kur yra ne-baltos spalvos
  for (let y = h - 1; y >= 0; y--) {
    let hasContent = false;
    for (let x = 0; x < w; x += 5) { // šokliojam, kad būtų greičiau
      const idx = (y * w + x) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      // Jei pikselis nėra beveik baltas — tai turinys
      if (r < 240 || g < 240 || b < 240) {
        hasContent = true;
        break;
      }
    }
    if (hasContent) {
      lastContentRow = y;
      break;
    }
  }
  // Pridedam nedidelį atstumą po turiniu (~30px)
  const newHeight = Math.min(h, lastContentRow + 60);
  if (newHeight >= h - 20) return canvas; // beveik visa eilutė pilna — nereikia kropinti
  // Sukurkim naują kanvą su apkirptu turiniu
  const cropped = document.createElement('canvas');
  cropped.width = w;
  cropped.height = newHeight;
  const cctx = cropped.getContext('2d');
  cctx.fillStyle = '#ffffff';
  cctx.fillRect(0, 0, w, newHeight);
  cctx.drawImage(canvas, 0, 0, w, newHeight, 0, 0, w, newHeight);
  return cropped;
}

async function showProposalPreview(d, result) {
  const previewEl = $('proposalPreview');
  previewEl.innerHTML = '<div class="proposal-preview-loading">⏳ Generuojama peržiūra...</div>';
  previewEl.style.height = 'auto';
  $('proposalPreviewCard').classList.remove('hidden');
  $('proposalPreviewCard').scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Įsimenam duomenis, kad atsisiuntimo mygtukai veiktų
  previewData = d;
  previewResult = result;

  // Peržiūra = tikras serverio sugeneruotas paveikslėlis (toks pat kaip atsisiųstas).
  // Patikima ir WYSIWYG — ką matai, tą ir gauni.
  try {
    const today = new Date().toISOString().split('T')[0];
    const validUntil = addDays(today, 30);
    const payload = { ...d, result, today, validUntil };
    const response = await fetch('/api/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(`Serveris grąžino ${response.status}`);
    const blob = await response.blob();
    if (!blob || blob.size < 1000) throw new Error('Tuščias atsakymas iš serverio');
    const url = URL.createObjectURL(blob);
    previewEl.innerHTML = `<img src="${url}" alt="Pasiūlymas" style="width:100%;height:auto;display:block;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,0.3);">`;
  } catch (err) {
    // Serveris nepasiekiamas — krentam į naršyklės generavimą (atsarginis variantas)
    console.warn('Serveris nepasiekiamas, naudojam naršyklės peržiūrą:', err.message);
    try {
      await renderProposalHTML(d, result);
    } catch (err2) {
      console.error(err2);
      previewEl.innerHTML = `<div class="proposal-preview-loading" style="color:var(--danger)">⚠️ Klaida: ${err2.message}</div>`;
    }
  }
}

async function downloadPdf(d, result) {
  // Siunčiam duomenis į Python serverį, kuris generuoja PDF per Chrome headless
  // (tas pats, kas darė pradinį "fantastišką" PDF)
  const today = new Date().toISOString().split('T')[0];
  const validUntil = addDays(today, 14);

  const payload = { ...d, result, today, validUntil };

  try {
    const response = await fetch('/api/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({error: 'Serverio klaida'}));
      throw new Error(err.error || `Serveris grąžino ${response.status}`);
    }

    const blob = await response.blob();
    const filename = `Pasiulymas-${(d.name || 'klientas').replace(/\s+/g, '_')}-${d.eventDate || ''}.pdf`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    // Jei serveris neveikia (paleistas tik 'python3 -m http.server'),
    // grįžtam į kliento generavimą per html2pdf
    console.warn('Serveris nepasiekiamas, naudojam kliento generavimą:', err.message);
    const canvas = await captureProposalCanvas();
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const PDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!PDF) throw new Error('Nei serveris, nei jsPDF nepasiekiamas. Paleisk: python3 server.py');
    const pdf = new PDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const pageWidth = 210;
    const imgHeightMm = (canvas.height / canvas.width) * pageWidth;
    pdf.addImage(imgData, 'JPEG', 0, 0, pageWidth, Math.min(imgHeightMm, 297));
    const filename = `Pasiulymas-${(d.name || 'klientas').replace(/\s+/g, '_')}-${d.eventDate || ''}.pdf`;
    pdf.save(filename);
  }
}

$('btnShowPreview').addEventListener('click', async () => {
  if (!currentResult) { alert('Pirma paskaičiuok kainą'); return; }
  const d = collectFormData();
  if (!d) return;
  saveOrder(d, currentResult);
  const btn = $('btnShowPreview');
  const o = btn.textContent;
  btn.textContent = '⏳ Generuojama...';
  btn.disabled = true;
  try {
    await showProposalPreview(d, currentResult);
  } finally {
    btn.textContent = o;
    btn.disabled = false;
  }
});

$('btnDownloadPdf').addEventListener('click', async () => {
  if (!previewData || !previewResult) {
    alert('Pirma sugeneruok peržiūrą');
    return;
  }
  const btn = $('btnDownloadPdf');
  const o = btn.textContent;
  btn.textContent = '⏳ Atsisiunčiama...';
  btn.disabled = true;
  try {
    await downloadPdf(previewData, previewResult);
  } catch (err) {
    alert('PDF klaida: ' + err.message);
  } finally {
    btn.textContent = o;
    btn.disabled = false;
  }
});

// --- PAVEIKSLĖLIO ATSISIUNTIMAS (JPG) ---
async function downloadImage(d, result) {
  // Naudojam server-side generavimą per Chrome — veikia visur (telefone, kompe)
  const today = new Date().toISOString().split('T')[0];
  const validUntil = addDays(today, 30);
  const payload = { ...d, result, today, validUntil };

  try {
    const response = await fetch('/api/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({error: 'Serverio klaida'}));
      throw new Error(err.error || `Serveris grąžino ${response.status}`);
    }
    const blob = await response.blob();
    const filename = `Pasiulymas-${(d.name || 'klientas').replace(/\s+/g, '_')}-${d.eventDate || ''}.png`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    // Fallback į kliento generavimą per html2canvas (jei serveris neveikia)
    console.warn('Serveris nepasiekiamas, naudojam naršyklės generavimą:', err.message);
    const canvas = await captureProposalCanvas();
    fitProposalToContainer();
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Pasiulymas-${(d.name || 'klientas').replace(/\s+/g, '_')}-${d.eventDate || ''}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      }, 'image/jpeg', 0.95);
    });
  }
}

$('btnDownloadImg').addEventListener('click', async () => {
  if (!previewData || !previewResult) {
    alert('Pirma sugeneruok peržiūrą');
    return;
  }
  const btn = $('btnDownloadImg');
  const o = btn.textContent;
  btn.textContent = '⏳ Atsisiunčiama...';
  btn.disabled = true;
  try {
    await downloadImage(previewData, previewResult);
  } catch (err) {
    alert('Paveikslėlio klaida: ' + err.message);
  } finally {
    btn.textContent = o;
    btn.disabled = false;
  }
});

// --- CANVA ATIDARYMAS ---
$('btnOpenCanva').addEventListener('click', () => {
  // Atidaro Canva pasiūlymo šabloną — tu redaguoji su kliento info
  const url = 'https://canva.link/wa7t4gfb5r6iwct';
  if (currentResult) {
    // Sukopijuojam į clipboardą duomenis, kad būtų lengva įklijuoti Canvoje
    const d = collectFormData();
    if (d && currentResult.fizinis) {
      const text = `Klientas: ${d.name}
Data: ${d.eventDate}
Laikas: ${d.timeFrom}${d.timeTo ? ' - ' + d.timeTo : ' - 00:30'}
Vieta: ${d.address}
Svečiai: ${d.guests} asmenų
Kokteilių: ${d.cocktails}
Be alkoholio: ${currentResult.fizinis.withoutAlcohol}€
Su alkoholiu: ${currentResult.fizinis.withAlcohol}€${d.addPiramide ? '\nŠampano piramidė: +190€' : ''}`;
      navigator.clipboard?.writeText(text).catch(() => {});
      alert('Duomenys nukopijuoti į iškarpinę. Atidarom Canva — gali įklijuoti.');
    } else if (d && currentResult.juridinis) {
      const text = `Įmonė: ${d.name}
Įmonės kodas: ${d.companyCode}
PVM kodas: ${d.vatCode}
Data: ${d.eventDate}
Laikas: ${d.timeFrom}${d.timeTo ? ' - ' + d.timeTo : ' - 00:30'}
Vieta: ${d.address}
Svečiai: ${d.guests} asmenų
Bazinė kaina: ${currentResult.juridinis.base}€
Alk. kokteilis: ${d.alcPrice}€/vnt × ${d.cocktails}
Nealk. kokteilis: ${d.nonAlcPrice}€/vnt × ${d.cocktails}`;
      navigator.clipboard?.writeText(text).catch(() => {});
      alert('Duomenys nukopijuoti į iškarpinę. Atidarom Canva — gali įklijuoti.');
    }
  }
  window.open(url, '_blank');
});

// --- NAUJAS UŽSAKYMAS ---
$('btnNewOrder').addEventListener('click', () => {
  if (!confirm('Pradėti naują užsakymą? Esami duomenys bus išvalyti.')) return;
  $('order-form').reset();
  $('result').classList.add('hidden');
  $('proposalPreviewCard').classList.add('hidden');
  $('uploadPreview').classList.add('hidden');
  $('cocktails').dataset.manual = '';
  window.currentEditId = null;
  currentResult = null;
  previewCanvas = null;
  previewData = null;
  previewResult = null;
  const today = new Date().toISOString().split('T')[0];
  $('eventDate').min = today;
});

// --- PROPOSAL HTML BUILDER ---
function fmtDate(iso) {
  return iso || '____-__-__';
}
function fmtTimeRange(from, to) {
  if (!from) return '—';
  if (!to) return `Nuo ${from} iki 00:30`;
  return `${from} — ${to}`;
}
function escapeHTML(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}
function addDays(iso, days) {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function buildProposalHTML(d, r) {
  const today = new Date().toISOString().split('T')[0];
  const validUntil = addDays(today, 14);
  if (d.clientType === 'fizinis') return buildFizinisHTML(d, r, today, validUntil);
  return buildJuridinisHTML(d, r, today, validUntil);
}

const STYLE = `
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .pdf-page {
    width: 210mm;
    min-height: 297mm;
    padding: 18mm 14mm;
    background: #ffffff;
    color: #000000;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    position: relative;
    overflow: hidden;
  }
  .pdf-logo-img { height: 60px; width: auto; max-width: 280px; object-fit: contain; display: block; }
  .pdf-header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 16px; border-bottom: 3px solid #c9941a; margin-bottom: 22px; }
  .pdf-logo { display: flex; align-items: center; gap: 12px; }
  .pdf-logo-icon { font-size: 30px; color: #000000; }
  .pdf-logo-text { font-size: 22px; font-weight: 800; color: #000000; letter-spacing: 1px; }
  .pdf-logo-sub { font-size: 11px; color: #444; letter-spacing: 3px; margin-top: 3px; font-weight: 600; }
  .pdf-doc-type { font-size: 12px; color: #444; letter-spacing: 2px; text-align: right; font-weight: 700; }
  .pdf-doc-date { font-size: 16px; color: #000000; margin-top: 4px; text-align: right; font-weight: 800; }
  .pdf-client { margin-bottom: 20px; }
  .pdf-label-tag { font-size: 11px; color: #444; letter-spacing: 2px; margin-bottom: 6px; font-weight: 700; }
  .pdf-client-name { font-size: 34px; font-weight: 700; color: #000000; line-height: 1.1; }
  .pdf-client-meta { font-size: 13px; color: #333; margin-top: 6px; font-weight: 500; }
  .pdf-event { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 16px 0; border-top: 2px solid #c9941a; border-bottom: 2px solid #c9941a; margin-bottom: 20px; }
  .pdf-event-label { font-size: 11px; color: #444; letter-spacing: 1.5px; margin-bottom: 6px; font-weight: 700; }
  .pdf-event-value { font-size: 15px; font-weight: 700; line-height: 1.3; color: #000000; }
  .pdf-variants { display: grid; gap: 12px; margin-bottom: 16px; }
  .pdf-variants.cols-2 { grid-template-columns: 1fr 1fr; }
  .pdf-variants.cols-3 { grid-template-columns: 1fr 1fr 1fr; }
  .pdf-variant { background: #f5f5f5; border: 2px solid #cccccc; border-radius: 10px; padding: 18px 14px; position: relative; }
  .pdf-variant.featured { border: 3px solid #c9941a; background: #fff8e7; }
  .pdf-variant.featured::after { content: 'REKOMENDUOJAMA'; position: absolute; top: 10px; right: 10px; font-size: 9px; letter-spacing: 1px; padding: 4px 9px; background: #c9941a; color: #ffffff; border-radius: 12px; font-weight: 800; }
  .pdf-variant-title { font-size: 13px; color: #c9941a; letter-spacing: 1.5px; line-height: 1.3; min-height: 36px; display: flex; align-items: flex-start; margin-bottom: 10px; font-weight: 800; }
  .pdf-variant-price { font-size: 40px; font-weight: 800; color: #000000; line-height: 1; margin-bottom: 12px; }
  .pdf-variant-price .currency { font-size: 1em; color: #c9941a; }
  .pdf-variant-price-sub { font-size: 11px; color: #333; margin-bottom: 10px; font-weight: 500; }
  .pdf-variant-included { font-size: 11px; color: #444; letter-spacing: 1px; margin-bottom: 8px; font-weight: 800; }
  .pdf-variant ul { list-style: none; margin-bottom: 10px; }
  .pdf-variant li { padding: 3px 0; font-size: 13px; color: #000000; line-height: 1.4; font-weight: 500; }
  .pdf-variant li::before { content: '✓  '; color: #c9941a; font-weight: 800; }
  .pdf-variant-note { font-size: 11px; color: #333; font-style: italic; padding-top: 8px; border-top: 1px solid #cccccc; font-weight: 600; }
  .pdf-piramide { background: #fff8e7; border: 2px solid #c9941a; border-radius: 10px; padding: 14px 18px; margin-bottom: 16px; display: grid; grid-template-columns: 1fr auto; gap: 14px; align-items: center; }
  .pdf-piramide-title { font-size: 15px; color: #000000; font-weight: 800; margin-bottom: 4px; }
  .pdf-piramide-desc { font-size: 12px; color: #333; line-height: 1.4; font-weight: 500; }
  .pdf-piramide-price { font-size: 30px; font-weight: 800; color: #c9941a; }
  .pdf-footer { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; padding-top: 16px; border-top: 3px solid #c9941a; margin-top: 20px; }
  .pdf-footer h4 { font-size: 12px; color: #444; letter-spacing: 1.5px; margin-bottom: 10px; font-weight: 800; }
  .pdf-contact { font-size: 14px; color: #000000; margin-bottom: 4px; font-weight: 500; }
  .pdf-contact strong { color: #c9941a; font-weight: 800; }
  .pdf-terms p { font-size: 12px; color: #333; margin-bottom: 4px; font-weight: 500; }
  .pdf-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .pdf-table th { text-align: left; padding: 10px 0; font-size: 11px; color: #444; letter-spacing: 1.5px; border-bottom: 3px solid #c9941a; font-weight: 800; }
  .pdf-table th.right, .pdf-table td.right { text-align: right; }
  .pdf-table td { padding: 12px 0; font-size: 14px; border-bottom: 1px solid #cccccc; color: #000000; font-weight: 500; }
  .pdf-table .price-cell { font-weight: 800; color: #000000; }
  .pdf-table .sub { font-size: 11px; color: #333; display: block; margin-top: 3px; font-weight: 500; }
  .pdf-sums { font-size: 14px; color: #333; margin-bottom: 10px; font-weight: 500; }
  .pdf-sums-row { display: flex; justify-content: space-between; padding: 6px 0; }
  .pdf-sums-row span:last-child { color: #000000; font-weight: 700; }
  .pdf-total { display: flex; justify-content: space-between; align-items: baseline; padding: 16px 0 8px; border-top: 3px solid #c9941a; margin-top: 8px; }
  .pdf-total-label { font-size: 14px; color: #444; letter-spacing: 1px; font-weight: 700; }
  .pdf-total-amount { font-size: 36px; font-weight: 800; color: #c9941a; }
  .pdf-note { font-size: 11px; color: #333; margin-top: 8px; padding: 10px 12px; background: #f5f5f5; border-left: 4px solid #c9941a; line-height: 1.5; border-radius: 4px; font-weight: 500; }
</style>`;

function buildFizinisHTML(d, r, today, validUntil) {
  const piramide = d.addPiramide ? `
    <div class="pdf-piramide">
      <div>
        <div class="pdf-piramide-title">🥂 ŠAMPANO PIRAMIDĖ</div>
        <div class="pdf-piramide-desc">LED piramidės stalas · Šampano taurės · Sausas ledas · Taurių dekoras<br><em>Šampanas į kainą neskaičiuotas</em></div>
      </div>
      <div class="pdf-piramide-price">+190€</div>
    </div>` : '';

  const hasPerCocktail = !!r.fizinis.perCocktail;
  const variantsClass = hasPerCocktail ? 'cols-3' : 'cols-2';
  const perCocktailCard = hasPerCocktail ? `
    <div class="pdf-variant">
      <div class="pdf-variant-title">MOKA UŽ KOKTEILĮ</div>
      <div class="pdf-variant-price">${r.fizinis.perCocktail.base}<span class="currency">€</span></div>
      <div class="pdf-variant-price-sub">+ kokteiliai pagal kiekį</div>
      <div class="pdf-variant-included">KAINA SKAIČIUOTA:</div>
      <ul>
        <li>Mobilus baras</li>
        <li>Įvairios stiklinės</li>
        <li>1 baro darbuotojas</li>
        <li>Kuro išlaidos</li>
        <li>Ledukai, vaisiai</li>
        <li>Alk. kokteilis: ${r.fizinis.perCocktail.alcPrice}€/vnt.</li>
        <li>Nealk. kokteilis: ${r.fizinis.perCocktail.nonAlcPrice}€/vnt.</li>
      </ul>
      <div class="pdf-variant-note">Mokate pagal faktinį kokteilių kiekį</div>
    </div>` : '';

  return `${STYLE}
<div class="pdf-page">
  <div class="pdf-header">
    <div class="pdf-logo">
      ${LOGO_DARK_DATA_URL
        ? `<img src="${LOGO_DARK_DATA_URL}" alt="" class="pdf-logo-img"><div><div class="pdf-logo-sub" style="margin-top:0">MOBILUS BARAS</div></div>`
        : `<span class="pdf-logo-icon">🍸</span><div><div class="pdf-logo-text">KOKTEILIŲ STOTELĖ</div><div class="pdf-logo-sub">MOBILUS BARAS</div></div>`}
    </div>
    <div>
      <div class="pdf-doc-type">PASIŪLYMAS</div>
      <div class="pdf-doc-date">${fmtDate(today)}</div>
    </div>
  </div>

  <div class="pdf-client">
    <div class="pdf-label-tag">PARENGTA</div>
    <div class="pdf-client-name">${escapeHTML(d.name)}</div>
  </div>

  <div class="pdf-event">
    <div><div class="pdf-event-label">DATA</div><div class="pdf-event-value">${fmtDate(d.eventDate)}</div></div>
    <div><div class="pdf-event-label">LAIKAS</div><div class="pdf-event-value">${fmtTimeRange(d.timeFrom, d.timeTo)}</div></div>
    <div><div class="pdf-event-label">VIETA</div><div class="pdf-event-value">${escapeHTML(d.address || '—')}</div></div>
    <div><div class="pdf-event-label">SVEČIAI</div><div class="pdf-event-value">${d.guests} asmenų</div></div>
  </div>

  <div class="pdf-variants ${variantsClass}">
    <div class="pdf-variant">
      <div class="pdf-variant-title">BE ALKOHOLIO</div>
      <div class="pdf-variant-price">${r.fizinis.withoutAlcohol}<span class="currency">€</span></div>
      <div class="pdf-variant-included">KAINA SKAIČIUOTA:</div>
      <ul>
        <li>Mobilus baras</li>
        <li>Įvairios stiklinės</li>
        <li>1 baro darbuotojas</li>
        <li>Kuro išlaidos</li>
        <li>Ledukai</li>
        <li>Visa renginio trukmė</li>
      </ul>
      <div class="pdf-variant-note">Gėrimais pasirūpinate JŪS</div>
    </div>
    <div class="pdf-variant featured">
      <div class="pdf-variant-title">SU ALKOHOLIU</div>
      <div class="pdf-variant-price">${r.fizinis.withAlcohol}<span class="currency">€</span></div>
      <div class="pdf-variant-included">KAINA SKAIČIUOTA:</div>
      <ul>
        <li>Mobilus baras</li>
        <li>Įvairios stiklinės</li>
        <li>1 baro darbuotojas</li>
        <li>Kuro išlaidos</li>
        <li>Ledukai, vaisiai</li>
        <li>${d.cocktails} vnt. kokteilių</li>
        <li>Visa renginio trukmė</li>
      </ul>
      <div class="pdf-variant-note">Gėrimais pasirūpiname MES</div>
    </div>
    ${perCocktailCard}
  </div>

  ${piramide}

  <div class="pdf-footer">
    <div>
      <h4>KONTAKTAI</h4>
      <div class="pdf-contact"><strong>Neringa</strong> +370 603 49813</div>
      <div class="pdf-contact"><strong>Tadas</strong> +370 689 76643</div>
      <div class="pdf-contact">info@kokteiliustotele.lt</div>
    </div>
    <div class="pdf-terms">
      <h4>SĄLYGOS</h4>
      <p>Pasiūlymas galioja iki ${validUntil}</p>
      <p>Papildoma baro nuoma — 100 €/val.</p>
      <p>Rezervacijos avansas — 30%</p>
      <p>Apmokėjimas — pavedimu arba grynais</p>
    </div>
  </div>
</div>`;
}

function buildJuridinisHTML(d, r, today, validUntil) {
  const ju = r.juridinis;
  const qty = ju.cocktails || d.cocktails;
  const round2 = (n) => Math.round(n * 100) / 100;
  const money = (n) => { const v = round2(n); return (v === Math.trunc(v)) ? String(v) : v.toFixed(2); };

  // 1 variantas — pagal numatomą kiekį (be PVM kortelėse, PVM — pabaigoje)
  const cocktailsSum = round2((ju.price1 || 0) * qty);
  const v1sub = round2(ju.base + cocktailsSum);
  const v1pvm = round2(v1sub * 0.21);
  const v1tot = round2(v1sub + v1pvm);
  // 2 variantas — bazė + PVM, kokteiliai pagal faktą (alk. ir nealk. atskirai)
  const alc2 = ju.alc2 || 0;
  const nonAlc2 = ju.nonAlc2 || 0;
  const v2pvm = round2(ju.base * 0.21);
  const v2tot = round2(ju.base + v2pvm);

  const piramide = d.addPiramide ? `
    <div class="pdf-piramide">
      <div>
        <div class="pdf-piramide-title">🥂 ŠAMPANO PIRAMIDĖ — PAPILDOMA PASLAUGA</div>
        <div class="pdf-piramide-desc">LED piramidės stalas · Šampano taurės · Sausas ledas · Taurių dekoras<br><em>Atskira paslauga — neįskaičiuota į aukščiau nurodytas kainas.</em></div>
      </div>
      <div style="text-align:right;"><div class="pdf-piramide-price">+190€</div><div style="font-size:11px;color:var(--text-muted);font-weight:600;">+ PVM 21%</div></div>
    </div>` : '';

  const meta = [];
  if (d.companyCode) meta.push(`Įmonės kodas: ${escapeHTML(d.companyCode)}`);
  if (d.vatCode) meta.push(`PVM kodas: ${escapeHTML(d.vatCode)}`);
  if (d.companyAddress) meta.push(escapeHTML(d.companyAddress));

  return `${STYLE}
<div class="pdf-page">
  <div class="pdf-header">
    <div class="pdf-logo">
      ${LOGO_DARK_DATA_URL
        ? `<img src="${LOGO_DARK_DATA_URL}" alt="" class="pdf-logo-img"><div><div class="pdf-logo-sub" style="margin-top:0">MOBILUS BARAS</div></div>`
        : `<span class="pdf-logo-icon">🍸</span><div><div class="pdf-logo-text">KOKTEILIŲ STOTELĖ</div><div class="pdf-logo-sub">MOBILUS BARAS</div></div>`}
    </div>
    <div>
      <div class="pdf-doc-type">KOMERCINIS PASIŪLYMAS</div>
      <div class="pdf-doc-date">${fmtDate(today)}</div>
    </div>
  </div>

  <div class="pdf-client">
    <div class="pdf-label-tag">UŽSAKOVAS</div>
    <div class="pdf-client-name">${escapeHTML(d.name)}</div>
    ${meta.length ? `<div class="pdf-client-meta">${meta.join(' · ')}</div>` : ''}
  </div>

  <div class="pdf-event">
    <div><div class="pdf-event-label">DATA</div><div class="pdf-event-value">${fmtDate(d.eventDate)}</div></div>
    <div><div class="pdf-event-label">LAIKAS</div><div class="pdf-event-value">${fmtTimeRange(d.timeFrom, d.timeTo)}</div></div>
    <div><div class="pdf-event-label">VIETA</div><div class="pdf-event-value">${escapeHTML(d.address || '—')}</div></div>
    <div><div class="pdf-event-label">SVEČIAI</div><div class="pdf-event-value">${d.guests} asmenų</div></div>
  </div>

  <div class="pdf-variants cols-2">
    <div class="pdf-variant">
      <div class="pdf-variant-title">1 VARIANTAS — PAGAL NUMATOMĄ KIEKĮ</div>
      <div class="pdf-variant-price">${money(v1sub)}<span class="currency">€</span></div>
      <div class="pdf-variant-price-sub">bendra kaina be PVM · ${qty} vnt. kokteilių</div>
      <div class="pdf-variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
      <ul>
        <li>Elegantiškas mobilus baras</li>
        <li>Įvairios stiklinės</li>
        <li>Profesionalus aptarnavimas</li>
        <li>Kuro išlaidos</li>
        <li>Ledukai, vaisiai</li>
        <li>Sirupai</li>
        <li>${qty} vnt. kokteilių</li>
      </ul>
      <div style="font-size:11px;color:#555;border-top:1px solid #ccc;padding-top:6px;">Suma be PVM: ${money(v1sub)}€ · PVM 21%: ${money(v1pvm)}€</div>
      <div style="font-size:18px;color:#c9941a;font-weight:800;margin:2px 0 6px;">VISO SU PVM ${money(v1tot)}€</div>
      <div class="pdf-variant-note">Fiksuota suma pagal numatomą kokteilių kiekį</div>
    </div>
    <div class="pdf-variant featured">
      <div class="pdf-variant-title">2 VARIANTAS — UŽ FAKTIŠKAI SUVARTOTUS KOKTEILIUS</div>
      <div class="pdf-variant-price">${money(ju.base)}<span class="currency">€</span></div>
      <div class="pdf-variant-price-sub">bazė be PVM + kokteiliai pagal faktą</div>
      <div class="pdf-variant-included">Į KAINĄ ĮSKAIČIUOTA:</div>
      <ul>
        <li>Elegantiškas mobilus baras</li>
        <li>Įvairios stiklinės</li>
        <li>Profesionalus aptarnavimas</li>
        <li>Kuro išlaidos</li>
        <li>Ledukai, vaisiai</li>
        <li>Sirupai</li>
      </ul>
      <div style="font-size:11px;color:#c9941a;letter-spacing:1px;font-weight:800;margin:8px 0 4px;">KOKTEILIO KAINA (be PVM):</div>
      <ul>
        <li>Alkoholinis: <strong>${money(alc2)}€ / vnt.</strong></li>
        <li>Nealkoholinis: <strong>${money(nonAlc2)}€ / vnt.</strong></li>
      </ul>
      <div class="pdf-variant-note">Mokate pagal faktinį suvartotų kokteilių kiekį · kainos be PVM (+PVM 21%). Galutinė suma po renginio.</div>
    </div>
  </div>

  ${piramide}

  <div class="pdf-footer">
    <div>
      <h4>KONTAKTAI</h4>
      <div class="pdf-contact"><strong>Neringa</strong> +370 603 49813</div>
      <div class="pdf-contact"><strong>Tadas</strong> +370 689 76643</div>
      <div class="pdf-contact">info@kokteiliustotele.lt</div>
    </div>
    <div class="pdf-terms">
      <h4>SĄLYGOS</h4>
      <p>Pasiūlymas galioja iki ${validUntil}</p>
      <p>Papildoma baro nuoma — 100 €/val.</p>
      <p>Apmokėjimo terminas: 14 d. nuo SF dienos</p>
      <p>Pavedimu pagal SF</p>
    </div>
  </div>
</div>`;
}

// --- UŽSAKYMŲ SĄRAŠAS ---
function renderOrders() {
  const orders = JSON.parse(localStorage.getItem('orders') || '[]');
  const el = $('ordersList');

  if (orders.length === 0) {
    el.innerHTML = '<p class="empty">Užsakymų dar nėra.</p>';
    return;
  }

  el.innerHTML = orders.map(o => {
    let priceLine = '';
    if (o.clientType === 'fizinis' && o.result.fizinis) {
      priceLine = `Be alko: ${o.result.fizinis.withoutAlcohol}€ · Su alko: ${o.result.fizinis.withAlcohol}€`;
    } else if (o.result.juridinis) {
      priceLine = `Bazė: ${o.result.juridinis.base}€ + kokteiliai`;
    }
    const typeBadge = o.clientType === 'juridinis' ? '🏢' : '👤';
    return `
      <div class="order-item" data-id="${o.id}">
        <div class="order-head">
          <div class="name">${typeBadge} ${escapeHtml(o.name)}</div>
          <button class="order-del" data-del="${o.id}" title="Ištrinti">×</button>
        </div>
        <div class="meta">${o.eventDate || '—'} · ${o.timeFrom || '—'}${o.timeTo ? '–' + o.timeTo : ''} · ${o.guests || 0} žm.</div>
        <div class="meta">${escapeHtml(o.address || '')}</div>
        <div class="price">${priceLine}</div>
        <div class="order-actions">
          <button class="btn-small" data-open="${o.id}">📂 Atidaryti</button>
          <button class="btn-small" data-pdf="${o.id}">📄 PDF</button>
        </div>
      </div>
    `;
  }).join('');

  // Atidaryti
  el.querySelectorAll('[data-open]').forEach(btn => {
    btn.addEventListener('click', (e) => openOrder(parseInt(e.target.dataset.open)));
  });
  // Trinti
  el.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!confirm('Ištrinti šį užsakymą?')) return;
      deleteOrder(parseInt(e.target.dataset.del));
    });
  });
  // PDF iš sąrašo
  el.querySelectorAll('[data-pdf]').forEach(btn => {
    btn.addEventListener('click', (e) => generatePdfForOrder(parseInt(e.target.dataset.pdf)));
  });
}

function deleteOrder(id) {
  let orders = JSON.parse(localStorage.getItem('orders') || '[]');
  orders = orders.filter(o => o.id !== id);
  localStorage.setItem('orders', JSON.stringify(orders));
  renderOrders();
}

function openOrder(id) {
  const orders = JSON.parse(localStorage.getItem('orders') || '[]');
  const o = orders.find(x => x.id === id);
  if (!o) return;

  // Įjungiam fizinis/juridinis
  document.querySelector(`input[name="clientType"][value="${o.clientType}"]`).checked = true;
  document.querySelector(`input[name="clientType"][value="${o.clientType}"]`).dispatchEvent(new Event('change'));

  $('year').value = String(o.year || (o.eventDate || '').slice(0, 4) || '2026');
  $('clientName').value = o.name || '';
  $('companyCode').value = o.companyCode || '';
  $('vatCode').value = o.vatCode || '';
  $('companyAddress').value = o.companyAddress || '';
  $('phone').value = o.phone || '';
  $('email').value = o.email || '';
  $('eventDate').value = o.eventDate || '';
  $('timeFrom').value = o.timeFrom || '';
  $('timeTo').value = o.timeTo || '';
  $('address').value = o.address || '';
  $('distanceKm').value = o.distanceKm || '';
  $('travelHours').value = o.travelHours || '';
  $('guests').value = o.guests || '';
  $('cocktails').value = o.cocktails || '';
  $('cocktails').dataset.manual = '1';
  $('addPiramide').checked = !!o.addPiramide;
  $('alcPrice').value = o.alcPrice || '';
  $('nonAlcPrice').value = o.nonAlcPrice || '';
  $('jurPrice1').value = o.jurPrice1 || '';
  $('jurAlc2').value = o.jurAlc2 || '';
  $('jurNonAlc2').value = o.jurNonAlc2 || '';

  window.currentEditId = o.editId || o.id;
  currentResult = o.result;
  renderResult(o.result, o);

  // Pereinam į Naujas tabą
  $$('.nav-btn').forEach(b => b.classList.remove('active'));
  $$('.view').forEach(v => v.classList.remove('active'));
  document.querySelector('.nav-btn[data-view="new"]').classList.add('active');
  $('view-new').classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function generatePdfForOrder(id) {
  const orders = JSON.parse(localStorage.getItem('orders') || '[]');
  const o = orders.find(x => x.id === id);
  if (!o) return;
  try {
    await downloadPdf(o, o.result);
  } catch (err) {
    alert('PDF generavimo klaida: ' + err.message);
  }
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
}

// === NUOTRAUKOS NUSKAITYMAS (OCR) ===

const MONTHS_LT = {
  'sausio': '01', 'vasario': '02', 'kovo': '03', 'balandžio': '04', 'balandzio': '04',
  'gegužės': '05', 'geguzes': '05', 'birželio': '06', 'birzelio': '06',
  'liepos': '07', 'rugpjūčio': '08', 'rugpjucio': '08',
  'rugsėjo': '09', 'rugsejo': '09', 'spalio': '10',
  'lapkričio': '11', 'lapkricio': '11', 'gruodžio': '12', 'gruodzio': '12'
};

function parseOcrText(text) {
  const result = {};
  const t = text.replace(/\s+/g, ' ').trim();
  const lower = t.toLowerCase();

  // Žmonių skaičius — "30 zmoniu", "30 žm", "30 asmenų"
  const guestsMatch = t.match(/(\d{1,4})\s*(zmoni|žmoni|asmen|svec|sveč|žm\.?\b|zm\.?\b)/i);
  if (guestsMatch) result.guests = parseInt(guestsMatch[1]);

  // Data — keli formatai
  // 1) "Rugsejo 12d 2026" / "rugsėjo 12 d. 2026"
  const datMonthMatch = lower.match(/(sausio|vasario|kovo|balandž?io|geguž?ė?s|birž?elio|liepos|rugpj[uū]č?io|rugs[eė]jo|spalio|lapkri[čc]io|gruodž?io)\s*(\d{1,2})\s*d?\.?\s*(\d{4})/i);
  if (datMonthMatch) {
    const m = MONTHS_LT[datMonthMatch[1].toLowerCase()] || '01';
    const d = String(datMonthMatch[2]).padStart(2, '0');
    result.date = `${datMonthMatch[3]}-${m}-${d}`;
  }

  // 2) "2026-09-12" arba "2026.09.12" arba "12-09-2026"
  if (!result.date) {
    const isoMatch = t.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
    if (isoMatch) {
      result.date = `${isoMatch[1]}-${String(isoMatch[2]).padStart(2,'0')}-${String(isoMatch[3]).padStart(2,'0')}`;
    } else {
      const dmyMatch = t.match(/(\d{1,2})[-./](\d{1,2})[-./](20\d{2})/);
      if (dmyMatch) {
        result.date = `${dmyMatch[3]}-${String(dmyMatch[2]).padStart(2,'0')}-${String(dmyMatch[1]).padStart(2,'0')}`;
      }
    }
  }

  // Laikas — "nuo 17h iki 21h", "17:00-21:00", "17 iki 21"
  const timeRange = t.match(/(?:nuo\s*)?(\d{1,2})[h:.]?(\d{0,2})?\s*(?:iki|[-—–])\s*(\d{1,2})[h:.]?(\d{0,2})?/i);
  if (timeRange) {
    result.timeFrom = `${String(timeRange[1]).padStart(2,'0')}:${(timeRange[2] || '00').padStart(2,'0')}`;
    result.timeTo = `${String(timeRange[3]).padStart(2,'0')}:${(timeRange[4] || '00').padStart(2,'0')}`;
  } else {
    const timeOnly = t.match(/nuo\s*(\d{1,2})[h:.]?(\d{0,2})?/i);
    if (timeOnly) {
      result.timeFrom = `${String(timeOnly[1]).padStart(2,'0')}:${(timeOnly[2] || '00').padStart(2,'0')}`;
    }
  }

  // Telefonas — "+370..." arba "8 6..."
  const phoneMatch = t.match(/(\+370\s?\d{3}\s?\d{5}|\+370\s?\d{8}|8\s?\d{3}\s?\d{5}|8\s?\d{8})/);
  if (phoneMatch) result.phone = phoneMatch[1].replace(/\s+/g, '');

  // El. paštas
  const emailMatch = t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  if (emailMatch) result.email = emailMatch[0];

  // Adresas — ieškom miestų/rajonų raktinių žodžių
  const addressKeywords = /(vilni|kaun|klaip|šiaul|panev|alyt|maž?eiki|jonav|utena|telš|tauragė|marijam|plung|kreting|raseini|elekt|visagin|drusk|palang|neringa|trak|biržai|kuršėnai|gargž|joniškis|kupišk|lent|moletai|nidos|pasv|prien|radvil|rietavas|rokišk|šaki|šalčinink|šilal|šilut|širvint|skuod|švenčion|var[ėe]n|vilkav|zaras|kelmė|pakruojis|naujoji akmenė)/i;
  if (addressKeywords.test(t)) {
    // Imam pirmą eilutę su miesto pavadinimu
    const lines = text.split(/\n+/);
    for (const line of lines) {
      if (addressKeywords.test(line)) {
        result.address = line.trim().replace(/[,;]$/, '');
        break;
      }
    }
  }

  // Vardas — paprasta heuristika: jei yra eilutė tik su 2-3 žodžiais (Vardas Pavardė)
  // su didžiosiomis raidėmis pradžioje
  const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^[A-ZĄČĘĖĮŠŲŪŽ][a-ząčęėįšųūž]+(\s+[A-ZĄČĘĖĮŠŲŪŽ][a-ząčęėįšųūž]+){1,2}$/.test(line) &&
        !/(rugs|sausio|vasari|kovo|balan|gegu|birž|liepo|rugpj|spali|lapkr|gruod)/i.test(line) &&
        !addressKeywords.test(line)) {
      result.name = line;
      break;
    }
  }

  return result;
}

async function readImage(file) {
  const status = $('ocrStatus');
  status.className = 'ocr-status';
  status.textContent = '⏳ Nuskaitoma nuotrauka... (gali užtrukti 10-30 sek pirmą kartą)';

  try {
    const { data: { text } } = await Tesseract.recognize(file, 'lit+eng', {
      logger: m => {
        if (m.status === 'recognizing text') {
          status.textContent = `⏳ Nuskaitoma... ${Math.round(m.progress * 100)}%`;
        }
      }
    });

    const parsed = parseOcrText(text);
    console.log('OCR text:', text);
    console.log('Parsed:', parsed);

    // Užpildom laukus
    let filledCount = 0;
    if (parsed.name) { $('clientName').value = parsed.name; filledCount++; }
    if (parsed.phone) { $('phone').value = parsed.phone; filledCount++; }
    if (parsed.email) { $('email').value = parsed.email; filledCount++; }
    if (parsed.date) { $('eventDate').value = parsed.date; filledCount++; }
    if (parsed.timeFrom) { $('timeFrom').value = parsed.timeFrom; filledCount++; }
    if (parsed.timeTo) { $('timeTo').value = parsed.timeTo; filledCount++; }
    if (parsed.address) { $('address').value = parsed.address; filledCount++; }
    if (parsed.guests) {
      $('guests').value = parsed.guests;
      $('cocktails').value = parsed.guests * 4;
      filledCount++;
    }

    if (filledCount > 0) {
      status.className = 'ocr-status success';
      status.innerHTML = `✓ Užpildyta laukų: <strong>${filledCount}</strong>. Peržiūrėk ir, jei reikia, pataisyk.`;
    } else {
      status.className = 'ocr-status error';
      status.textContent = '⚠️ Nepavyko atpažinti duomenų. Užpildyk rankom.';
    }
  } catch (err) {
    console.error(err);
    status.className = 'ocr-status error';
    status.textContent = '⚠️ Klaida nuskaitant: ' + err.message;
  }
}

$('imageUpload').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    $('previewImg').src = ev.target.result;
    $('uploadPreview').classList.remove('hidden');
    readImage(file);
  };
  reader.readAsDataURL(file);
});

// Inicializacija — šios dienos data + logo
window.addEventListener('DOMContentLoaded', async () => {
  const today = new Date().toISOString().split('T')[0];
  $('eventDate').min = today;
  // baltas — apsui; juodas — PDF (jei nėra juodo, naudoja baltą)
  [LOGO_DATA_URL, LOGO_DARK_DATA_URL] = await Promise.all([
    loadLogoFile('logos/logo.png'),
    loadLogoFile('logos/Juodas.png')
  ]);
});

// Pakeitus lango dydį — perskaičiuojam pasiūlymo dydį
window.addEventListener('resize', () => {
  if (document.querySelector('#proposalPreview .pdf-page')) {
    fitProposalToContainer();
  }
});
