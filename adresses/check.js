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
    check(await page.evaluate(() => pile.every(a => DB.statut(a.id) === 'en_review')), 'pile = uniquement des fiches « En review »');
    check(await page.evaluate(() => { const i = pile.findIndex(a => !a.photos.length); return i === -1 || pile.slice(i).every(a => !a.photos.length); }), 'fiches avec photo proposées en premier');
    check(!(await page.isVisible('#btnStop')), 'bouton « J\'arrête » supprimé');
    check(await page.evaluate(() => [...document.querySelectorAll('#deck .card .cat')].every(e => e.textContent.trim())), 'catégorie affichée seulement si elle existe');

    // Refus : motif « J'ai testé, c'est pas bon »
    await glisser(page, '#deck .card:not(.fond)', -170, 10);
    check(await page.isVisible('#refus'), 'motif demandé après un refus');
    await snap('06-refus');
    await page.click('#refus [data-motif=""]'); await page.waitForTimeout(500);
    check(await page.evaluate(() => pile.length) === n0, 'annuler le refus : la carte revient');
    await glisser(page, '#deck .card:not(.fond)', -170, 10);
    await page.click('#refus [data-motif=teste_pas_bon]'); await page.waitForTimeout(400);
    check(await page.evaluate(() => DB.mesVotes()[0].motif === 'teste_pas_bon'), 'refus « testé, pas bon » enregistré');
    // Refus « Autre » + commentaire
    await page.click('#aNon'); await page.waitForTimeout(450);
    await page.click('#refus [data-motif=autre]'); await page.fill('#refusCom', 'Fermé depuis un mois'); await snap('06b-refus-autre');
    await page.click('#refusOk'); await page.waitForTimeout(300);
    check(await page.evaluate(() => DB.mesVotes()[0].motif === 'autre' && DB.mesVotes()[0].com === 'Fermé depuis un mois'), 'refus « autre » avec commentaire enregistré');
    // Pas d'avis + retour
    await glisser(page, '#deck .card:not(.fond)', 0, 180);
    await page.click('#aUndo'); await page.waitForTimeout(500);
    check(await page.evaluate(() => pile.length) === n0 - 2, 'pas d\'avis puis retour arrière');

    // Validation : choix + annuler
    await glisser(page, '#deck .card:not(.fond)', 170, -10);
    check(await page.isVisible('#choix'), 'choix après swipe à droite');
    await page.click('#choix [data-type=""]'); await page.waitForTimeout(500);

    // Seuil de 3 : on cherche une fiche à 2 validations, on la met en tête et on valide
    const cible = await page.evaluate(() => { const a = pile.find(a => S.votes.filter(v => v.aid===a.id && v.v==='oui').length === 2); if (!a) return null; pile.splice(pile.indexOf(a),1); pile.unshift(a); rendrePile(); return a.id; });
    if (cible) {
      await page.click('#aOui'); await page.waitForTimeout(450); await page.click('#choix [data-type=tester]'); await page.waitForTimeout(500);
      check(await page.evaluate(id => DB.statut(id) === 'valide-par-la-team', cible), '3e validation : « Validé par la team »');
      if (await page.isVisible('#match')) { await page.waitForTimeout(1200); await snap('07-match');
        const taille = await page.evaluate(async () => (await captureMatch(matchCourant.a, matchCourant.autres)).size);
        check(taille > 20000, 'capture de match'); await page.click('#matchSuite'); }
      check(await page.evaluate(id => !pile.some(a => a.id === id), cible), 'fiche validée par la team retirée de la pile');
      await page.click('#aUndo'); await page.waitForTimeout(500);
      check(await page.evaluate(id => DB.statut(id) === 'en_review', cible), 'retour arrière sur le 3e vote : repasse « En review »');
    } else ko('pas de fiche à 2 validations pour tester le seuil');
    const cibleNon = await page.evaluate(() => { const a = pile.find(a => S.votes.filter(v => v.aid===a.id && v.v==='non').length === 2); if (!a) return null; pile.splice(pile.indexOf(a),1); pile.unshift(a); rendrePile(); return a.id; });
    if (cibleNon) {
      await page.click('#aNon'); await page.waitForTimeout(450); await page.click('#refus [data-motif=teste_pas_bon]'); await page.waitForTimeout(400);
      check(await page.evaluate(id => DB.statut(id) === 'refuse-par-la-team', cibleNon), '3e refus : « Refusé par la team »');
    } else ko('pas de fiche à 2 refus pour tester le seuil');

    // Suivi admin (Paul est admin du CRM)
    check(await page.isVisible('#navSuivi'), 'onglet Suivi visible pour un admin');
    await page.click('#navSuivi'); await page.waitForTimeout(200); await snap('08-suivi');
    check((await page.textContent('#suiviContenu')).includes('Refusé par'), 'suivi : qui a refusé et pourquoi');
    await page.click('#suiviContenu [data-s=refuse]'); await snap('08b-suivi-refuse');
    check(await page.locator('#suiviContenu .item').count() > 0, 'suivi : fiches refusées par la team');

    // Mes adresses : changer d'avis (vers refus -> motif demandé)
    await page.click('nav.bas [data-v=mes]'); await snap('10-mes');
    await page.click('#mesListe [data-f=oui]');
    if (await page.locator('#mesListe [data-k=non]').count()) {
      await page.click('#mesListe [data-k=non]'); await page.waitForTimeout(200);
      check(await page.isVisible('#refus'), "changer d'avis vers refus : motif demandé");
      await page.click('#refus [data-motif=teste_pas_bon]'); await page.waitForTimeout(200);
    }
    await page.click('nav.bas [data-v=matchs]'); await snap('11-matchs');
    await page.click('nav.bas [data-v=moi]'); await snap('12-moi');

    // Déconnexion / reconnexion
    await page.click('#moiOut');
    await page.click('.membre:has-text("Paul")'); await page.fill('#fMdp', 'faux-mdp-123'); await page.click('#authGo');
    check((await page.textContent('#authErr')).includes('incorrect'), 'mauvais mot de passe refusé');
    await page.fill('#fMdp', 'motdepasse123'); await page.click('#authGo');
    await page.waitForSelector('#main:not([hidden])');
    check(await page.evaluate(() => DB.mesVotes().length) > 0, 'votes retrouvés après reconnexion');

    // Un non-admin ne voit pas le Suivi
    await page.click('nav.bas [data-v=moi]'); await page.click('#moiOut');
    await page.click('.tabs [data-mode=up]');
    await page.fill('#fPrenom', 'Zoé'); await page.fill('#fEmail', 'zoe@exemple.fr'); await page.fill('#fMdp', 'motdepasse123');
    await page.click('#authGo'); await page.waitForSelector('#tuto:not([hidden])'); await page.click('#tutoPasser');
    check(!(await page.isVisible('#navSuivi')), 'onglet Suivi caché pour un non-admin');

    check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'pas de débordement');
    errs.length ? errs.forEach(e => ko('erreur JS : ' + e)) : ok('zéro erreur JavaScript');
    await ctx.close();
  }
  await browser.close();
  console.log(erreurs ? `✗ ${erreurs} problème(s)` : '✓ Tout est bon');
  process.exit(erreurs ? 1 : 0);
})();
