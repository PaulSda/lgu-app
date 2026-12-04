// Vérifications automatiques du Swipe Ultime : node adresses/check.js CHEMIN.html [dossier-captures]
// Parcours complet sur iPhone 15 et petit écran (Titan 2, 412×360) : inscription, tuto (gestes), swipes 3 sens,
// retour arrière, match + capture, récap « J'arrête », Mes adresses (changer d'avis), Matchs, Moi, déconnexion/reconnexion.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const file = path.resolve(process.argv[2] || 'adresses/test/index.html');
const shots = process.argv[3];
const ECRANS = [['iphone15', 393, 852], ['titan', 412, 360]];
let erreurs = 0;
const ko = m => { console.log('  ✗ ' + m); erreurs++; };
const ok = m => console.log('  ✓ ' + m);

async function glisser(page, sel, dx, dy) {
  const b = await page.locator(sel).boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + dx * i / 8, y + dy * i / 8);
  await page.mouse.up(); await page.waitForTimeout(500);
}

(async () => {
  const browser = await pw.chromium.launch();
  for (const [nom, w, h] of ECRANS) {
    console.log(`— ${nom} (${w}×${h})`);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: false });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errs.push(m.text()); });
    await page.goto('file://' + file);
    const snap = async n => shots && page.screenshot({ path: `${shots}/${nom}-${n}.png` });

    // Inscription
    await page.waitForSelector('#auth:not([hidden])'); await snap('01-inscription');
    await page.click('.tabs [data-mode=up]');
    await page.fill('#fPrenom', 'Paul'); await page.fill('#fEmail', 'paul@exemple.fr'); await page.fill('#fMdp', 'court');
    await page.click('#authGo');
    (await page.textContent('#authErr')).includes('8 caractères') ? ok('mot de passe trop court refusé') : ko('contrôle mot de passe');
    await page.fill('#fMdp', 'motdepasse123'); await page.click('#authGo');
    await page.waitForSelector('#tuto:not([hidden])'); ok('compte créé, tuto affiché'); await snap('02-tuto1');

    // Tuto : étape 1 -> bouton, étapes 2-4 -> vrais gestes (dont un mauvais sens)
    await page.click('#tutoSuite'); await page.waitForTimeout(200); await snap('03-tuto2');
    await glisser(page, '#demoCarte', -160, 0);
    (await page.textContent('.etape')).startsWith('2') ? ok('mauvais sens refusé dans le tuto') : ko('tuto mauvais sens');
    await glisser(page, '#demoCarte', 160, 0);
    (await page.textContent('.etape')).startsWith('3') ? ok('geste droite du tuto') : ko('tuto droite');
    await glisser(page, '#demoCarte', -160, 0);
    await page.waitForTimeout(100);
    await glisser(page, '#demoCarte', 0, 170);
    (await page.textContent('.etape')).startsWith('5') ? ok('gestes gauche + bas du tuto') : ko('tuto gauche/bas');
    await snap('04-tuto5');
    await page.click('#tutoSuite'); await page.waitForSelector('#tuto[hidden]', { state: 'attached' });
    await snap('05-pile');

    // Swipes : droite / gauche / bas (geste) + retour arrière
    const nomTop = () => page.textContent('#deck .card:not(.fond) .nom');
    const n0 = await page.evaluate(() => pile.length);
    let premier = await nomTop();
    // on évite le match pour le premier geste : on choisit gauche
    await glisser(page, '#deck .card:not(.fond)', -170, 10);
    await glisser(page, '#deck .card:not(.fond)', 0, 180);
    (await page.evaluate(() => pile.length)) === n0 - 2 ? ok('swipe gauche + bas') : ko('swipe gauche/bas');
    await page.click('#aUndo'); await page.waitForTimeout(500);
    (await page.evaluate(() => pile.length)) === n0 - 1 ? ok('retour arrière') : ko('retour arrière');
    // Valider jusqu'à tomber sur un match
    let match = false;
    for (let i = 0; i < 40 && !match; i++) {
      await glisser(page, '#deck .card:not(.fond)', 170, -10);
      match = await page.isVisible('#match');
    }
    match ? ok('animation de match') : ko('pas de match trouvé');
    await page.waitForTimeout(1200); await snap('06-match');
    const taille = await page.evaluate(async () => (await captureMatch(matchCourant.a, matchCourant.autres)).size);
    taille > 20000 ? ok(`capture à partager générée (${Math.round(taille / 1024)} Ko)`) : ko('capture');
    if (nom === 'iphone15' && shots) {
      const b64 = await page.evaluate(async () => { const b = await captureMatch(matchCourant.a, matchCourant.autres); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); });
      require('fs').writeFileSync(`${shots}/capture-match.png`, Buffer.from(b64, 'base64'));
    }
    await page.click('#matchPartage'); await page.waitForTimeout(1500);
    (await page.isVisible('#capture')) ? ok('repli capture (image à enregistrer)') : ok('partage natif proposé');
    if (await page.isVisible('#capture')) { await snap('06b-capture'); await page.click('#captureFermer'); }
    await page.click('#matchSuite');
    const crm = await page.evaluate(() => session.oui.every(id => S.crm[id] && S.crm[id].statut === 'acceptee'));
    crm ? ok('statut « Accepté » simulé pour les adresses validées') : ko('statut simulé');
    for (let i = 0; i < 2; i++) { await page.click('#aOui'); await page.waitForTimeout(500); if (await page.isVisible('#match')) await page.click('#matchSuite'); }
    // boutons
    await page.click('#aNon'); await page.waitForTimeout(450); await page.click('#aBof'); await page.waitForTimeout(450);
    await snap('07-pile-apres');

    // Récap « J'arrête »
    await page.click('#btnStop'); await page.waitForSelector('#recap:not([hidden])');
    const nbOui = await page.evaluate(() => session.oui.length);
    (await page.textContent('#recapContenu')).includes(`validé ${nbOui} adresse`) ? ok(`récap : ${nbOui} validées listées`) : ko('récap');
    await snap('08-recap');
    await page.click('[data-retirer]'); await page.waitForTimeout(150);
    (await page.evaluate(() => session.oui.length)) === nbOui - 1 ? ok('retirer depuis le récap') : ko('retirer récap');
    await page.click('#recapOk'); await snap('09-fin');
    await page.click('#recapReprendre');

    // Mes adresses : changer d'avis
    await page.waitForSelector('#v-mes:not([hidden])'); await snap('10-mes');
    const avant = await page.evaluate(() => DB.mesVotes().filter(v => v.v === 'oui').length);
    await page.click('#mesListe [data-k=non]'); await page.waitForTimeout(150);
    (await page.evaluate(() => DB.mesVotes().filter(v => v.v === 'oui').length)) === avant - 1 ? ok("changer d'avis dans Mes adresses") : ko('changer avis');

    // Matchs, Moi
    await page.click('nav.bas [data-v=matchs]'); await snap('11-matchs');
    (await page.locator('#matchsListe .item').count()) > 0 ? ok('liste des matchs') : ko('matchs vides');
    await page.click('nav.bas [data-v=moi]'); await snap('12-moi');
    await page.click('#moiOut'); await page.waitForSelector('#auth:not([hidden])');
    await page.fill('#fEmail', 'paul@exemple.fr'); await page.fill('#fMdp', 'faux-mdp-123'); await page.click('#authGo');
    (await page.textContent('#authErr')).includes('incorrect') ? ok('mauvais mot de passe refusé') : ko('connexion mauvais mdp');
    await page.fill('#fMdp', 'motdepasse123'); await page.click('#authGo');
    await page.waitForSelector('#main:not([hidden])');
    (await page.isHidden('#tuto')) ? ok('reconnexion, tuto pas remontré') : ko('tuto remontré');
    (await page.evaluate(() => DB.mesVotes().length)) > 0 ? ok('décisions retrouvées après reconnexion') : ko('décisions perdues');

    // Débordements
    const deb = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    deb ? ko('débordement horizontal') : ok('pas de débordement');
    errs.length ? errs.forEach(e => ko('erreur JS : ' + e)) : ok('zéro erreur JavaScript');
    await ctx.close();
  }
  await browser.close();
  console.log(erreurs ? `✗ ${erreurs} problème(s)` : '✓ Tout est bon');
  process.exit(erreurs ? 1 : 0);
})();
