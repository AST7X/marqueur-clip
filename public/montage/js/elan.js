// Élan : les gestes ont du ressort. La pastille d'un choix part devant et l'arrière rattrape, les interrupteurs s'étirent,
// la bulle d'un réglage et les rangées qui défilent penchent selon la vitesse, une fenêtre naît de ce qu'on a touché.
// Rien ne tourne au repos : chaque mouvement part d'un geste et s'arrête avec lui. Aucun si l'appareil demande moins d'animations.
const CALME = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), calme = () => !!CALME?.matches, borner = (x, a, b) => Math.min(b, Math.max(a, x));
/** Où en est un ressort lâché en 0 et attiré vers 1, t secondes après. w : raideur ; z : amortissement (1 = aucun dépassement) ; d : départ retardé. */
export const ressort = (t, { w, z, d = 0 }) => { t = Math.max(0, t - d); const k = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(k * t) + ((z * w) / k) * Math.sin(k * t)); };
/** Le même ressort, en courbe pour une animation de `duree` millisecondes. */
const courbe = (r, duree) => { const secours = 'cubic-bezier(.3,1.3,.5,1)'; if (!globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)')) return secours; const n = 28; return `linear(${Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : ressort((i / n) * (duree / 1000), r)).toFixed(3)).join(', ')})`; };
export const REBOND = { duree: 520, easing: courbe({ w: 17, z: 0.62 }, 520) }, POSE = { duree: 460, easing: courbe({ w: 17, z: 0.82 }, 460) };
/** Anime avec du ressort. sorte : REBOND (dépasse puis revient) ou POSE (se pose presque sans dépasser). */
export const lancer = (e, images, sorte = POSE, plus = {}) => (!e?.animate || calme() ? null : e.animate(images, { duration: sorte.duree, easing: sorte.easing, ...plus }));
const doigt = { x: 0, y: 0, a: -1e9 }; // dernier point touché

/** Retient des animations à leur première image, puis les lance à l'image suivante : le calcul qui suit un choix (un style, un filtre) ne mange pas le mouvement. */
const partir = (l, apres) => { for (const a of l) a.pause(); requestAnimationFrame(() => { apres?.(); for (const a of l) if (a.playState === 'paused') a.play(); }); };

// ---------- La pastille décalée ----------
const ZONES = '.choix, .onglets, .familles, .formats', AVANT = { w: 30, z: 0.84 }, ARRIERE = { w: 18, z: 0.76, d: 0.05 }, LONGUEUR = 0.62, glissades = new WeakMap(); let derniere = null;
const choisi = (z) => z.querySelector(':scope > [aria-pressed=true], :scope > [aria-selected=true]'), signe = (z) => `${z.className.replace(/ ?(glisse|penche)/g, '')}|${z.querySelectorAll(':scope > button').length}|${z.querySelector(':scope > button span, :scope > button')?.textContent}`;
const souligne = (z) => z.matches('.onglets, .familles, .cadence .choix');
/** Bords [gauche, haut, droite, bas] du choix, dans sa rangée. */
function bords(z, b) { const c = z.closest('.cadence') ? b.querySelector('span') : b, g = c.offsetLeft, d = g + c.offsetWidth, bas = c.offsetTop + c.offsetHeight; return [g, souligne(z) ? bas - 2 : c.offsetTop, d, bas]; }
/** Les bords à l'instant t : celui qui va devant part le premier, celui de derrière le rattrape. */
export function etirer(A, B, t) { return A.map((a, i) => { const s = Math.sign(B[i] - a), devant = !s || (s > 0 ? i > 1 : i < 2); return a + (B[i] - a) * ressort(t, devant ? AVANT : ARRIERE); }); }
function glisser(z, A, de = performance.now()) {
  const b = choisi(z); glissades.get(z)?.fin(); if (!b || calme()) return; const B = bords(z, b), l = z.scrollWidth, H = z.scrollHeight, n = 22, trait = souligne(z); if (A.every((a, i) => Math.abs(a - B[i]) < 1)) return;
  const p = document.createElement('i'); p.className = 'pastille'; p.setAttribute('aria-hidden', 'true'); p.style.cssText = `width:${l}px;height:${H}px`; z.prepend(p); z.classList.add('glisse');
  const anim = p.animate(Array.from({ length: n + 1 }, (_, i) => { const [g, h, d, bas] = etirer(A, B, (i / n) * LONGUEUR), r = (x) => Math.max(0, x).toFixed(1); return { clipPath: `inset(${r(h)}px ${r(l - d)}px ${r(H - bas)}px ${r(g)}px round ${trait ? 1 : 5}px)` }; }), { duration: LONGUEUR * 1000, fill: 'both' });
  const t = performance.now() - de, aussi = [], couleurs = []; anim.currentTime = t;
  if (!trait) for (const e of z.querySelectorAll(':scope > button')) { // chaque mot change de couleur quand la pastille passe dessous
    const R = bords(z, e), x = (R[0] + R[2]) / 2, y = (R[1] + R[3]) / 2, l = Array.from({ length: n + 1 }, (_, i) => { const [g, h, d, bas] = etirer(A, B, (i / n) * LONGUEUR); return g < x && d > x && h < y && bas > y; }); if (!l.includes(true)) continue;
    const c = e.animate(l.map((v) => ({ color: v ? '#000' : 'var(--ivoire)' })), { duration: LONGUEUR * 1000, fill: 'both' }); c.currentTime = t; aussi.push(c); couleurs.push(c); if (z.matches('.formats')) { const f = document.createElement('i'); f.className = 'case'; f.style.cssText = `left:${R[0]}px;top:${R[1]}px;width:${R[2] - R[0]}px;height:${R[3] - R[1]}px`; z.prepend(f); e.classList.add('nue'); aussi.push({ cancel: () => { f.remove(); e.classList.remove('nue'); } }); }
  }
  const x = { A, B, de, fin: () => { anim.cancel(); for (const c of aussi) c.cancel(); p.remove(); z.classList.remove('glisse'); glissades.delete(z); } }; anim.onfinish = x.fin; glissades.set(z, x); const moi = derniere = { signe: signe(z), A, de, z }; partir([anim, ...couleurs], () => { x.de = moi.de = performance.now() - t; });
}
/** Amène le choix au milieu de sa rangée, en douceur. */
export function centrer(z, b) { const max = z.scrollWidth - z.clientWidth; if (max > 4 && b) z.scrollTo({ left: borner(b.offsetLeft + (b.offsetWidth - z.clientWidth) / 2, 0, max), behavior: calme() ? 'auto' : 'smooth' }); }
const pareille = (s) => [...document.querySelectorAll(ZONES)].find((z) => z.offsetWidth && signe(z) === s);
/** Un panneau vient d'être refait : la pastille qui glissait continue dans la nouvelle rangée. */
export function reprendre() { const x = derniere; if (!x || x.z.isConnected || performance.now() - x.de > LONGUEUR * 900) return; const z = pareille(x.signe); if (z && !glissades.has(z)) glisser(z, x.A, x.de); }

// ---------- Interrupteurs ----------
function basculer(i, oui) {
  const A = [3, 0, 23, 0], B = [21, 0, 41, 0], [de, vers] = oui ? [A, B] : [B, A], n = 20, C = ['var(--ivoire)', '#000'], F = ['var(--g4)', 'var(--ambre)']; if (!oui) { C.reverse(); F.reverse(); }
  const o = { duration: 560, pseudoElement: '::after' }; try { partir([i.animate(Array.from({ length: n + 1 }, (_, k) => { const [g, , d] = etirer(de, vers, (k / n) * 0.56); return { left: `${g.toFixed(1)}px`, right: `${(44 - d).toFixed(1)}px` }; }), o), i.animate([{ background: C[0] }, { background: C[1] }], { ...o, duration: 180 }), i.animate([{ background: F[0] }, { background: F[1] }], { duration: 220, easing: 'ease-out' })]); } catch {}
}

// ---------- Bulle des réglages ----------
const bulle = { e: null, i: null, x: 0, v: 0, a: 0, va: 0, s: 0, vs: 0, t: 0, tenu: false, tourne: false };
const pouce = (i) => { const r = (bulle.r ??= i.getBoundingClientRect()), q = (i.value - i.min) / (i.max - i.min || 1); return [r.left + 9 + borner(q, 0, 1) * (r.width - 18), r.top + r.height / 2 - 13]; };
function balancer(t) {
  const b = bulle, dt = borner((t - b.t) / 1000, 0.004, 0.032), [x, y] = pouce(b.i); b.t = t; b.v += ((x - b.x) / dt - b.v) * Math.min(1, dt * 20); b.x = x; const vers = borner(-b.v * 0.045, -28, 28), s = b.tenu ? 1 : 0;
  b.va += ((vers - b.a) * 300 - b.va * 13) * dt; b.a += b.va * dt; b.vs += ((s - b.s) * 480 - b.vs * 27) * dt; b.s += b.vs * dt; b.e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${b.a.toFixed(2)}deg) scale(${Math.max(0, b.s).toFixed(3)})`;
  if (!b.tenu && b.s < 0.03) { b.e.remove(); b.tourne = false; b.s = b.vs = b.a = b.va = b.v = 0; } else if (Math.abs(b.va) < 2 && Math.abs(vers - b.a) < 0.4 && Math.abs(s - b.s) < 0.005 && Math.abs(b.v) < 8) b.tourne = false; else requestAnimationFrame(balancer);
}
function montrerBulle(i, prendre) {
  const b = bulle; if (calme() || (!prendre && !b.tenu)) return; b.e ??= Object.assign(document.createElement('span'), { className: 'bulle' }); b.e.setAttribute('aria-hidden', 'true');
  if (prendre) { b.i = i; b.r = null; b.tenu = true; [b.x] = pouce(i); (i.closest('dialog') ?? document.body).append(b.e); } const dit = i.closest('.curseur')?.querySelector('output')?.textContent ?? i.value; if (b.e.textContent !== dit) b.e.textContent = dit;
  if (!b.tourne) { b.tourne = true; b.t = performance.now() - 16; requestAnimationFrame(balancer); }
}
const lacher = () => { const b = bulle; if (!b.tenu) return; b.tenu = false; setTimeout(() => { if (!b.tenu && !b.tourne && b.e?.isConnected) { b.tourne = true; b.t = performance.now() - 16; requestAnimationFrame(balancer); } }, 0); };

// ---------- Rangées qui défilent : elles penchent un peu quand on les lance ----------
const RANGEES = '#outils, .familles, .onglets, .formats, .idees', rangee = { z: null, x: 0, v: 0, a: 0, va: 0, t: 0 };
const redresser = (z) => { z.classList.remove('penche'); z.style.transform = ''; };
/** Toute la rangée penche d'un bloc : un seul élément change, quel que soit le nombre de choix. */
function pencher(t) {
  const r = rangee; if (!r.z) return; const x = r.z.scrollLeft, dt = borner((t - r.t) / 1000, 0.004, 0.032); r.t = t; r.v += ((x - r.x) / dt - r.v) * Math.min(1, dt * 16); r.x = x; const vers = borner(-r.v * 0.0055, -9, 9); r.va += ((vers - r.a) * 260 - r.va * 15) * dt; r.a += r.va * dt;
  if (Math.abs(r.a) < 0.06 && Math.abs(r.va) < 1 && Math.abs(r.v) < 12) { redresser(r.z); r.z = null; r.v = r.a = r.va = 0; } else { r.z.style.transform = `skewX(${r.a.toFixed(2)}deg)`; requestAnimationFrame(pencher); }
}

// ---------- Grilles : chaque case monte une fois, quand elle arrive à l'écran ----------
const GRILLES = '.grille, .stickers, .marques-choix, .liste-polices, .emojis, .bruitages, .fichiers, #liste', vues = new WeakSet();
const oeil = globalThis.IntersectionObserver && globalThis.document && new IntersectionObserver((l) => {
  const entrees = l.filter((e) => e.isIntersecting); let i = 0; for (const e of entrees) { oeil.unobserve(e.target); if (entrees.length <= 24 && e.boundingClientRect.width) lancer(e.target, [{ opacity: 0.25, scale: 0.86, translate: '0 20px' }, { opacity: 1, offset: 0.45 }, { opacity: 1, scale: 1, translate: '0 0' }], POSE, { delay: Math.min(i++, 11) * 16, fill: 'backwards' }); }
}, { rootMargin: '0px 0px 12px' });
/** Suit les cases d'une zone qui vient d'être remplie. */
export function suivreCases(zone) { if (!oeil || calme()) return; for (const g of zone.matches(GRILLES) ? [zone] : zone.querySelectorAll(GRILLES)) for (const e of g.children) if (!vues.has(e)) { vues.add(e); oeil.observe(e); } }

// ---------- Ce qui s'ouvre naît de ce qu'on a touché ----------
/** Ouvre une fenêtre : elle grandit depuis le bouton touché. */
export function naitre(d) {
  d.showModal(); if (calme() || performance.now() - doigt.a > 900) return lancer(d, [{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }]); const r = d.getBoundingClientRect(), o = `${borner(doigt.x - r.left, -40, r.width + 40).toFixed()}px ${borner(doigt.y - r.top, -40, r.height + 40).toFixed()}px`;
  d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' }); return lancer(d, [{ scale: 0.55, transformOrigin: o }, { scale: 1, transformOrigin: o }]);
}
/** e prend la place d'un élément qui vient de disparaître (rect), puis rejoint la sienne. */
export function venirDe(e, rect) { const b = e.getBoundingClientRect(); if (!rect?.width || !b.width) return null; return lancer(e, [{ opacity: 0.2, transform: `translate(${rect.left + rect.width / 2 - b.left - b.width / 2}px,${rect.top + rect.height / 2 - b.top - b.height / 2}px) scale(${borner(rect.width / b.width, 0.3, 1.4)})` }, { opacity: 1, offset: 0.25 }, { opacity: 1, transform: 'none' }]); }
/** Le bouton devient une barre, ou la barre devient un bouton : une forme passe de la place rect à celle de e, qui se montre quand elle arrive. */
export function devenir(e, rect, couleurs = ['var(--ivoire)', 'var(--g3)']) {
  const b = e?.getBoundingClientRect(); if (calme() || !rect?.width || !b?.width) return; const f = document.createElement('i'), place = (r) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${Math.min(8, r.height / 2)}px` }); f.className = 'forme'; (e.closest('dialog') ?? document.body).append(f);
  f.animate([{ ...place(rect), background: couleurs[0] }, { ...place(b), background: couleurs[1] }], { duration: POSE.duree, easing: POSE.easing, fill: 'both' }).onfinish = () => f.remove(); e.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: POSE.duree });
}
/** Une vignette qui vient d'être dessinée se découvre de gauche à droite. */
export const reveler = (c) => { if (c.isConnected && !calme()) c.animate([{ clipPath: 'inset(0 100% 0 0)', opacity: 0.3 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.3,.7,.2,1)' }); };
/** Petit saut élastique de ce qu'on vient de choisir. */
export const sauter = (e, de = 0.86) => lancer(e, [{ scale: de }, { scale: 1 }], REBOND);
/** L'étoile d'un favori se remplit comme un verre : le niveau monte, ballotte, puis se calme. vide : l'étoile creuse, laissée dessous le temps du remplissage. */
export function verser(bouton, pleine, vide) {
  if (calme() || !pleine?.animate) return; vide.classList.add('creuse'); bouton.prepend(vide); const n = 26, m = 8;
  pleine.animate(Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 0.9, niveau = 96 - 100 * ressort(t, { w: 7.5, z: 0.7 }), force = 15 * Math.exp(-t * 2.6); return { clipPath: `polygon(${Array.from({ length: m + 1 }, (_, k) => `${((k / m) * 100).toFixed(1)}% ${(niveau + force * Math.sin(k * 1.15 + t * 17)).toFixed(1)}%`).join(',')},100% 110%,0% 110%)` }; }), { duration: 900 }).onfinish = () => vide.remove(); lancer(bouton, [{ scale: 0.7 }, { scale: 1 }], REBOND);
}

// ---------- Écoute ----------
const SAUTE = '.grille .choisir, .places button, .marques-choix button, .ambiances button, .stickers button, .bascules button, .nuances button, .auto-modeles button, .outil';
if (globalThis.document && globalThis.addEventListener) {
  const o = { capture: true, passive: true };
  addEventListener('pointerdown', (e) => { doigt.x = e.clientX; doigt.y = e.clientY; doigt.a = performance.now(); if (e.target.matches?.('.curseur input[type=range]')) montrerBulle(e.target, true); }, o);
  addEventListener('pointerup', lacher, o); addEventListener('pointercancel', lacher, o); addEventListener('input', (e) => { if (e.target === bulle.i) montrerBulle(e.target); }, { passive: true }); // une fois la valeur écrite
  addEventListener('click', (e) => { // avant que le choix change : on note d'où part la pastille
    if (!e.target.closest || calme()) return; const b = e.target.closest('button'), z = b?.parentElement?.matches(ZONES) ? b.parentElement : null;
    if (z) { const a = choisi(z), x = glissades.get(z); if (a && a !== b) { const s = signe(z), A = x ? etirer(x.A, x.B, (performance.now() - x.de) / 1000) : bords(z, a); requestAnimationFrame(() => { const n = z.isConnected ? z : pareille(s), c = n && choisi(n); if (!c || (n === z && c === a)) return; glisser(n, A); centrer(n, c); }); } }
    if (b?.matches(SAUTE) && !b.classList.contains('etoile')) { const nom = b.textContent, c = b.className; requestAnimationFrame(() => { const n = b.isConnected ? b : nom && [...document.querySelectorAll('#panneau button, #outils button, dialog button')].find((x) => x.textContent === nom && x.classList[0] === c.split(' ')[0]); if (n) sauter(n.matches('.grille .choisir, .marques-choix button, .outil') ? n.firstElementChild : n); }); }
  }, o);
  addEventListener('change', (e) => { const i = e.target; if (i.getAttribute?.('role') !== 'switch' || calme()) return; const dit = (x) => x.closest('label')?.querySelector('span')?.firstChild?.textContent, nom = dit(i), oui = i.checked; requestAnimationFrame(() => { const n = i.isConnected ? i : [...document.querySelectorAll('[role=switch]')].find((x) => dit(x) === nom); if (n?.checked === oui) basculer(n, oui); }); }, o);
  addEventListener('scroll', (e) => { const z = e.target, r = rangee; if (e.target === bulle.i?.closest('#panneau, dialog')) bulle.r = null; if (!z.matches?.(RANGEES) || calme() || r.z === z) return; if (r.z) redresser(r.z); const neuf = !r.z; r.z = z; r.x = z.scrollLeft; r.v = 0; r.t = performance.now() - 16; z.classList.add('penche'); if (neuf) requestAnimationFrame(pencher); }, o);
  // À la souris, les grands boutons sont attirés par le pointeur
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const AIMANTS = '#nouveau, #convertir, #exporter, .principal', autour = 26; let pris = null, boite = null;
    addEventListener('pointermove', (e) => {
      if (calme() || e.buttons) return; const b = e.target.closest?.(AIMANTS); if (b && b !== pris && !b.disabled) { if (pris) pris.style.translate = ''; pris = b; b.classList.add('aimant'); const r = b.getBoundingClientRect(); boite = [r.left + r.width / 2, r.top + r.height / 2, r.width / 2 + autour, r.height / 2 + autour]; } if (!pris) return;
      const [x, y, l, h] = boite, dx = e.clientX - x, dy = e.clientY - y; if (Math.abs(dx) > l || Math.abs(dy) > h || !pris.isConnected) { pris.style.translate = ''; pris = null; } else pris.style.translate = `${((dx / l) * 7).toFixed(1)}px ${((dy / h) * 6).toFixed(1)}px`;
    }, o);
  }
}
