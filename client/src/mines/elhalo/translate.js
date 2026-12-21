// EL HALO: the English behind the Spanish.
//
// The game's copy is Spanish; every Spanish string carries its translation in a `data-en` attribute and this
// shows it when you hover over it (or focus it, or long-press it on a phone). One delegated listener for the
// whole room, so the HUD text the game rewrites every second can carry its own translation by setting the same
// attribute.
//
// The room's static copy carries its own `data-en`; this file's dictionary is for the strings the game builds
// at runtime (wave counters, banners, the kill feed) and for anything a data table names.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Optional in-place English mode (hidden behind a subtle toggle for friends who prefer it).
export const ENGLISH_KEY = 'bba.elhalo.english';
export function loadEnglish(storage = globalThis.localStorage) {
  try { return storage?.getItem?.(ENGLISH_KEY) === '1'; } catch { return false; }
}
export function saveEnglish(on, storage = globalThis.localStorage) {
  const v = !!on;
  try { storage?.setItem?.(ENGLISH_KEY, v ? '1' : '0'); } catch { /* private mode */ }
  return v;
}

// Spanish -> English, for the strings the game builds at runtime. Word by word where a phrase would not do.
export const ES_EN = {
  'RADIO SIN SEÑAL': 'NO RADIO SIGNAL',
  'PRESA VACÍA': 'RESERVOIR EMPTY',
  'TODAVÍA NO HAY ELOTE': 'NO CORN YET',
  '¡A LA RETA!': 'FIGHT!',
  'EMPEZAR RETA': 'START MATCH',
  'TODOS CONTRA TODOS': 'FREE-FOR-ALL',
  'NORTE VS SUR': 'NORTH VS SOUTH',
  'NORTE': 'NORTH',
  'SUR': 'SOUTH',
  'HORDA EN EL CAÑÓN': 'HORDE IN THE CANYON',
  'OLEADA': 'WAVE',
  'DISPONIBLE EN': 'READY IN',
  'DISPONIBLE EN OLEADA': 'READY ON WAVE',
  'VACIANDO PRESA': 'DRAINING RESERVOIR',
  'TOMAR LLAVE': 'TAKE KEY',
  'FALTA LLAVE · BÚNKER SUR': 'KEY REQUIRED · SOUTH BUNKER',
  'INSERTAR LLAVE': 'INSERT KEY',
  'ABRIR PUERTA': 'OPEN BLAST DOOR',
  'CERRAR PUERTA': 'CLOSE BLAST DOOR',
  'DESPEJAR PUERTA': 'CLEAR DOORWAY',
  'ABRIR LAS COMPUERTAS': 'OPEN FLOODGATES',
  'BAJAR EN VAGONETA': 'RIDE CART DOWN',
  'SUBIR EN VAGONETA': 'RIDE CART UP',
  'LLAMAR VAGONETA': 'CALL MINECART',
  'VAGONETA EN CAMINO': 'CART ON ITS WAY',
  'VAGONETA EN USO': 'CART IN USE',
  'EN CAMINO': 'ON THE WAY',
  'SIGUIENTE EN': 'NEXT IN',
  'EMPIEZA EN': 'STARTS IN',
  'EN EL LOBBY': 'IN THE LOBBY',
  'EN LA CANCHA': 'IN THE CANYON',
  '✓ EN CANCHA': '✓ IN CANYON',
  'EN CANCHA': 'IN CANYON',
  'ENTRAR': 'ENTER',
  'PASEO · APUNTA A LA CAMPANA DE LA TORRE': 'FREE ROAM · AIM AT THE TOWER BELL',
  'TOCAR CAMPANA · EMPEZAR': 'RING BELL · START',
  'TOCAR CAMPANA': 'RING BELL',
  'TOCÓ LA CAMPANA': 'RANG THE BELL',
  '¡A PASEAR! DISPARA A LA CAMPANA DE LA TORRE': 'ROAM FREE! SHOOT THE TOWER BELL',
  'ENTRA A PASEAR · LA CAMPANA EMPIEZA': 'ENTER TO ROAM · THE BELL STARTS IT',
  'EMPEZAR OLEADAS': 'START WAVES',
  'CAMBIAR LOOK': 'CHANGE LOOK',
  'EXPRESO NAVIDEÑO': 'CHRISTMAS EXPRESS',
  'SE VA EL EXPRESO NAVIDEÑO': 'THE CHRISTMAS EXPRESS IS LEAVING',
  '¡LLEGÓ EL EXPRESO NAVIDEÑO!': 'THE CHRISTMAS EXPRESS IS HERE!',
  'LA TROCA': 'THE TRUCK',
  'SE VA LA TROCA': 'THE TRUCK IS LEAVING',
  '¡LLEGÓ LA TROCA!': 'THE TRUCK IS HERE!',
  '¡LLEGÓ EL TORO!': 'EL TORO IS HERE!',
  'EL TORO TE ESPERA EN EL CENTRO': 'EL TORO WAITS FOR YOU IN THE MIDDLE',
  'MANEJA EL TORO': 'DRIVE EL TORO',
  'A LA TORRETA': 'AT THE GUN',
  'CAE LA NOCHE': 'NIGHT FALLS',
  'VÁMONOS': "LET'S GO",
  'DE PIE': 'UP AGAIN',
  'OTRA VEZ': 'AGAIN',
  'OTRA RONDA': 'ANOTHER ROUND',
  'SE ACABÓ': "IT'S OVER",
  'LIMPIA': 'CLEAR',
  '¡OLEADA': '¡WAVE',
  '¡POR LA ESPALDA!': 'FROM BEHIND!',
  '¡DOBLE!': 'DOUBLE!',
  '¡TRIPLE!': 'TRIPLE!',
  '¡TANDA!': 'A WHOLE BUNCH!',
  'POR LA ESPALDA': 'FROM BEHIND',
  '+CHALECO': '+VEST',
  'CHALECO': 'VEST',
  'ELOTE Y BALAS +2 PIÑATAS': 'CORN, BULLETS & 2 PIÑATAS',
  '¡ELOTE Y BALAS!': 'CORN AND BULLETS!',
  'ELOTE Y BALAS': 'CORN AND BULLETS',
  '¡QUÉ RICO ELOTE!': 'DELICIOUS CORN!',
  '¡SIN ESCUDO!': 'SHIELDS DOWN!',
  'CAMUFLAJE': 'ACTIVE CAMO',
  '¡VISIBLE!': 'REVEALED!',
  'SALUD': 'HEALTH',
  'ESCUDO': 'SHIELD',
  'BALAS': 'AMMO',
  'PIÑATAS': 'PIÑATAS',
  'PEGAJOSAS': 'STICKIES',
  'BAJAS': 'KILLS',
  'ASIST.': 'ASSISTS',
  'REV.': 'REVIVES',
  'CAÍDAS': 'DOWNS',
  'GANADO': 'GAINS',
  'RÉCORD:': 'BEST:',
  '¡TORTA!': 'CAKE!',
  '¡UN VOLADOR! ¡MUÉVETE!': 'A FLYER! MOVE!',
  '¡CAÍSTE! QUE TE LEVANTEN': 'YOU FELL! GET UP',
  'VUELVES LA PRÓXIMA OLEADA': 'YOU ARE BACK NEXT WAVE',
  'SIN BALAS': 'NO BULLETS',
  'RECARGA': 'RELOAD',
  'PIÑATA': 'PIÑATA',
  'PEGAJOSA': 'STICKY',
  'JUGANDO': 'PLAYING',
  'LISTO': 'READY',
  'CERRAR': 'CLOSE',
  'SALIR': 'LEAVE',
  'MARCADOR': 'SCOREBOARD',
  'CONTROLES': 'CONTROLS',
  'UNIRME': 'JOIN ME',
  '¡ENTRAR!': 'COME IN!',
  'EMPEZAR': 'START',
  'PAUSA': 'PAUSED',
  'JUGADOR': 'PLAYER',
  'HORDA': 'HORDE',
  'CAÑÓN': 'CANYON',
  'BOTAS': 'BOOTS',
  'BIGOTE': 'MUSTACHE',
  'CUELLO': 'COLLAR',
  'ACCIÓN': 'ACTION',
  'MIRAR': 'LOOK',
  'MIRA': 'AIM',
  'VIBRAR': 'VIBRATE',
  'INVERTIR': 'INVERT',
  'FÁCIL': 'EASY',
  'NORMAL': 'NORMAL',
  'DIFÍCIL': 'HARD',
  'HEROICO': 'HEROIC',
  'AMIGOS: NO LASTIMAR': 'FRIENDS: NO HURTING',
  'AMIGOS: SÍ LASTIMAR': 'FRIENDS: YES HURTING',
  'VACÍO': 'EMPTY',
  'NADIE TODAVÍA': 'NOBODY YET',
  'TÚ': 'YOU',
  'TI': 'YOU',
  'TE DESANGRASTE': 'YOU BLED OUT',
  '¡PICOSO!': 'SPICY!',
  'NO TE ALCANZA': 'YOU CANNOT AFFORD IT',
  '✶ PIÑATA': '✶ PARTY CRACKER',
  '◆ PEGAJOSA': '◆ STICKY',
  '¡A DARLE!': "LET'S GO!",
  '¡ZAS!': 'SLICE!',
  '¡ARMA!': 'WEAPON!',
  '¡PARQUE!': 'AMMO!',
  'MUNICIÓN': 'AMMO',
  '¡SALSA BRAVA!': 'SALSA BRAVA!',
  '¡OTRO BARRIL!': 'ANOTHER BARREL!',
  '¡PIÑATAS!': 'PIÑATAS!',
  '¡AGUA VA!': 'WATER COMING!',
  '¡CHARCO DE SALSA!': 'POOL OF SALSA!',
  '¡SUPERCOMBINADO!': 'SUPERCOMBO!',
  '¡TE APLASTARON!': 'YOU GOT RUN OVER!',
  'LA BUFADORA': 'THE BLOWHOLE',
  '¡LA BUFADORA!': 'THE BLOWHOLE!',
  '¡CAÍSTE!': 'YOU FELL!',
  'RACHA': 'STREAK',
  'MANTÉN X': 'HOLD X',
  'MANTÉN ACCIÓN': 'HOLD ACTION',
  'MANTÉN E': 'HOLD E',
  'LEVANTA A': 'REVIVE',
  'AGARRA': 'TAKE',
  'BAJAR': 'GET OUT',
  '¡NUEVO LOOK:': 'NEW LOOK:',
  '¡DESBLOQUEADO:': 'UNLOCKED:',
  '¡AHÍ VOY!': 'HERE I COME!',
  '¡ÁGUILA!': 'EAGLE!',
  'ENTRÓ': 'JOINED',
  'SALIÓ': 'LEFT',
  'CAYÓ': 'FELL',
  'SE DESANGRÓ': 'BLED OUT',
  'LEVANTÓ A': 'REVIVED',
  'SE COMPRÓ UN ELOTE': 'BOUGHT CORN',
  'AGARRÓ': 'TOOK',
  'CONECTANDO…': 'CONNECTING…',
  'RIFLE DE ASALTO': 'ASSAULT RIFLE',
  'PISTOLA': 'HANDGUN',
  'PISTOLA DE CHISPAS': 'SPARK PISTOL',
  'REVÓLVER': 'REVOLVER',
  'LAS CUATES': 'TWIN SMGS',
  'LA CHATA': 'MAULER',
  'CLAVADORA': 'SPIKE RIFLE',
  'RIFLE DE PLASMA': 'PLASMA RIFLE',
  'CARABINA': 'CARBINE',
  'RIFLE AGUJÓN': 'NEEDLE RIFLE',
  'TRABUCO': 'GRENADE LAUNCHER',
  'LANZALLAMAS': 'FLAMETHROWER',
  'HAZ DE LUZ': 'FOCUS BEAM',
  'CAÑÓN DE ÁCIDO': 'ACID CANNON',
  'ARPÓN': 'SKEWER',
  'PISTOLA DE RAYOS': 'RAY GUN',
  'RECORTADA INCENDIARIA': 'INCENDIARY SAWED-OFF',
  'ESCOPETA': 'SHOTGUN',
  'FRANCOTIRADOR': 'SNIPER',
  'LANZACOHETES': 'ROCKET LAUNCHER',
  'LANZACHISPAS': 'SPARK THROWER',
  'AGUJAS': 'NEEDLES',
  'RIFLE DE RÁFAGA': 'BURST RIFLE',
  'LA ESCOPETITA': 'THE DOUBLE-BARREL',
  'SOBREESCUDO': 'OVERSHIELD',
  'ESCUDO BURBUJA': 'BUBBLE SHIELD',
  'REGENERADOR': 'REGENERATOR',
  'DRENAJE': 'POWER DRAIN',
  'MACHETE DE ENERGÍA': 'ENERGY MACHETE',
  'CARABINA': 'CARBINE',
  'CAÑÓN LÁSER': 'LASER CANNON',
  'MARTILLO DE GRAVEDAD': 'GRAVITY HAMMER',
  'AMETRALLADORA': 'MACHINE GUN',
  'BIEN PARADO': 'STANDING TALL',
  'ESCUDO DE PLATA': 'SILVER SHIELD',
  'EL MEROMERO': 'TOP DOG',
  'CAMBIAR POR': 'SWAP FOR',
  'AGARRAR': 'PICK UP',
  'SOLTASTE': 'DROPPED',
  'SOLTÓ': 'DROPPED',
  'ÚLTIMA ARMA': 'LAST GUN',
  'CONDUCIENDO': 'DRIVING',
  'EN LA TORRETA': 'ON THE TURRET',
  'COPILOTO': 'SHOTGUN SEAT',
  'DE COPILOTO': 'RIDING SHOTGUN',
  'VA DE COPILOTO': 'RIDES SHOTGUN',
  'CONDUCIR': 'DRIVE',
  'TORRETA': 'GUNNER',
  '¡BUEN PERRO!': 'GOOD DOG!',
  'TRAJO SALUD': 'BROUGHT HEALTH',
  'TRAJO PARQUE': 'BROUGHT AMMO',
  'PATEAR BARRIL': 'KICK BARREL',
  'OTRO BARRIL': 'ANOTHER BARREL',
  'TIRAR SALSA': 'POUR SALSA',
  'SALSA LLENA': 'SALSA FULL',
  'SALSA BRAVA': 'HOT SALSA',
  'PARQUE': 'AMMO',
  'Ya comiste este round': 'Already ate this wave',
  '¡Elote y balas!': 'Corn and bullets!',
  'BONO DE HOY YA COBRADO': "TODAY'S BONUS ALREADY PAID",
  '¡CABALLOS DE AGUA!': 'WATER HORSES!',
  'PAGA': 'PAYS',
  '¡VÁMONOS!': "LET'S GO!",
  '¡DE PIE!': 'UP AGAIN!',
  '¡OTRA VEZ!': 'AGAIN!',
  'LA BUFADORA…': 'THE BLOWHOLE…',
  'CAE LA NOCHE…': 'NIGHT FALLS…',
  '¡ELOTES!': 'CORN!',
  '¡ESQUITES!': 'CORN CUP!',
  '¡ELOTES CALIENTITOS!': 'HOT CORN!',
  '¡CON CHILE Y LIMÓN!': 'WITH CHILI AND LIME!',
  '¡PÁSELE, PÁSELE!': 'STEP RIGHT UP!',
  '¡HAY ELOTES!': 'FRESH CORN!',
  'RADIO ORBITAL · CÓDIGO': 'ORBITAL RADIO · CODE',
  'SIN MUNICIÓN ORBITAL': 'NO ORBITAL AMMO',
  'CÓDIGO ORBITAL': 'ORBITAL CODE',
  '¡EL PILAR DE OTOÑO!': 'THE PILLAR OF AUTUMN!',
  'EL PILAR DE OTOÑO': 'THE PILLAR OF AUTUMN',
  'BOMBARDEO': 'BOMBARDMENT',
};

// Longer phrases first, so "EN LA CANCHA" is not chewed up by "LA" or "EN".
const PHRASES = Object.keys(ES_EN).sort((a, b) => b.length - a.length).map((es) => [es, ES_EN[es]]);

// The English for a Spanish string, or null when there is nothing to say.
export function t(s) {
  if (typeof s !== 'string' || !s) return null;
  const direct = ES_EN[s];
  if (direct) return direct;
  // a number in the middle: "¡OLEADA 3 LIMPIA!" -> look it up with the number blanked out
  const blanked = s.replace(/\d+/g, '#');
  if (blanked !== s) {
    const key = Object.keys(ES_EN).find((k) => k.replace(/\d+/g, '#') === blanked);
    if (key) return ES_EN[key].replace(/\d+/g, (n) => s.match(new RegExp(n))[0]);
  }
  let out = s;
  for (const [es, en] of PHRASES) {
    if (!/\s/.test(es)) out = out.replace(new RegExp(`(?<![\\p{L}])${esc(es)}(?![\\p{L}])`, 'gu'), en);
    else out = out.replace(new RegExp(esc(es), 'gu'), en);
  }
  return out === s ? null : out;
}

// ---- the tooltip itself. One host, one delegated listener, no per-element wiring.
export function mountTooltips(root) {
  if (!root) return () => {};
  const host = document.createElement('div');
  host.className = 'elh-tip';
  host.setAttribute('role', 'tooltip');
  host.id = 'elh-tip-' + Math.random().toString(36).slice(2, 8);
  host.hidden = true;
  // Inside the room, not on the body: the room paints over anything the page puts beside it (a tooltip on the
  // body sat under the game and never showed). React does not own this node; the cleanup below takes it away.
  (root.appendChild ? root : document.body).appendChild(host);
  let current = null, touchTimer = 0, touchHeld = false; // touchHeld: a tap is showing it, and only its timer may take it away
  const isEn = () => root.dataset?.lang === 'en';

  const place = (el) => {
    const r = el.getBoundingClientRect();
    host.style.visibility = 'hidden';
    host.hidden = false;
    const w = host.offsetWidth, h = host.offsetHeight;
    let x = r.left + r.width / 2 - w / 2;
    let y = r.top - h - 8;
    if (y < 2) y = r.top + r.height + 8;   // no room above: put it under
    x = Math.max(4, Math.min(window.innerWidth - w - 4, x)); y = Math.max(2, y);
    const box = host.offsetParent ? host.offsetParent.getBoundingClientRect() : { left: 0, top: 0 }; // its offsets are the room's, not the page's
    host.style.left = (x - box.left) + 'px';
    host.style.top = (y - box.top) + 'px';
    host.style.visibility = 'visible';
  };
  const show = (el) => {
    if (isEn()) { hide(); return; }
    const en = el.getAttribute('data-en');
    if (!en) return;
    // A seat change (or any other changing action) invalidates the old translation.
    labelObserver?.disconnect();
    labelObserver?.observe(el, { attributes:true, attributeFilter:['data-en'] });
    current = el;
    host.textContent = en;
    host.hidden = false;
    el.setAttribute('aria-describedby', host.id);
    place(el);
  };
  const hide = () => {
    labelObserver?.disconnect();
    touchHeld = false; clearTimeout(touchTimer);
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    host.hidden = true;
    host.textContent = '';
  };
  const obs = typeof MutationObserver !== 'undefined' && root.nodeType === 1
    ? new MutationObserver(() => { if (isEn()) hide(); })
    : null;
  obs?.observe(root, { attributes: true, attributeFilter: ['data-lang'] });
  const labelObserver = obs && new MutationObserver(hide);
  // A finger fires over, down, up and out in one go: the out would take away what the tap just showed, so a touch
  // pointer never hides anything. Only its timer (or a scroll) does.
  const over = (e) => { if (e.pointerType === 'touch' || touchHeld) return; const el = e.target.closest?.('[data-en]'); if (el) show(el); else if (!e.relatedTarget?.closest?.('[data-en]')) hide(); };
  const out = (e) => { if (e.pointerType === 'touch' || touchHeld) return; if (current && !current.contains(e.relatedTarget)) hide(); };
  const focus = (e) => { const el = e.target.closest?.('[data-en]'); if (el) show(el); };
  const blur = (e) => { if (touchHeld) return; if (current && current.contains(e.target)) hide(); };
  // on a phone there is no hover: a tap shows it for a couple of seconds. No preventDefault here:
  // the game's own touch controls must never be blocked by a tooltip.
  const tap = (e) => {
    if (e.pointerType === 'mouse' || isEn()) return;
    const el = e.target.closest?.('[data-en]');
    if (!el) return;
    touchHeld = true;
    show(el);
    clearTimeout(touchTimer);
    touchTimer = setTimeout(hide, 2600);
  };

  root.addEventListener('pointerover', over);
  root.addEventListener('pointerout', out);
  root.addEventListener('pointerdown', tap);
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  root.addEventListener('scroll', hide, true);
  return () => {
    clearTimeout(touchTimer);
    obs?.disconnect();
    labelObserver?.disconnect();
    root.removeEventListener('pointerover', over);
    root.removeEventListener('pointerout', out);
    root.removeEventListener('pointerdown', tap);
    root.removeEventListener('focusin', focus);
    root.removeEventListener('focusout', blur);
    root.removeEventListener('scroll', hide, true);
    host.remove();
  };
}
