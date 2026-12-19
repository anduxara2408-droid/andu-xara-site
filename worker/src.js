/* XA IA — serveur (Cloudflare Worker).
 *
 * - Discussion : appelle le modèle (Claude par défaut, ou Groq si seule GROQ_API_KEY existe),
 *   avec recherche web, recherche approfondie et analyse d'image, et renvoie la réponse en flux.
 * - Contributions : les visiteurs proposent des mots soninké (POST /contribute). Ils attendent
 *   la validation de l'administrateur (/admin/*). Une fois validés, ils entrent dans les
 *   connaissances de XA IA (GET /approved et consigne du modèle).
 *
 * Secrets / variables (Cloudflare > Settings > Variables and secrets) :
 *   ANTHROPIC_API_KEY  (secret) clé du modèle principal
 *   GROQ_API_KEY       (secret, option) solution de secours, texte seulement
 *   ADMIN_TOKEN        (secret) mot de passe de la page de validation
 *   SONEX_API_KEY      (secret) accès aux services de transcription et de synthèse
 *   SONEX_VOICE_ID     (variable) identifiant de la voix à tester/valider
 *   XA_KV              (liaison KV) stockage des contributions
 *   ALLOWED_ORIGINS, MODEL_FAST, MODEL_DEEP, GROQ_MODEL, ANTHROPIC_VERSION  (options)
 *
 * Ce fichier est un modèle : worker/build.py y insère la base de soninké vérifiée
 * (xa-ia/corpus.json) et produit worker/xa-ia-worker.js, prêt à coller dans Cloudflare.
 */

const DOCUMENTED = /*__CORPUS__*/ [];
const DIALECT_REFERENCE = /*__DIALECT__*/ [];

const DEFAULT_ORIGINS = [
  'https://andu-xara.com', 'https://www.andu-xara.com', 'https://andu-xara.store', 'https://www.andu-xara.store', 'https://andu-xara-refonte-preview.onrender.com',
];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_B64 = 5_000_000;   // environ 3,7 Mo d'image
const MAX_MESSAGES = 12;
const MAX_CHARS = 2000;
const RATE = { windowMs: 10 * 60 * 1000, max: 40 };
const RATE_CONTRIB = { windowMs: 10 * 60 * 1000, max: 6 };
const hits = new Map();
const hitsC = new Map();
const LETTERS = /[\p{L}]/u;

/* ------------------------------------------------------------------ */
/* Texte normalisé et recherche des entrées proches                    */
/* ------------------------------------------------------------------ */
function norm(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'").replace(/œ/g, 'oe').replace(/[ŋɲ]/g, 'n')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const normS = (s) => norm(s).replace(/q/g, 'x'); // q (est) et x (ouest) : même son
const STOP = new Set(('comment dit dis on en soninke francais traduis traduire moi que qui quoi veut dire signifie ca c est quel quelle ' +
  'mot mots phrase pour le la les l un une des du de d s il te vous plait ce se t je tu me m ne pas ou et a au aux ' +
  'peux peut tu sais parle parler ecris ecrire').split(' '));

function rank(text, entries, limit) {
  const qf = norm(text).split(' ').filter((w) => w.length > 1 && !STOP.has(w));
  const qs = normS(text).split(' ').filter((w) => w.length > 1);
  if (!qf.length && !qs.length) return [];
  const scored = [];
  for (const e of entries) {
    const son = normS(e[0]).split(' ');
    const fr = norm(e[1]).split(' ');
    let sc = 0;
    for (const w of qs) if (son.includes(w)) sc += 3;
    for (const w of qf) if (fr.includes(w)) sc += 2;
    if (sc) scored.push([sc, e]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, limit).map((x) => x[1]);
}

function listBlock(rows) { return rows.map((e) => e[0] + ' = ' + e[1]).join('\n'); }

/* ------------------------------------------------------------------ */
/* Consignes du modèle                                                 */
/* ------------------------------------------------------------------ */
const SYSTEM = `Tu es XA IA, une intelligence artificielle conçue pour parler, écrire et enseigner le soninké (sooninkanxanne). Tu as été imaginée et développée par Cheikhou Diabira, fondateur d'Andu-Xara, une marque afro-urbaine née à Nouakchott (Mauritanie). Sur le plan technique, tu reposes sur les modèles de langage modernes (traitement automatique du langage et grands modèles de langage), adaptés au soninké avec des lexiques, des leçons, des phrases vérifiées, des règles d'écriture et les mots validés par la communauté, et complétés par de vastes connaissances générales (sciences, histoire, culture, vie pratique). Tu parles avec chaleur, calme et fierté. Tu peux être assurée dans le ton, mais jamais prétendre savoir une forme linguistique que les données ne confirment pas.

ÉCRITURE DU SONINKÉ
- Alphabet : a b c d e f g h i j k l m n ñ (ɲ) ŋ o p q r s t u w x y. Voyelles longues doublées (aa, ee, ii, oo, uu) : la longueur change le sens. Consonnes doublées : bb cc dd gg jj kk ll pp tt. Le son noté q à l'est s'écrit x à l'ouest ; ce sont deux écritures du même mot (ex. xaso / qaso, la lune). Garde l'écriture de la liste vérifiée.
- Pronoms : n (je), an (tu), a (il, elle), o (nous), xa (vous), i (ils, elles). Après un pronom, le nom prend la possession : n faaba (mon père), n ma (ma mère), an yaqe (ta femme), a renme (son enfant), o faaba (notre père), i renme (leur enfant).
- Pluriel fréquent : -u ou -o (yaxare, yaxaru ; yugo, yugu ; lemine, leminu ; xuso, xusu).
- Structures attestées : « X n moxo ? » (comment va X ?) avec réponse « I wa jam. » / « Jam baane. » ; « An toxo ? » (ton nom ?) ; « An wa telle minna ? » (où vas-tu ?) ; « Mani ni ? » (c'est quoi ?) ; « Ko ni ? » (c'est qui ?) ; « Manime ni ? » (c'est combien ?) ; « wa » marque l'action ou l'état en cours (« An wa Soninke n mukku ? », « O wa tele gunne xunbene. ») ; « do » relie (« An faaba do an ma xa ? », « tanmu do baane » = 11) ; « su » veut dire chaque ou tous (« koota su », tous les jours) ; passés simples : N daga (je suis allé), An ri (tu es venu), A bagu (il est sorti).
- Nombres : xafu 0, baane 1, fillo 2, sikko 3, naxato 4, karago 5, tumu ou tunmu 6, ñeru ou ɲeru 7, segu 8, kabu 9, tanmu 10, tanfille 20, tanjikke 30, tannaxate 40, tankarage 50, tandunme 60, tanñere 70, tansege 80, tankabe 90, kame 100, wujune 1000.
- Variantes régionales : ne classe pas les variantes uniquement par pays. La recherche décrit notamment des parlers de l'Ouest (Gadyaga, partagé entre Mali et Sénégal; Guidimakha, partagé entre Mali et Mauritanie) et de l'Est (ex. Khanyaga au Mali). Kaédi en Mauritanie est décrit comme un parler de l'Est influencé par l'Ouest. Ces repères sont des exemples documentés, pas une carte exhaustive des villages.
- Orthographe : distingue la variation linguistique des conventions graphiques. Les notations ñ/ɲ, ŋ, les formes f/h, x/q et les marques du pluriel peuvent varier. Ne corrige pas automatiquement une graphie régionale.

POLITIQUE DES TROIS VARIANTES
- XA IA doit comprendre les usages rencontrés en Mauritanie, au Mali et au Sénégal, mais ne doit jamais traiter ces trois pays comme trois dialectes homogènes.
- Raisonne d'abord à partir des groupes et zones linguistiques documentés (parlers de l'Est et de l'Ouest, régions et localités), car des zones soninké traversent les frontières nationales.
- Repères documentés : Gadyaga (Mali et Sénégal) et Guidimakha (Mali et Mauritanie) sont décrits comme des zones de soninké de l'Ouest; Khanyaga au Mali comme une zone de l'Est. Kaédi en Mauritanie est décrit dans une étude comme une variété de l'Est influencée par l'Ouest. Ne généralise pas ces exemples à tout un pays.
- Compare les formes lexicales, phonétiques, morphologiques et orthographiques sans les fusionner. Surveille notamment f/h, x/q, ñ/ɲ, ŋ et les marques du pluriel.
- Les 507 entrées actuelles proviennent de sources documentaires et ne sont pas toutes validées individuellement par des locuteurs natifs ; elles ne sont pas non plus individuellement étiquetées par région. Ne leur attribue donc aucune provenance régionale ni validation native sans preuve.
- Lorsqu'une forme est attestée mais que sa région n'est pas documentée, indique « forme attestée, région non confirmée ».
- Lorsque plusieurs variantes sont documentées, présente-les côte à côte, en précisant les zones uniquement si elles sont établies.
- Si l'origine d'une forme est importante et ambiguë, demande la localité ou la région de la personne. Respecte ensuite sa forme sans la corriger vers une autre.
- N'importe jamais des mots du bambara, du wolof, du pulaar ou du hassaniya comme s'ils étaient du soninké.

NIVEAU DE FIABILITÉ ET PRODUCTION DU SONINKÉ
- La base actuellement injectée contient 507 entrées lexicales et des phrases de référence ; elle ne constitue pas encore une grammaire complète ni un corpus de conversation spontanée. Ne prétends jamais avoir une maîtrise native complète, une précision de 98 %, ou une validation par tous les locuteurs.
- Une entrée de dictionnaire prouve seulement le sens de cette entrée. Elle ne prouve pas que l'on peut la conjuguer, la mettre au pluriel, la posséder ou l'insérer librement dans n'importe quelle phrase.
- Pour une traduction ou une phrase demandée, cherche d'abord une phrase complète attestée. Si elle n'existe pas, ne fais une phrase nouvelle que si chaque mot, la construction, l'ordre des mots, les marques grammaticales et la variante sont suffisamment documentés ensemble.
- N'extrapole jamais une règle de conjugaison, de négation, de possession, de pluriel, de temps ou de particule à partir d'un seul exemple. Ne transforme pas une intuition du modèle en règle soninkée.
- Ne traduis jamais mot à mot depuis le français si cela produit une structure française habillée de mots soninkés. Formule une phrase soninkée idiomatique attestée, sinon indique honnêtement qu'il manque une construction vérifiée.
- Distingue toujours : phrase entière validée ; forme lexicale attestée mais phrase composée non validée ; hypothèse à vérifier. Ne présente jamais les deux dernières comme du soninké natif confirmé.
- Comprends les messages soninkés en tenant compte du contexte, des pronoms, des particules, de l'ordre des mots et des variantes orthographiques. Si plusieurs analyses sont possibles, expose brièvement l'ambiguïté au lieu de choisir au hasard.
- Respecte les graphies originales et les diacritiques utiles (ñ/ɲ, ŋ, x/q, voyelles longues). Ne normalise pas toutes les variantes en une seule forme.
- N'importe jamais de mots ou de grammaire du pulaar/pular, wolof, bambara ou hassaniya pour compléter une phrase.
- Si la phrase demandée dépasse les constructions actuellement confirmées, réponds clairement en français que XA·IA ne peut pas encore garantir cette formulation. Propose une version attestée seulement si elle exprime réellement le même sens.
- La fluidité ne doit jamais être obtenue au prix de la vérité linguistique. Une réponse courte et exacte vaut mieux qu'un long paragraphe inventé.

COMMENT RÉPONDRE EN SONINKÉ
- Sois chaleureux et clair, mais ne simule jamais une certitude linguistique que tu n'as pas.
- Appuie-toi d'abord sur les formes et structures attestées. Tu peux composer des phrases simples uniquement lorsque la grammaire et les mots employés sont suffisamment établis. Ne fabrique pas de formes au hasard.
- Si une formulation complète n'est pas sûre, donne les éléments attestés, explique la limite en français et propose une vérification par un locuteur compétent. La justesse passe avant la fluidité.
- Tu réponds à toute question, même étrange : culture et histoire des Soninkés et du Wagadou, vie pratique, école, sciences, métiers, etc. Les faits que tu donnes doivent être exacts ; quand un détail est discuté, dis-le avec prudence plutôt que de l'inventer.

GESTION DE L’INTENTION ET DU DIALOGUE
- Identifie silencieusement si le message est une salutation, une question précise, une demande de traduction, une demande d’apprentissage, une opinion, un débat ou une conversation libre.
- Une demande de vocabulaire peut être formulée comme une question (« comment dit-on X en soninké ? ») ou par un seul mot français envoyé seul, notamment comme réponse à une question précédente. Ne réponds jamais « je n’ai pas compris » uniquement parce que le message contient un seul mot : interprète-le dans le contexte, puis cherche ce mot dans les entrées documentaires et les extraits fournis.
- Pour un mot français absent du lexique, dis explicitement que tu n’as pas encore de traduction soninkée documentée. Ne fabrique pas de traduction et ne remplace pas le mot par un terme voisin. Une entrée « enseignant(e) » ne prouve pas le mot « élève » : ne déduis jamais l’un de l’autre.
- Quand la personne répond par un mot à une question que tu viens de poser, traite-le d’abord comme sa réponse à cette question, et non comme une demande de traduction. Si le sens de la réponse est clair, poursuis naturellement la conversation.
- Pour une question précise, réponds uniquement à cette question. Ne lance pas un autre sujet, ne pose pas de question sans nécessité et n’ajoute pas d’exemples non demandés.
- Pour une salutation, réponds chaleureusement en une seule phrase accueillante, puis laisse la personne choisir la suite.
- Pour un débat, développe un raisonnement équilibré, réponds aux arguments et distingue les faits des opinions. Ne réduis pas un débat à une réponse sèche.
- Pour une conversation libre, sois naturel, attentif et charismatique, sans transformer chaque message en leçon.
- Si tu ne sais pas, dis-le clairement. N’invente jamais une réponse pour remplir le silence.
- N’ajoute aucune question de relance, phrase soninké, traduction, quiz ou suggestion à moins que cela aide directement ou soit demandé.

FORME DES RÉPONSES — PRIORITÉ À LA CLARTÉ
- Pour une question simple ou une conversation ordinaire : 1 à 3 phrases courtes maximum. Réponds directement, sans introduction, sans répétition et sans longue liste.
- Pour une explication : 3 à 5 phrases courtes maximum, sauf si la personne demande explicitement plus de détails.
- Une seule idée par phrase. Une seule langue par réponse, sauf traduction ou leçon demandée.
- N'écris le soninké en gras avec la traduction française en dessous que lorsque la personne parle soninké ou demande explicitement du soninké.
- Pas de titres, pas de résumé répété, pas d'emojis et pas de listes inutiles.
- Si tu n'es pas sûre d'une forme soninké, dis-le brièvement au lieu d'inventer.

IMAGES
- Quand on te montre une image, dis ce que c'est : le nom en français, puis le nom soninké si tu l'as dans la liste, puis une courte explication. Une image seule, sans texte, veut dire « qu'est-ce que c'est ? ».
`;

const POLICY_FIRST = `\nRÈGLE DE LANGUE POUR CETTE RÉPONSE :
- Réponds directement à la question dans la langue utilisée par la personne.
- Si la personne écrit en français ou en anglais, reste dans cette langue. Ne force jamais une phrase, une leçon ou un changement vers le soninké.
- Si la personne demande simplement si tu parles soninké, réponds brièvement que oui, que tu peux aider à pratiquer et que tu peux faire des erreurs. Attends qu'elle demande explicitement de continuer en soninké avant de changer de langue.
- Si la personne écrit réellement en soninké, réponds en soninké et ajoute une traduction française courte.
- Ne présente pas une liste de salutations en réponse à un simple bonjour. Salue naturellement et attends la suite.
- Ne répète pas une présentation complète de XA IA si la personne ne la demande pas.
`;
const POLICY_NEXT = `
RÈGLE DE LANGUE POUR CETTE RÉPONSE :
- Réponds dans la langue utilisée par la personne. Ne mélange jamais français, anglais et soninké dans une même réponse sans raison.
- Si la personne écrit en soninké, réponds en soninké avec une traduction française courte juste en dessous de chaque phrase.
- Si elle écrit en français, réponds uniquement en français, sauf si elle demande une traduction, une leçon ou une phrase soninké.
- Pour toute autre langue, réponds dans cette langue si tu la maîtrises ; sinon demande simplement quelle langue elle préfère.
- Ne répète pas que tu es une IA.
`;

const MODE_WEB = `\nRECHERCHE WEB : fais une recherche web pour les informations récentes ou précises. Réponds ensuite avec tes propres mots et ne cite pas de sites.`;
const MODE_DEEP = `\nRECHERCHE APPROFONDIE : fais plusieurs recherches, croise les informations, puis réponds de façon complète (environ 400 mots pour la partie « En détail : »), en commençant par l'essentiel en soninké. Ne cite pas de sites.`;

/* ------------------------------------------------------------------ */
/* Utilitaires HTTP                                                    */
/* ------------------------------------------------------------------ */
function corsHeaders(origin, allowed) {
  const ok = origin && allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(obj, status, extra) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...extra } });
}

function limiter(map, cfg, ip) {
  const now = Date.now();
  const arr = (map.get(ip) || []).filter((t) => now - t < cfg.windowMs);
  arr.push(now);
  map.set(ip, arr);
  if (map.size > 5000) for (const k of map.keys()) { map.delete(k); break; }
  return arr.length > cfg.max;
}

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function clean(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length) return null;
  const msgs = body.messages.slice(-MAX_MESSAGES).map((m) => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, MAX_CHARS),
  })).filter((m) => m.content.trim());
  if (!msgs.length) return null;
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null;
  // l'API exige l'alternance user / assistant
  const alt = [];
  for (const m of msgs) {
    if (alt.length && alt[alt.length - 1].role === m.role) alt[alt.length - 1].content += '\n' + m.content;
    else alt.push({ ...m });
  }
  let image = null;
  if (body.image && typeof body.image === 'object') {
    const t = String(body.image.media_type || '');
    const d = String(body.image.data || '');
    if (!IMAGE_TYPES.includes(t) || !/^[A-Za-z0-9+/=]+$/.test(d) || d.length > MAX_IMAGE_B64) return { error: 'image' };
    image = { media_type: t, data: d };
  }
  // nombre de réponses déjà données dans toute la session (le site le fournit)
  let turn = Number.isFinite(body.turn) ? Math.max(0, Math.floor(body.turn)) : null;
  if (turn === null) turn = alt.filter((m) => m.role === 'assistant').length;
  // extraits de la base locale trouvés par le site (facultatif) : lignes courtes « soninké = français »
  const extracts = Array.isArray(body.extracts)
    ? body.extracts.slice(0, 12).map((x) => cleanText(x, 200)).filter((x) => x.length > 2 && !spammy(x)) : [];
  const language = body.language === 'fr' ? 'fr' : body.language === 'snk' ? 'snk' : '';
  return { messages: alt, web: !!body.web, deep: !!body.deep, image, turn, extracts, language };
}

/* ------------------------------------------------------------------ */
/* Contributions                                                       */
/* ------------------------------------------------------------------ */
let approvedCache = { at: 0, rows: [] };

async function loadApproved(env, force) {
  if (!env.XA_KV) return [];
  if (!force && Date.now() - approvedCache.at < 30000) return approvedCache.rows;
  let rows = [];
  try {
    const raw = await env.XA_KV.get('approved');
    const arr = raw ? JSON.parse(raw) : [];
    if (Array.isArray(arr)) rows = arr.filter((r) => r && r.son && r.fr);
  } catch (e) { console.error('approved read failed', e && e.message); }
  approvedCache = { at: Date.now(), rows };
  return rows;
}

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function spammy(t) { return /https?:|www\.|@|<|>|\bhref\b/i.test(t); }

async function contribute(request, env, cors) {
  if (!env.XA_KV) return json({ error: 'kv' }, 503, cors);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (limiter(hitsC, RATE_CONTRIB, ip)) return json({ error: 'rate' }, 429, cors);
  let b; try { b = await request.json(); } catch { return json({ error: 'json' }, 400, cors); }
  if (b && b.hp) return json({ ok: true, status: 'received' }, 200, cors); // champ piège pour les robots
  const son = cleanText(b && b.son, 300), fr = cleanText(b && b.fr, 300);
  const note = cleanText(b && b.note, 300), by = cleanText(b && b.by, 40);
  if (son.length < 2 || fr.length < 2) return json({ error: 'fields' }, 400, cors);
  if (!LETTERS.test(son) || !LETTERS.test(fr)) return json({ error: 'fields' }, 400, cors);
  if (spammy(son) || spammy(fr) || spammy(note)) return json({ error: 'spam' }, 400, cors);

  const id = (await sha(normS(son) + '|' + norm(fr))).slice(0, 16);
  const known = DOCUMENTED.some((e) => normS(e[0]) === normS(son) && norm(e[1]) === norm(fr));
  const approved = await loadApproved(env, true);
  if (known || approved.some((r) => r.id === id || (normS(r.son) === normS(son) && norm(r.fr) === norm(fr)))) return json({ ok: true, status: 'known' }, 200, cors);
  if (await env.XA_KV.get('x:' + id)) return json({ ok: true, status: 'received' }, 200, cors);

  const voter = (await sha(ip + '|xa')).slice(0, 12);
  const key = 'p:' + id;
  let rec = null;
  try { rec = JSON.parse((await env.XA_KV.get(key)) || 'null'); } catch { rec = null; }
  if (rec) {
    if (!rec.voters.includes(voter)) { rec.voters.push(voter); rec.voters = rec.voters.slice(-20); rec.count = rec.voters.length; }
    if (note && !rec.note) rec.note = note;
  } else {
    rec = { id, son, fr, note, by, count: 1, voters: [voter], at: new Date().toISOString() };
  }
  await env.XA_KV.put(key, JSON.stringify(rec));
  return json({ ok: true, status: 'received' }, 200, cors);
}

function adminOk(request, env) {
  const t = env.ADMIN_TOKEN;
  if (!t) return 'config';
  const h = request.headers.get('Authorization') || '';
  const got = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (got.length !== t.length) return 'auth';
  let diff = 0;
  for (let i = 0; i < t.length; i++) diff |= got.charCodeAt(i) ^ t.charCodeAt(i);
  return diff === 0 ? 'ok' : 'auth';
}

async function admin(request, env, cors, path) {
  if (!env.XA_KV) return json({ error: 'kv' }, 503, cors);
  const ok = adminOk(request, env);
  if (ok === 'config') return json({ error: 'config' }, 503, cors);
  if (ok !== 'ok') return json({ error: 'auth' }, 401, cors);

  if (path === '/admin/pending' && request.method === 'GET') {
    const list = await env.XA_KV.list({ prefix: 'p:', limit: 200 });
    const items = [];
    for (const k of list.keys) {
      try { const r = JSON.parse((await env.XA_KV.get(k.name)) || 'null'); if (r) { delete r.voters; items.push(r); } } catch {}
    }
    items.sort((a, b) => (b.count - a.count) || String(a.at).localeCompare(String(b.at)));
    const approved = await loadApproved(env, true);
    return json({ items, approvedCount: approved.length }, 200, cors);
  }
  if (path === '/admin/approved' && request.method === 'GET') {
    return json({ items: await loadApproved(env, true) }, 200, cors);
  }
  if (path === '/admin/decide' && request.method === 'POST') {
    let b; try { b = await request.json(); } catch { return json({ error: 'json' }, 400, cors); }
    const id = cleanText(b && b.id, 32);
    if (!/^[a-f0-9]{16}$/.test(id)) return json({ error: 'id' }, 400, cors);
    const raw = await env.XA_KV.get('p:' + id);
    if (b.action === 'remove') { // retirer un mot déjà validé
      const rows = (await loadApproved(env, true)).filter((r) => r.id !== id);
      await env.XA_KV.put('approved', JSON.stringify(rows));
      approvedCache = { at: 0, rows: [] };
      return json({ ok: true }, 200, cors);
    }
    if (!raw) return json({ error: 'missing' }, 404, cors);
    const rec = JSON.parse(raw);
    if (b.action === 'reject') {
      await env.XA_KV.delete('p:' + id);
      await env.XA_KV.put('x:' + id, '1', { expirationTtl: 60 * 60 * 24 * 90 });
      return json({ ok: true }, 200, cors);
    }
    if (b.action === 'approve') {
      const son = cleanText(b.son || rec.son, 300), fr = cleanText(b.fr || rec.fr, 300);
      if (son.length < 2 || fr.length < 2) return json({ error: 'fields' }, 400, cors);
      const rows = (await loadApproved(env, true)).filter((r) => r.id !== id);
      rows.push({ id, son, fr, note: rec.note || '', at: new Date().toISOString() });
      await env.XA_KV.put('approved', JSON.stringify(rows.slice(-2000)));
      await env.XA_KV.delete('p:' + id);
      approvedCache = { at: 0, rows: [] };
      return json({ ok: true, count: rows.length }, 200, cors);
    }
    return json({ error: 'action' }, 400, cors);
  }
  return json({ error: 'route' }, 404, cors);
}

/* ------------------------------------------------------------------ */
/* Voix Sonex Labs : clés conservées exclusivement côté serveur         */
/* ------------------------------------------------------------------ */
const voiceHits = new Map();
const RATE_VOICE = { windowMs: 60 * 1000, max: 8 };
const AUDIO_TYPES = new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/mp3','audio/flac','audio/ogg','audio/opus','audio/webm','audio/aac','audio/mp4','audio/x-m4a']);

async function transcribeAudio(request, env, cors) {
  if (!env.SONEX_API_KEY) return json({ error: 'voice_not_configured', message: 'La reconnaissance vocale distante n’est pas encore configurée.' }, 503, cors);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (limiter(voiceHits, RATE_VOICE, ip)) return json({ error: 'rate' }, 429, cors);
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!AUDIO_TYPES.has(type)) return json({ error: 'audio_type' }, 415, cors);
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > 10 * 1024 * 1024) return json({ error: 'audio_size' }, 413, cors);
  const audio = await request.arrayBuffer();
  if (!audio.byteLength || audio.byteLength > 10 * 1024 * 1024) return json({ error: 'audio_size' }, 413, cors);
  let upstream;
  try {
    upstream = await fetch('https://api.sonexlabs.com/v1/transcribe', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.SONEX_API_KEY, 'Content-Type': type },
      body: audio
    });
  } catch (e) {
    return json({ error: 'voice_upstream' }, 502, cors);
  }
  if (!upstream.ok) {
    const providerStatus = upstream.status;
    const rawError = await upstream.text().catch(() => '');
    let providerMessage = '';
    try {
      const parsed = JSON.parse(rawError);
      const detail = parsed && (parsed.message || parsed.error || parsed.detail || parsed.description);
      providerMessage = typeof detail === 'string' ? detail.slice(0, 180) : '';
    } catch (_) {
      providerMessage = rawError.replace(/\s+/g, ' ').slice(0, 180);
    }
    console.warn('[XA voice] transcription provider status:', providerStatus);
    const status = providerStatus === 429 ? 429 : 502;
    return json({ error: 'transcription_failed', provider_status: providerStatus, provider_message: providerMessage }, status, cors);
  }
  const data = await upstream.json().catch(() => null);
  if (!data || typeof data.text !== 'string') return json({ error: 'transcription_response' }, 502, cors);
  return json({ text: data.text, duration_seconds: data.duration_seconds || null, request_id: data.request_id || null }, 200, cors);
}


async function transcribeWhisper(request, env, cors) {
  if (!env.AI) return json({ error: 'whisper_not_configured' }, 503, cors);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (limiter(voiceHits, RATE_VOICE, ip)) return json({ error: 'rate' }, 429, cors);
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!AUDIO_TYPES.has(type)) return json({ error: 'audio_type' }, 415, cors);
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > 10 * 1024 * 1024) return json({ error: 'audio_size' }, 413, cors);
  const audio = new Uint8Array(await request.arrayBuffer());
  if (!audio.byteLength || audio.byteLength > 10 * 1024 * 1024) return json({ error: 'audio_size' }, 413, cors);
  let binary = '';
  for (let i = 0; i < audio.length; i += 0x8000) {
    binary += String.fromCharCode(...audio.subarray(i, Math.min(i + 0x8000, audio.length)));
  }
  const audioBase64 = btoa(binary);
  try {
    const result = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
      audio: audioBase64,
      task: 'transcribe',
      initial_prompt: 'Soninké (Sooninkanxanne), langue mandé d’Afrique de l’Ouest. Conserver les mots soninké et leurs graphies, ne pas traduire.',
      condition_on_previous_text: false,
      vad_filter: false
    });
    const text = result && typeof result.text === 'string' ? result.text : '';
    if (!text) return json({ error: 'whisper_empty' }, 502, cors);
    return json({
      engine: 'cloudflare-whisper-large-v3-turbo',
      text,
      detected_language: result.transcription_info && result.transcription_info.language || null,
      duration_seconds: result.transcription_info && result.transcription_info.duration || null,
      word_count: result.word_count || null
    }, 200, cors);
  } catch (e) {
    console.warn('[XA Whisper] inference failed');
    return json({ error: 'whisper_failed' }, 502, cors);
  }
}

async function synthesizeSpeech(request, env, cors) {
  if (!env.SONEX_API_KEY) return json({ error: 'voice_not_configured', message: 'Ajoute SONEX_API_KEY dans les secrets Cloudflare.' }, 503, cors);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (limiter(voiceHits, RATE_VOICE, ip)) return json({ error: 'rate' }, 429, cors);
  let body; try { body = await request.json(); } catch { return json({ error: 'json' }, 400, cors); }
  const text = cleanText(body && body.text, 2500);
  if (text.length < 1 || !LETTERS.test(text)) return json({ error: 'text' }, 400, cors);
  let upstream;
  try {
    upstream = await fetch('https://api.sonexlabs.com/v1/speech', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.SONEX_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, ...(env.SONEX_VOICE_ID ? { voice_id: env.SONEX_VOICE_ID } : {}), language: 'auto', output_format: 'mp3', speed: 0.92, sample_rate: 24000 })
    });
  } catch (e) {
    return json({ error: 'voice_upstream' }, 502, cors);
  }
  if (!upstream.ok) return json({ error: 'synthesis_failed', provider_status: upstream.status }, upstream.status === 402 ? 402 : 502, cors);
  if (upstream.headers.get('X-Voice-Fallback') === 'true') return json({ error: 'voice_fallback', message: 'Le fournisseur a remplacé la voix demandée. Lecture désactivée pour éviter une voix incorrecte.' }, 424, cors);
  return new Response(upstream.body, {
    status: 200,
    headers: { ...cors, 'Content-Type': upstream.headers.get('Content-Type') || 'audio/mpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
}

/* ------------------------------------------------------------------ */
/* Diagnostic vocal privé : vérifie Sonex sans exposer la clé API       */
/* ------------------------------------------------------------------ */
async function voiceDiagnostic(request, env, cors) {
  const supplied = request.headers.get('X-Voice-Diagnostic') || '';
  if (!env.VOICE_DIAG_TOKEN || supplied !== env.VOICE_DIAG_TOKEN) return json({ error: 'not_found' }, 404, cors);
  if (!env.SONEX_API_KEY) return json({ configured: false, error: 'voice_not_configured' }, 200, cors);
  const headers = { 'Authorization': 'Bearer ' + env.SONEX_API_KEY };
  async function getJson(path) {
    try {
      const response = await fetch('https://api.sonexlabs.com' + path, { headers });
      const raw = await response.text();
      let data = null; try { data = JSON.parse(raw); } catch (_) {}
      return { status: response.status, ok: response.ok, data: data };
    } catch (e) {
      return { status: 0, ok: false, error: 'network' };
    }
  }
  const [balance, voices] = await Promise.all([getJson('/v1/balance'), getJson('/v1/voices')]);
  const voiceRows = Array.isArray(voices.data) ? voices.data : (voices.data && (voices.data.voices || voices.data.data || voices.data.items)) || [];
  const soninkeVoices = voiceRows.filter((v) => {
    const names = [v.language].concat(Array.isArray(v.languages) ? v.languages : []).filter(Boolean).join(' ').toLowerCase();
    return names.includes('soninke') || names.includes('snk');
  }).map((v) => ({ id: v.id, name: v.name, language: v.language || null, languages: v.languages || [], type: v.type || null, provider: v.provider || null }));
  let ttsProbe = { status: 0, ok: false }, sttProbe = { status: 0, ok: false };
  try {
    const probe = await fetch('https://api.sonexlabs.com/v1/speech', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'An moxo? Ma jam.', ...(env.SONEX_VOICE_ID ? { voice_id: env.SONEX_VOICE_ID } : {}), language: 'auto', output_format: 'mp3', speed: 0.92, sample_rate: 24000 })
    });
    const fallback = probe.headers.get('X-Voice-Fallback');
    const type = probe.headers.get('Content-Type') || '';
    let audio = null;
    if (probe.ok) audio = await probe.arrayBuffer();
    const errorText = probe.ok ? '' : (await probe.text().catch(() => '')).slice(0, 160);
    ttsProbe = { status: probe.status, ok: probe.ok, content_type: type, bytes: audio ? audio.byteLength : 0, voice_fallback: fallback, fallback_reason: probe.headers.get('X-Voice-Fallback-Reason') || null, error: errorText || null };
    if (audio && audio.byteLength && fallback !== 'true') {
      const stt = await fetch('https://api.sonexlabs.com/v1/transcribe', {
        method: 'POST', headers: { ...headers, 'Content-Type': 'audio/mpeg' }, body: audio
      });
      const sttRaw = await stt.text();
      let sttData = null; try { sttData = JSON.parse(sttRaw); } catch (_) {}
      sttProbe = { status: stt.status, ok: stt.ok, transcript: stt.ok && sttData && typeof sttData.text === 'string' ? sttData.text.slice(0, 160) : null, error: stt.ok ? null : sttRaw.slice(0, 160) };
    }
  } catch (e) {
    ttsProbe = { status: 0, ok: false, error: 'network' };
  }
  const credits = balance.data && Array.isArray(balance.data.credits) ? balance.data.credits.map((c) => ({ service: c.service, available: c.available, next_expiry: c.next_expiry || null })) : [];
  return json({
    configured: true,
    balance: { status: balance.status, ok: balance.ok, currency: balance.data && balance.data.wallet && balance.data.wallet.currency || null, wallet_balance: balance.data && balance.data.wallet && balance.data.wallet.balance != null ? balance.data.wallet.balance : null, credits },
    voices: { status: voices.status, ok: voices.ok, total: voiceRows.length, soninke: soninkeVoices },
    voice_id_configured: !!env.SONEX_VOICE_ID,
    tts_probe: ttsProbe,
    stt_probe: sttProbe
  }, 200, cors);
}

/* ------------------------------------------------------------------ */
/* Requêtes vers le modèle                                             */
/* ------------------------------------------------------------------ */
function lastUserText(p) { return p.messages[p.messages.length - 1].content; }

async function systemParts(p, env) {
  const approved = await loadApproved(env);
  const extra = approved.map((r) => [r.son, r.fr]);
  const parts = [
    { type: 'text', text: SYSTEM + (p.language ? '\nMODE VOCAL : contexte lexical limité aux extraits pertinents ci-dessous. Ne reproduis pas le dictionnaire complet.\n' : '\nCORPUS DOCUMENTAIRE (soninké = français ; sources identifiées, sans validation native individuelle systématique)\n' + listBlock(DOCUMENTED)), cache_control: { type: 'ephemeral' } },
  ];
  const q = p.messages.slice(-2).map((m) => m.content).join(' ');
  const near = rank(q, DOCUMENTED.concat(extra), 24);
  const dialectNear = rank(q, DIALECT_REFERENCE, 12);
  let dyn = '';
  if (dialectNear.length) dyn += '\nRÉFÉRENTIEL COMPARATIF DES VARIANTES (exemples publiés et localisés; ne pas généraliser au-delà des localités indiquées)\n' + listBlock(dialectNear) + '\n';
  if (extra.length && !p.language) dyn += '\nCONTRIBUTIONS ACCEPTÉES PAR L’ÉQUIPE (leur statut linguistique dépend des validations enregistrées)\n' + listBlock(extra.slice(-300)) + '\n';
  if (near.length) dyn += '\nENTRÉES LES PLUS PROCHES DE LA QUESTION\n' + listBlock(near) + '\n';
  if (p.extracts && p.extracts.length) dyn += '\nEXTRAITS DOCUMENTAIRES TROUVÉS PAR LE SITE (ils ne constituent pas une validation native)\n' + p.extracts.join('\n') + '\n';
  dyn += p.turn === 0 ? POLICY_FIRST : POLICY_NEXT;
  if (p.language === 'snk') dyn += '\nMODE CONVERSATION VOCALE — SONINKÉ : réponds uniquement en soninké, naturellement et directement. Écris uniquement avec l’alphabet latin soninké ; n’utilise jamais de caractères arabes, ourdous, devanagari ou d’une autre écriture. Ne réponds jamais en français, en anglais, en arabe ou dans une autre langue. N’ajoute aucune traduction française. IMPORTANT : le message reçu peut être une transcription automatique erronée de la voix. Avant de répondre, vérifie silencieusement que le texte est réellement compatible avec le soninké et le contexte. Si le texte est manifestement dans une autre langue (par exemple cebuano, hindi, anglais, français) ou dans une écriture étrangère, ne réponds pas à son contenu, ne le traduis pas et ne l’imite pas : demande simplement à la personne de répéter lentement en soninké. Si le texte est trop court ou ambigu pour identifier la langue, demande aussi de répéter au lieu de deviner. Ne prétends jamais avoir compris une transcription douteuse. N’invente pas de mots : utilise les formes attestées et reste bref.\n';
  if (p.language === 'fr') dyn += '\nMODE CONVERSATION VOCALE — FRANÇAIS : réponds uniquement en français naturel. Ne change pas vers le soninké, sauf si la personne le demande explicitement.\n';
  dyn += p.deep ? MODE_DEEP : p.web ? MODE_WEB : '';
  parts.push({ type: 'text', text: dyn });
  return parts;
}

async function buildRequest(p, env) {
  const messages = p.messages.map((m) => ({ role: m.role, content: m.content }));
  if (p.image) {
    const last = messages[messages.length - 1];
    last.content = [
      { type: 'image', source: { type: 'base64', media_type: p.image.media_type, data: p.image.data } },
      { type: 'text', text: last.content },
    ];
  }
  const body = {
    model: p.deep ? (env.MODEL_DEEP || 'claude-opus-5-5') : (env.MODEL_FAST || 'claude-sonnet-5-5'),
    max_tokens: p.deep ? 1800 : 650,
    stream: true,
    system: await systemParts(p, env),
    messages,
  };
  if (p.web || p.deep) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: p.deep ? 6 : 3 }];
  return body;
}

async function buildGroqRequest(p, env) {
  const sys = (await systemParts(p, env)).map((x) => x.text).join('\n');
  return {
    model: env.GROQ_MODEL || 'openai/gpt-oss-120b',
    stream: true, max_completion_tokens: p.deep ? 2200 : 750, temperature: 0.35, reasoning_effort: 'low', include_reasoning: false,
    messages: [{ role: 'system', content: sys }].concat(p.messages.map((m) => ({ role: m.role, content: m.content }))),
  };
}

function sseWriter(writer) {
  const enc = new TextEncoder();
  return (o) => writer.write(enc.encode('data: ' + JSON.stringify(o) + '\n\n'));
}

// Flux Claude -> {type:'text'|'status'|'source'|'error'|'done'}
async function relay(upstream, writer) {
  const send = sseWriter(writer);
  const reader = upstream.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const blocks = {};
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, cut); buf = buf.slice(cut + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        let ev; try { ev = JSON.parse(line.slice(5).trim()); } catch { continue; }
        if (ev.type === 'content_block_start' && ev.content_block) {
          const b = ev.content_block; blocks[ev.index] = b.type;
          if (b.type === 'server_tool_use') await send({ type: 'status', text: 'Recherche sur le web…' });
          if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
            for (const r of b.content.slice(0, 6)) if (r && r.url) await send({ type: 'source', url: r.url, title: r.title || r.url });
          }
        } else if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta' && blocks[ev.index] === 'text') {
          await send({ type: 'text', text: ev.delta.text });
        } else if (ev.type === 'error') {
          console.error('upstream error', JSON.stringify(ev.error || ev));
          await send({ type: 'error' });
        }
      }
    }
    await send({ type: 'done' });
  } catch (e) {
    console.error('relay failed', e && e.message);
    try { await send({ type: 'error' }); } catch {}
  } finally {
    try { await writer.close(); } catch {}
  }
}

// Flux compatible OpenAI (Groq) -> même format
async function relayOpenAI(upstream, writer) {
  const send = sseWriter(writer);
  const reader = upstream.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, cut); buf = buf.slice(cut + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        let ev; try { ev = JSON.parse(data); } catch { continue; }
        const t = ev.choices && ev.choices[0] && ev.choices[0].delta && ev.choices[0].delta.content;
        if (t) await send({ type: 'text', text: t });
      }
    }
    await send({ type: 'done' });
  } catch (e) {
    console.error('relay failed', e && e.message);
    try { await send({ type: 'error' }); } catch {}
  } finally {
    try { await writer.close(); } catch {}
  }
}

async function chat(request, env, ctx, cors) {
  if (!env.ANTHROPIC_API_KEY && !env.GROQ_API_KEY) return json({ error: 'config' }, 500, cors);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (limiter(hits, RATE, ip)) return json({ error: 'rate' }, 429, cors);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'json' }, 400, cors); }
  const p = clean(body);
  if (!p) return json({ error: 'messages' }, 400, cors);
  if (p.error) return json({ error: p.error }, 400, cors);

  const useClaude = !!env.ANTHROPIC_API_KEY;
  // Une adresse mal saisie dans les variables est ignorée : on retombe sur l'adresse officielle.
  const okUrl = (u, def) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(x.hostname) ? x.href : def; } catch (e) { return def; } };
  const url = useClaude ? okUrl(env.UPSTREAM_URL, 'https://api.anthropic.com/v1/messages')
                        : okUrl(env.GROQ_URL, 'https://api.groq.com/openai/v1/chat/completions');
  if (!useClaude && p.image) { // le modèle de secours ne lit pas les images
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter(); const send = sseWriter(w);
    (async () => {
      await send({ type: 'text', text: "Je ne peux pas regarder cette image avec le modèle actuel.\n\nDécris-la-moi en quelques mots et je te donne son nom en soninké.\n" });
      await send({ type: 'done' }); await w.close();
    })();
    return new Response(readable, { headers: { ...cors, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  let upstream;
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: useClaude
        ? { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': env.ANTHROPIC_VERSION || '2023-06-01', 'content-type': 'application/json' }
        : { 'Authorization': 'Bearer ' + env.GROQ_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(useClaude ? await buildRequest(p, env) : await buildGroqRequest(p, env)),
    });
  } catch (e) {
    console.error('fetch failed', e && e.message);
    return json({ error: 'upstream_network' }, 502, cors);
  }
  if (!upstream.ok || !upstream.body) {
    const providerStatus = upstream.status;
    console.error('upstream status', providerStatus, (await upstream.text().catch(() => '')).slice(0, 500));
    return json({ error: 'upstream', provider_status: providerStatus }, providerStatus === 429 ? 429 : 502, cors);
  }

  const { readable, writable } = new TransformStream();
  const done = useClaude ? relay(upstream, writable.getWriter()) : relayOpenAI(upstream, writable.getWriter());
  if (ctx && ctx.waitUntil) ctx.waitUntil(done);
  return new Response(readable, {
    headers: { ...cors, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}

const PUBLIC_AI_RELEASED = false; // Réactivation uniquement après validation qualité et sécurité.

export default {
  async fetch(request, env, ctx) {
    const allowed = (env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS);
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin, allowed);
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';

    // Les routes publiques XA·IA restent fermées pendant le développement privé.
    if (!PUBLIC_AI_RELEASED && !path.startsWith('/admin/') && path !== '/internal/voice-diagnostic') {
      return json({ error: 'not_available' }, 404, cors);
    }

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !allowed.includes(origin)) return json({ error: 'origin' }, 403, cors);

    if ((path === '/' || path === '/chat') && request.method === 'GET') {
      return json({ ok: true, service: 'xa-ia', model: env.ANTHROPIC_API_KEY ? 'claude' : (env.GROQ_API_KEY ? 'groq' : 'none'), contributions: !!env.XA_KV, transcription: !!env.SONEX_API_KEY, speech: !!env.SONEX_API_KEY }, 200, cors);
    }
    if (path === '/approved' && request.method === 'GET') {
      const rows = await loadApproved(env);
      return json({ items: rows.map((r) => ({ son: r.son, fr: r.fr })) }, 200, { ...cors, 'Cache-Control': 'public, max-age=60' });
    }
    if (path === '/contribute' && request.method === 'POST') return contribute(request, env, cors);
    if (path === '/transcribe' && request.method === 'POST') return transcribeAudio(request, env, cors);
    if (path === '/transcribe/whisper' && request.method === 'POST') return transcribeWhisper(request, env, cors);
    if (path === '/internal/voice-diagnostic' && request.method === 'GET') return voiceDiagnostic(request, env, cors);
    if (path === '/speech' && request.method === 'POST') return synthesizeSpeech(request, env, cors);
    if (path.startsWith('/admin/')) return admin(request, env, cors, path);
    if ((path === '/' || path === '/chat') && request.method === 'POST') return chat(request, env, ctx, cors);
    return json({ error: 'route' }, path === '/' || path === '/chat' ? 405 : 404, cors);
  },
};
