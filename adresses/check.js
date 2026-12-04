// Vérifications automatiques du Swipe Ultime : node adresses/check.js CHEMIN.html [dossier-captures]
// iPhone 15 + petit écran (Titan 2, 412×360). Parcours : connexion d'un membre, tuto (gestes), swipes 3 sens,
// choix « je connais / je veux tester », retour arrière (aucun effet CRM), match + capture, récap + confirmation
// (seul moment où le statut change), Mes adresses (changer d'avis), Matchs, Moi, inscription, reconnexion.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const file = path.resolve(process.argv[2] || 'adresses/test/index.html');
const shots = process.argv[3];
const ECRANS = [['iphone15', 393, 852], ['titan', 412, 360]];
let erreurs = 0;
const ko = m => { console.log('  ✗ ' + m); erreurs++; };
const ok = m => console.log('  ✓ ' + m);
const check = (c, m) => c ? ok(m) : ko(m);

async function glisser(page, sel, dx, dy) {
  const b = await page.locator(sel).boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 3;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + dx * i / 8, y + dy * i / 8);
  await page.mouse.up(); await page.waitForTimeout(500);
}

(async () => {
  const browser = await pw.chromium.launch();
  for (const [nom, w, h] of ECRANS) {
    console.log(`— ${nom} (${w}×${h})`);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errs.push(m.text()); });
    await page.goto('file://' + file);
    const snap = async n => shots && page.screenshot({ path: `${shots}/${nom}-${n}.png` });

    await page.waitForSelector('#auth:not([hidden])');
    check(await page.locator('.membre').count() >= 17, 'liste des membres (CRM + bande LGU)');
    check(await page.locator('.membre img').count() >= 10, 'photos des membres affichées');
    await snap('01-connexion');
    await page.click('.membre:has-text("Paul")'); await snap('01b-mdp');
    await page.fill('#fMdp', 'court'); await page.click('#authGo');
    check((await page.textContent('#authErr')).includes('8 caractères'), 'mot de passe trop court refusé');
    await page.fill('#fMdp', 'motdepasse123'); await page.click('#authGo');
    await page.waitForSelector('#tuto:not([hidden])'); ok('connecté, tuto affiché'); await snap('02-tuto1');

    await page.click('#tutoSuite'); await page.waitForTimeout(200); await snap('03-tuto2');
    await glisser(page, '#demoCarte', -160, 0);
    check((await page.textContent('.etape')).startsWith('2'), 'mauvais sens refusé dans le tuto');
    await glisser(page, '#demoCarte', 160, 0);
    await glisser(page, '#demoCarte', -160, 0); await page.waitForTimeout(100);
    await glisser(page, '#demoCarte', 0, 170);
    check((await page.textContent('.etape')).startsWith('5'), 'gestes droite, gauche, bas du tuto');
    await snap('04-tuto5');
    await page.click('#tutoSuite'); await page.waitForTimeout(200);
    await snap('05-pile');

    const nbPh = await page.evaluate(() => PAR_ID[pile[0].id].photos.length);
    if (nbPh > 1) {
      const b = await page.locator('#deck .card:not(.fond) .photo').boundingBox();
      await page.mouse.click(b.x + b.width * 0.85, b.y + b.height / 2); await page.waitForTimeout(150);
      check(await page.getAttribute('#deck .card:not(.fond)', 'data-i') === '1', 'photo suivante au toucher');
      await snap('05b-photo2');
    }

    const n0 = await page.evaluate(() => pile.length);
    await glisser(page, '#deck .card:not(.fond)', -170, 10);
    await glisser(page, '#deck .card:not(.fond)', 0, 180);
    check(await page.evaluate(() => pile.length) === n0 - 2, 'swipe gauche + bas');
    await page.click('#aUndo'); await page.waitForTimeout(500);
    check(await page.evaluate(() => pile.length) === n0 - 1, 'retour arrière');

    await glisser(page, '#deck .card:not(.fond)', 170, -10);
    check(await page.isVisible('#choix'), 'choix après swipe à droite');
    await snap('06-choix');
    await page.click('#choix [data-type=""]'); await page.waitForTimeout(500);
    check(await page.evaluate(() => pile.length) === n0 - 1, 'annuler le choix : la carte revient');

    const crm0 = await page.evaluate(() => JSON.stringify(S.crm));
    await glisser(page, '#deck .card:not(.fond)', 170, -10);
    await page.click('#choix [data-type=tester]'); await page.waitForTimeout(400);
    if (await page.isVisible('#match')) await page.click('#matchSuite');
    check(await page.evaluate(() => DB.enAttente().length === 1 && DB.enAttente()[0].type === 'tester'), 'validation « je veux tester » en attente');
    check(await page.evaluate(() => JSON.stringify(S.crm)) === crm0, 'CRM inchangé tant que pas confirmé');
    await page.click('#aUndo'); await page.waitForTimeout(500);
    check(await page.evaluate(c0 => DB.enAttente().length === 0 && JSON.stringify(S.crm) === c0, crm0), 'retour arrière après validation : CRM toujours inchangé');

    let match = false;
    for (let i = 0; i < 60 && !match; i++) {
      await glisser(page, '#deck .card:not(.fond)', 170, -10);
      await page.click(`#choix [data-type=${i % 2 ? 'tester' : 'connais'}]`); await page.waitForTimeout(350);
      match = await page.isVisible('#match');
    }
    check(match, 'animation de match');
    if (match) {
      await page.waitForTimeout(1200); await snap('07-match');
      const taille = await page.evaluate(async () => (await captureMatch(matchCourant.a, matchCourant.autres)).size);
      check(taille > 20000, `capture à partager générée (${Math.round(taille / 1024)} Ko)`);
      if (nom === 'iphone15' && shots) {
        const b64 = await page.evaluate(async () => { const b = await captureMatch(matchCourant.a, matchCourant.autres); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); });
        require('fs').writeFileSync(`${shots}/capture-match.png`, Buffer.from(b64, 'base64'));
      }
      await page.click('#matchPartage'); await page.waitForTimeout(1500);
      if (await page.isVisible('#capture')) { ok('repli capture (image à enregistrer)'); await page.click('#captureFermer'); }
      await page.click('#matchSuite');
    }
    await page.click('#aNon'); await page.waitForTimeout(450);
    for (let i = 0; i < 2; i++) { await page.click('#aOui'); await page.waitForTimeout(450); await page.click('#choix [data-type=connais]'); await page.waitForTimeout(350); if (await page.isVisible('#match')) await page.click('#matchSuite'); }

    await page.click('#btnStop'); await page.waitForSelector('#recap:not([hidden])');
    const nAtt = await page.evaluate(() => DB.enAttente().length);
    check((await page.textContent('#recapContenu')).includes(`validé ${nAtt} adresse`), `récap : ${nAtt} validées listées`);
    await snap('08-recap');
    await page.click('[data-retirer]'); await page.waitForTimeout(150);
    check(await page.evaluate(() => DB.enAttente().length) === nAtt - 1, 'retirer depuis le récap');
    const avantConf = await page.evaluate(() => DB.enAttente().map(v => v.aid));
    await page.click('#recapOk'); await snap('09-fin');
    check(await page.evaluate(ids => ids.every(id => S.crm[id] && S.crm[id].statut === 'acceptee'), avantConf), 'après confirmation : « Accepté » (simulé)');
    await page.click('#recapReprendre');

    await page.waitForSelector('#v-mes:not([hidden])'); await snap('10-mes');
    const avant = await page.evaluate(() => DB.mesVotes().filter(v => v.v === 'oui').length);
    await page.click('#mesListe [data-k=non]'); await page.waitForTimeout(150);
    check(await page.evaluate(() => DB.mesVotes().filter(v => v.v === 'oui').length) === avant - 1, "changer d'avis dans Mes adresses");

    await page.click('nav.bas [data-v=matchs]'); await snap('11-matchs');
    check(await page.locator('#matchsListe .item').count() > 0, 'liste des matchs');
    await page.click('nav.bas [data-v=moi]'); await snap('12-moi');

    await page.click('nav.bas [data-v=swipe]');
    await page.click('#aOui'); await page.waitForTimeout(450); await page.click('#choix [data-type=connais]'); await page.waitForTimeout(300);
    if (await page.isVisible('#match')) await page.click('#matchSuite');
    await page.click('nav.bas [data-v=moi]'); await page.click('#moiOut');
    await page.click('.membre:has-text("Paul")'); await page.fill('#fMdp', 'faux-mdp-123'); await page.click('#authGo');
    check((await page.textContent('#authErr')).includes('incorrect'), 'mauvais mot de passe refusé');
    await page.fill('#fMdp', 'motdepasse123'); await page.click('#authGo');
    await page.waitForSelector('#main:not([hidden])');
    check(await page.isVisible('#recap') && (await page.textContent('#recapContenu')).includes('pas terminé'), 'validation non confirmée reproposée à la reconnexion');
    await snap('13-reprise');
    await page.click('#recapSuite');

    await page.click('nav.bas [data-v=moi]'); await page.click('#moiOut');
    await page.click('.tabs [data-mode=up]');
    await page.fill('#fPrenom', 'Zoé'); await page.fill('#fEmail', 'zoe@exemple.fr'); await page.fill('#fMdp', 'motdepasse123');
    await page.click('#authGo'); await page.waitForSelector('#tuto:not([hidden])');
    ok("inscription d'un nouveau membre"); await page.click('#tutoPasser');

    check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'pas de débordement');
    errs.length ? errs.forEach(e => ko('erreur JS : ' + e)) : ok('zéro erreur JavaScript');
    await ctx.close();
  }
  await browser.close();
  console.log(erreurs ? `✗ ${erreurs} problème(s)` : '✓ Tout est bon');
  process.exit(erreurs ? 1 : 0);
})();
