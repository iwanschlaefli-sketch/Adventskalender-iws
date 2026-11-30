(() => {
  "use strict";

  const K = window.KALENDER;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const testDatum = params.get("datum"); // z.B. ?datum=2026-12-10 zum Ausprobieren
  const SPEICHER = "adventspuzzle-" + K.jahr + (testDatum ? "-test" : "");

  const SCHLUESSEL = "adventspuzzle-schluessel";
  let meta;            // Raster-Infos + Teile aus der entschlüsselten daten.bin
  let massstab = 1;    // Brett-Pixel pro Bild-Pixel
  let zustand = laden();

  // ---------- Datum ----------
  function heute() {
    if (testDatum && /^\d{4}-\d{2}-\d{2}$/.test(testDatum)) return testDatum;
    // en-CA liefert YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: K.zeitzone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  }

  function freigeschalteteTage() {
    const [j, m, t] = heute().split("-").map(Number);
    if (j > K.jahr) return 24;
    if (j < K.jahr || m < 12) return 0;
    return Math.min(t, 24);
  }

  function tageBis(tag) {
    const [j, m, t] = heute().split("-").map(Number);
    const von = Date.UTC(j, m - 1, t);
    const bis = Date.UTC(K.jahr, 11, tag);
    return Math.round((bis - von) / 86400000);
  }

  // ---------- Speicher ----------
  function laden() {
    try {
      const z = JSON.parse(localStorage.getItem(SPEICHER));
      if (z && Array.isArray(z.offen) && Array.isArray(z.gelegt)) return z;
    } catch (e) { /* ignorieren */ }
    return { offen: [], gelegt: [], finaleGesehen: false };
  }
  function speichern() {
    try { localStorage.setItem(SPEICHER, JSON.stringify(zustand)); } catch (e) { /* ignorieren */ }
  }

  // Teil-Index = Tag - 1
  const teilVonTag = (tag) => meta.teile[tag - 1];
  const inAblage = () => zustand.offen.filter((t) => !zustand.gelegt.includes(t)).sort((a, b) => a - b);
  const komplett = () => zustand.gelegt.length === 24;

  // ---------- Hilfen ----------
  function zufall(seed) { // deterministischer Zufall, damit die Türchen immer gleich liegen
    return () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  let toastTimer;
  function toast(text) {
    const el = $("toast");
    el.textContent = text;
    el.classList.add("zeigen");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("zeigen"), 2600);
  }

  function datumText(tag) {
    return new Date(Date.UTC(K.jahr, 11, tag)).toLocaleDateString("de-CH", {
      weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
    });
  }

  // ---------- Tabs ----------
  function zeigeAnsicht(name) {
    const puzzle = name === "puzzle";
    $("ansicht-kalender").hidden = puzzle;
    $("ansicht-puzzle").hidden = !puzzle;
    $("tab-kalender").setAttribute("aria-selected", String(!puzzle));
    $("tab-puzzle").setAttribute("aria-selected", String(puzzle));
    if (puzzle) {
      brettGroesse();
      const tabs = document.querySelector(".tabs");
      if (tabs.getBoundingClientRect().top > 0) tabs.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // ---------- Kalender ----------
  function baueKalender() {
    const r = zufall(1224);
    const tage = Array.from({ length: 24 }, (_, i) => i + 1);
    for (let i = tage.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [tage[i], tage[j]] = [tage[j], tage[i]];
    }
    const box = $("tuerchen");
    box.innerHTML = "";
    for (const tag of tage) {
      const b = document.createElement("button");
      b.className = "tuer";
      b.dataset.tag = tag;
      b.innerHTML = `<span class="tuer-innen" data-tag="${tag}"><img alt="" src="${teilVonTag(tag).datei}"></span>` +
                    `<span class="tuer-front">${tag}</span>`;
      b.addEventListener("click", () => tuerKlick(tag, b));
      box.appendChild(b);
    }
    aktualisiereKalender();
  }

  function aktualisiereKalender() {
    const frei = freigeschalteteTage();
    for (const b of document.querySelectorAll(".tuer")) {
      const tag = Number(b.dataset.tag);
      const offen = zustand.offen.includes(tag);
      b.classList.toggle("offen", offen);
      b.classList.toggle("gesperrt", tag > frei);
      b.classList.toggle("bereit", tag <= frei && !offen);
      b.setAttribute("aria-label", `${tag}. Dezember` + (offen ? ", geöffnet" : tag > frei ? ", noch verschlossen" : ", bereit zum Öffnen"));
    }
    const anzahl = inAblage().length;
    $("badge").hidden = anzahl === 0;
    $("badge").textContent = anzahl;
  }

  function tuerKlick(tag, el) {
    if (tag > freigeschalteteTage()) {
      el.classList.remove("wackeln");
      void el.offsetWidth;
      el.classList.add("wackeln");
      const n = tageBis(tag);
      toast(n === 1 ? "Noch 1 Nacht schlafen 😉" : `Noch ${n} Nächte schlafen 😉`);
      return;
    }
    const neu = !zustand.offen.includes(tag);
    if (neu) {
      zustand.offen.push(tag);
      speichern();
      aktualisiereAblage();
      setTimeout(() => zeigeDialog(tag), 650);
    } else {
      zeigeDialog(tag);
    }
  }

  function zeigeDialog(tag) {
    $("dialog-datum").textContent = datumText(tag);
    $("dialog-titel").textContent = `${tag}. Türchen`;
    $("dialog-bild").src = teilVonTag(tag).datei;
    $("dialog-text").textContent = K.texte[tag - 1] || "";
    const gelegt = zustand.gelegt.includes(tag);
    $("dialog-puzzle").hidden = gelegt;
    $("dialog-zu").textContent = gelegt ? "Schliessen" : "Später";
    $("dialog").hidden = false;
    (gelegt ? $("dialog-zu") : $("dialog-puzzle")).focus();
  }

  // ---------- Puzzle ----------
  function brettGroesse() {
    if (!meta) return;
    const huelle = $("brett-huelle");
    const verfuegbar = huelle.clientWidth || 340;
    const maxHoehe = Math.max(260, window.innerHeight - 300);
    const breite = Math.min(verfuegbar, maxHoehe * meta.breite / meta.hoehe, 460 * Math.max(1, meta.breite / meta.hoehe));
    massstab = breite / meta.breite;
    const brett = $("brett");
    brett.style.width = breite + "px";
    brett.style.height = meta.hoehe * massstab + "px";
    brett.style.setProperty("--zelle", meta.zelle * massstab + "px");
    for (const img of brett.querySelectorAll(".teil-gelegt")) positioniere(img, Number(img.dataset.tag));
  }

  function positioniere(img, tag) {
    const t = teilVonTag(tag);
    const g = (meta.zelle + 2 * meta.rand) * massstab;
    img.style.width = img.style.height = g + "px";
    img.style.left = (t.spalte * meta.zelle - meta.rand) * massstab + "px";
    img.style.top = (t.zeile * meta.zelle - meta.rand) * massstab + "px";
  }

  function legeAufBrett(tag, neu) {
    const img = document.createElement("img");
    img.className = "teil-gelegt" + (neu ? " neu" : "");
    img.alt = "";
    img.dataset.tag = tag;
    img.src = teilVonTag(tag).datei;
    positioniere(img, tag);
    $("brett").appendChild(img);
  }

  function bauePuzzle() {
    $("brett").innerHTML = "";
    brettGroesse();
    for (const tag of zustand.gelegt) legeAufBrett(tag, false);
    aktualisiereAblage();
  }

  function aktualisiereAblage() {
    const ablage = $("ablage");
    ablage.innerHTML = "";
    const tage = inAblage();
    for (const tag of tage) {
      const img = document.createElement("img");
      img.className = "teil-ablage";
      img.src = teilVonTag(tag).datei;
      img.alt = `Puzzleteil vom ${tag}. Dezember`;
      img.draggable = false;
      img.addEventListener("pointerdown", (e) => ziehen(e, tag, img));
      ablage.appendChild(img);
    }
    if (!tage.length) {
      const p = document.createElement("p");
      p.className = "ablage-leer";
      const frei = freigeschalteteTage();
      if (komplett()) p.textContent = "Alle Teile sind gelegt 🎉";
      else if (frei === 0) p.textContent = "Am 1. Dezember geht's los ✨";
      else if (zustand.offen.length < frei) p.textContent = "Im Kalender wartet noch ein Türchen auf dich 🎁";
      else p.textContent = "Für heute alles erledigt – morgen gibt's das nächste Teil 🌙";
      ablage.appendChild(p);
    }
    $("status").innerHTML = `<b>${zustand.gelegt.length}</b> von 24 Teilen gelegt`;
    $("brett-tipp").hidden = zustand.gelegt.length === 0;
    $("brett").classList.toggle("klickbar", zustand.gelegt.length > 0);
    $("brett").classList.toggle("komplett", komplett());
    $("gutschein-zeigen").hidden = !komplett();
    aktualisiereKalender();
  }

  function ziehen(e, tag, quelle) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const brett = $("brett");
    const g = (meta.zelle + 2 * meta.rand) * massstab;
    const qr = quelle.getBoundingClientRect();
    const offX = (e.clientX - qr.left) / qr.width * g;
    const offY = (e.clientY - qr.top) / qr.height * g;

    const geist = document.createElement("img");
    geist.className = "teil-schwebend";
    geist.src = quelle.src;
    geist.alt = "";
    geist.style.width = geist.style.height = g + "px";
    document.body.appendChild(geist);
    quelle.classList.add("gezogen");

    let x = e.clientX, y = e.clientY;
    const setze = () => {
      geist.style.left = x - offX + "px";
      geist.style.top = y - offY + "px";
      const br = brett.getBoundingClientRect();
      brett.classList.toggle("ziel", x > br.left && x < br.right && y > br.top && y < br.bottom);
    };
    setze();

    let scrollTimer = null;
    const autoScroll = () => {
      clearInterval(scrollTimer);
      const rand = 70;
      const dy = y < rand ? -8 : y > window.innerHeight - rand ? 8 : 0;
      if (dy) scrollTimer = setInterval(() => { window.scrollBy(0, dy); setze(); }, 16);
    };

    const bewegen = (ev) => { x = ev.clientX; y = ev.clientY; setze(); autoScroll(); };
    const loslassen = () => {
      window.removeEventListener("pointermove", bewegen);
      window.removeEventListener("pointerup", loslassen);
      window.removeEventListener("pointercancel", loslassen);
      clearInterval(scrollTimer);
      brett.classList.remove("ziel");

      const t = teilVonTag(tag);
      const br = brett.getBoundingClientRect();
      const zielX = br.left + (t.spalte * meta.zelle - meta.rand) * massstab;
      const zielY = br.top + (t.zeile * meta.zelle - meta.rand) * massstab;
      const abstand = Math.hypot(x - offX - zielX, y - offY - zielY);

      if (abstand < meta.zelle * massstab * 0.4) {
        geist.remove();
        zustand.gelegt.push(tag);
        speichern();
        legeAufBrett(tag, true);
        if (navigator.vibrate) navigator.vibrate(25);
        aktualisiereAblage();
        if (komplett()) setTimeout(zeigeFinale, 700);
        else toast(["Passt! ✨", "Perfekt! 🎄", "Genau da! ⭐", "Super! ❤️"][zustand.gelegt.length % 4]);
      } else {
        const überBrett = x > br.left && x < br.right && y > br.top && y < br.bottom;
        if (überBrett) toast("Hier passt es noch nicht – versuch's woanders 🙂");
        const qr2 = quelle.getBoundingClientRect();
        geist.classList.add("zurueck");
        geist.style.left = qr2.left + "px";
        geist.style.top = qr2.top + "px";
        geist.style.width = geist.style.height = qr2.width + "px";
        geist.style.opacity = "0.4";
        setTimeout(() => { geist.remove(); quelle.classList.remove("gezogen"); }, 300);
      }
    };
    window.addEventListener("pointermove", bewegen);
    window.addEventListener("pointerup", loslassen);
    window.addEventListener("pointercancel", loslassen);
  }

  // ---------- Finale ----------
  async function gutscheinBild() {
    const c = document.createElement("canvas");
    c.width = meta.breite;
    c.height = meta.hoehe;
    const ctx = c.getContext("2d");
    await Promise.all(meta.teile.map((t) => new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, t.spalte * meta.zelle - meta.rand, t.zeile * meta.zelle - meta.rand);
        ok();
      };
      img.onerror = ok;
      img.src = t.datei;
    })));
    return c.toDataURL("image/png");
  }

  async function zeigeFinale() {
    $("finale-titel").textContent = K.schlussTitel;
    $("finale-text").textContent = K.schlussText;
    $("finale-bild").src = await gutscheinBild();
    $("finale").hidden = false;
    zustand.finaleGesehen = true;
    speichern();
    konfetti();
  }

  function konfetti() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = $("konfetti");
    const ctx = c.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const farben = ["#e8c372", "#b3262e", "#fbf6ea", "#2f6b4f", "#f6dfa6"];
    const teile = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .35,
      vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
      f: farben[Math.floor(Math.random() * farben.length)],
    }));
    const start = performance.now();
    (function bild(jetzt) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of teile) {
        p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.f; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (jetzt - start < 4500) requestAnimationFrame(bild);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    })(start);
  }

  // ---------- Schnee ----------
  function schnee() {
    const box = document.querySelector(".schnee");
    for (let i = 0; i < 40; i++) {
      const f = document.createElement("span");
      f.className = "flocke";
      const s = 2 + Math.random() * 4;
      f.style.width = f.style.height = s + "px";
      f.style.left = Math.random() * 100 + "vw";
      f.style.opacity = (0.25 + Math.random() * 0.5).toFixed(2);
      f.style.setProperty("--drift", (Math.random() * 60 - 30) + "px");
      f.style.animationDuration = 8 + Math.random() * 12 + "s";
      f.style.animationDelay = -Math.random() * 20 + "s";
      box.appendChild(f);
    }
  }

  // ---------- Passwort & Entschlüsselung ----------
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const zuB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

  async function schluesselAusPasswort(passwort, huelle) {
    const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(passwort), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: b64(huelle.salt), iterations: huelle.iterationen },
      basis, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
  }

  async function entschluesseln(schluessel, huelle) {
    const roh = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(huelle.iv) }, schluessel, b64(huelle.daten));
    return JSON.parse(new TextDecoder().decode(roh));
  }

  function entsperren(huelle) {
    // 1. gespeicherter Schlüssel (angemeldet bleiben)
    const versuchGespeichert = async () => {
      let gespeichert = null;
      try { gespeichert = JSON.parse(localStorage.getItem(SCHLUESSEL)); } catch (e) { /* ignorieren */ }
      if (!gespeichert || gespeichert.salt !== huelle.salt) return null;
      try {
        const k = await crypto.subtle.importKey("raw", b64(gespeichert.key), "AES-GCM", false, ["decrypt"]);
        return await entschluesseln(k, huelle);
      } catch (e) { return null; }
    };

    // 2. Passwort abfragen
    return versuchGespeichert().then((inhalt) => inhalt || new Promise((fertig) => {
      const form = $("login-form"), feld = $("login-passwort"), fehler = $("login-fehler"), knopf = $("login-knopf");
      $("login").hidden = false;
      feld.focus();
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!feld.value) return;
        fehler.textContent = "";
        knopf.disabled = true;
        knopf.textContent = "Einen Moment …";
        try {
          const k = await schluesselAusPasswort(feld.value, huelle);
          const inhalt = await entschluesseln(k, huelle);
          try {
            localStorage.setItem(SCHLUESSEL, JSON.stringify({ salt: huelle.salt, key: zuB64(await crypto.subtle.exportKey("raw", k)) }));
          } catch (err) { /* dann eben jedes Mal Passwort */ }
          $("login").hidden = true;
          fertig(inhalt);
        } catch (err) {
          fehler.textContent = "Das Passwort stimmt leider nicht.";
          feld.select();
          form.classList.remove("wackeln");
          void form.offsetWidth;
          form.classList.add("wackeln");
        } finally {
          knopf.disabled = false;
          knopf.textContent = "Öffnen";
        }
      });
    }));
  }

  // ---------- Start ----------
  async function start() {
    document.title = K.titel;
    $("titel").textContent = K.titel;
    $("untertitel").textContent = K.untertitel;

    if (testDatum) {
      const h = $("testhinweis");
      h.hidden = false;
      h.innerHTML = `Testmodus: ${heute()} · <a href="#" id="reset">zurücksetzen</a>`;
      $("reset").addEventListener("click", (e) => {
        e.preventDefault();
        try { localStorage.removeItem(SPEICHER); } catch (err) { /* ignorieren */ }
        location.reload();
      });
    }

    schnee();
    if (!window.crypto || !crypto.subtle) throw new Error("Web Crypto nicht verfügbar (nur über https)");
    const huelle = await (await fetch("daten.bin", { cache: "no-cache" })).json();
    const inhalt = await entsperren(huelle);
    meta = { ...inhalt.meta, teile: inhalt.teile };
    K.texte = inhalt.texte;
    K.schlussTitel = inhalt.schlussTitel;
    K.schlussText = inhalt.schlussText;
    K.einleitung = inhalt.einleitung || "";
    document.body.classList.add("entsperrt");

    $("tab-kalender").addEventListener("click", () => zeigeAnsicht("kalender"));
    $("tab-puzzle").addEventListener("click", () => zeigeAnsicht("puzzle"));
    $("dialog-zu").addEventListener("click", () => { $("dialog").hidden = true; });
    $("dialog-puzzle").addEventListener("click", () => { $("dialog").hidden = true; zeigeAnsicht("puzzle"); });
    $("dialog").addEventListener("click", (e) => { if (e.target === $("dialog")) $("dialog").hidden = true; });
    $("finale-zu").addEventListener("click", () => { $("finale").hidden = true; });
    const zeigeEinleitung = () => {
      $("einleitung-text").textContent = K.einleitung;
      $("einleitung").hidden = false;
      $("einleitung-zu").focus();
    };
    $("einleitung-zeigen").hidden = !K.einleitung;
    $("einleitung-zeigen").addEventListener("click", zeigeEinleitung);
    $("einleitung-zu").addEventListener("click", () => {
      $("einleitung").hidden = true;
      if (!zustand.einleitungGesehen) { zustand.einleitungGesehen = true; speichern(); }
    });
    $("gutschein-zeigen").addEventListener("click", zeigeFinale);
    // Tipp auf ein gelegtes Teil zeigt den Text dieses Tages nochmals
    $("brett").addEventListener("click", (e) => {
      const br = $("brett").getBoundingClientRect();
      const zelle = meta.zelle * massstab;
      const spalte = Math.floor((e.clientX - br.left) / zelle);
      const zeile = Math.floor((e.clientY - br.top) / zelle);
      const tag = meta.teile.findIndex((t) => t.zeile === zeile && t.spalte === spalte) + 1;
      if (tag > 0 && zustand.gelegt.includes(tag)) zeigeDialog(tag);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { $("dialog").hidden = true; $("finale").hidden = true; $("einleitung-zu").click(); }
    });
    window.addEventListener("resize", brettGroesse);

    baueKalender();
    bauePuzzle();
    zeigeAnsicht(params.get("ansicht") === "puzzle" ? "puzzle" : "kalender");
    if (komplett() && !zustand.finaleGesehen) zeigeFinale();
    else if (K.einleitung && !zustand.einleitungGesehen) zeigeEinleitung();
  }

  start().catch((err) => {
    console.error(err);
    toast("Ups, da ist etwas schiefgelaufen. Bitte Seite neu laden.");
  });
})();
