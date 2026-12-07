// Le Swipe Ultime : fonction serveur dans le projet du CRM (jdznnevruflqchwoocck).
// - La personne se connecte avec ses identifiants LGU Drop (autre projet Supabase) ; on vérifie son jeton auprès de LGU Drop.
// - Seuls les e-mails du réglage SWIPE_EMAILS (admins LGU Drop, liste séparée par des virgules) passent. Tous sont admins du Swipe.
// - Lit les fiches « En review » du CRM, enregistre les votes, et applique la règle des 3 votes :
//   3 validations -> « valide-par-la-team », 3 refus -> « refuse-par-la-team », sinon « en_review ».
//   L'appli ne change le statut que d'une fiche « en_review », ou d'une fiche qu'elle a elle-même passée en statut team.
import { createClient } from "npm:@supabase/supabase-js@2";

const DROP_URL = Deno.env.get("DROP_URL") ?? "https://tqttnmqngvrsjuaokcql.supabase.co";
const DROP_KEY = Deno.env.get("DROP_PUBLISHABLE_KEY") ?? "";
const AUTORISES = new Set((Deno.env.get("SWIPE_EMAILS") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));
// Super-admin : voit l'onglet Pilotage (tous les votes, stats par membre, historique des décisions)
const SUPER = new Set((Deno.env.get("SWIPE_SUPER") ?? "paul@guideultime.fr").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));
// Propriétaires (assigned_to) dont les demandes de plaque passent en tout premier : Adélie, Aurélien
const PROPRIOS_PRIO = new Set((Deno.env.get("SWIPE_PROPRIOS_PRIO") ?? "b9d5e690-c2de-4ec3-8315-b7f25617ac9a,38f596bf-aa8d-429b-b307-489f95aa6cf3").split(",").map((e) => e.trim()).filter(Boolean));
const SEUIL = 3;
const VALIDE = "valide-par-la-team", REFUSE = "refuse-par-la-team", REVIEW = "en_review";
const ORIGINES = ["https://paulsda.github.io", "http://localhost:8799"];

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINES.includes(o) ? o : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

// Vérifie le jeton LGU Drop et renvoie l'e-mail (ou null)
async function membre(req: Request): Promise<string | null> {
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton || !DROP_KEY) return null;
  const r = await fetch(`${DROP_URL}/auth/v1/user`, { headers: { apikey: DROP_KEY, Authorization: `Bearer ${jeton}` } });
  if (!r.ok) return null;
  const u = await r.json();
  const email = String(u?.email ?? "").toLowerCase();
  return AUTORISES.has(email) ? email : null;
}

async function toutes<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function etat(email: string) {
  const [cats, votes, profils] = await Promise.all([
    toutes((a, b) => db.from("categories").select("nom").not("archived", "is", true).range(a, b)),
    toutes((a, b) => db.from("swipe_votes").select("restaurant_id, membre_email, verdict, type_oui, motif_refus, commentaire, created_at, updated_at").range(a, b)),
    db.from("swipe_profils").select("email, prenom, photo").then((r) => r.data ?? []),
  ]);
  const catOk = new Map((cats as { nom: string }[]).map((c) => [c.nom.toLowerCase(), c.nom]));
  const { data: admins } = await db.from("profils_admin").select("id, prenom");
  const prenomAdmin = new Map((admins ?? []).map((a: any) => [a.id, a.prenom]));
  const champs = "id, nom, statut, categorie, categories_noms, ville, adresse, fourchette_prix, google_rating, google_reviews_count, instagram, google_maps_url, google_place_id, photos_lieu, source, submitted_at, created_at, assigned_to";
  const enReview = await toutes((a, b) => db.from("restaurants").select(champs).eq("statut", REVIEW).is("deleted_at", null).not("archived", "is", true).range(a, b));
  const votees = [...new Set((votes as { restaurant_id: string }[]).map((v) => v.restaurant_id))];
  const dejaLa = new Set(enReview.map((r: any) => r.id));
  const autres: any[] = [];
  for (let i = 0; i < votees.length; i += 200) {
    const ids = votees.slice(i, i + 200).filter((id) => !dejaLa.has(id));
    if (ids.length) { const { data } = await db.from("restaurants").select(champs).in("id", ids); autres.push(...(data ?? [])); }
  }
  const fiches = [...enReview, ...autres].filter((r: any) => (r.nom ?? "").trim()).map((r: any) => ({
    id: r.id, nom: r.nom, statut: r.statut,
    categorie: catOk.get(String(r.categorie ?? (r.categories_noms ?? [])[0] ?? "").toLowerCase()) ?? null,
    ville: r.ville && r.ville !== "Non précisée" ? r.ville : null, adresse: r.adresse || null, prix: r.fourchette_prix,
    note: r.google_rating, avis: r.google_reviews_count, instagram: r.instagram, maps: r.google_maps_url, place_id: r.google_place_id || null, demande: r.source === "demande_plaque", recu: r.submitted_at || r.created_at,
    proprio: r.assigned_to ? (prenomAdmin.get(r.assigned_to) ?? null) : null, prio: r.source === "demande_plaque" && PROPRIOS_PRIO.has(r.assigned_to),
    photos: (r.photos_lieu ?? []).slice(0, 6),
  }));
  const estSuper = SUPER.has(email);
  let journal: unknown[] = [];
  if (estSuper) journal = await toutes((a, b) => db.from("swipe_journal").select("restaurant_id, ancien_statut, nouveau_statut, par_email, created_at").order("id", { ascending: false }).range(a, b));
  return { moi: email, super: estSuper, fiches, votes, profils, journal };
}

async function recalculer(rid: string, email: string) {
  const { data: vs } = await db.from("swipe_votes").select("verdict").eq("restaurant_id", rid);
  const oui = (vs ?? []).filter((v) => v.verdict === "oui").length, non = (vs ?? []).filter((v) => v.verdict === "non").length;
  const { data: r } = await db.from("restaurants").select("statut").eq("id", rid).single();
  const actuel = r?.statut;
  const voulu = oui >= SEUIL ? VALIDE : non >= SEUIL ? REFUSE : REVIEW;
  if (actuel === voulu) return actuel;
  // On ne touche qu'à une fiche « en_review » ou à une fiche que l'appli a elle-même passée en statut team
  let permis = actuel === REVIEW;
  if (!permis && (actuel === VALIDE || actuel === REFUSE)) {
    const { data: j } = await db.from("swipe_journal").select("nouveau_statut").eq("restaurant_id", rid).order("id", { ascending: false }).limit(1);
    permis = j?.[0]?.nouveau_statut === actuel;
  }
  if (!permis) return actuel;
  const { error } = await db.from("restaurants").update({ statut: voulu, updated_by_systeme: "swipe" }).eq("id", rid).eq("statut", actuel);
  if (error) throw error;
  await db.from("swipe_journal").insert({ restaurant_id: rid, ancien_statut: actuel, nouveau_statut: voulu, par_email: email });
  return voulu;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  try {
    const email = await membre(req);
    if (!email) return json(req, { erreur: "non_autorise" }, 401);
    const b = await req.json().catch(() => ({}));
    switch (b.action) {
      case "etat":
        return json(req, await etat(email));
      case "voter": {
        const verdict = ["oui", "non", "bof"].includes(b.verdict) ? b.verdict : null;
        if (!verdict || typeof b.id !== "string") return json(req, { erreur: "requete" }, 400);
        const ligne = {
          restaurant_id: b.id, membre_email: email, verdict, updated_at: new Date().toISOString(),
          type_oui: verdict === "oui" ? (b.type === "tester" ? "tester" : "connais") : null,
          motif_refus: verdict === "non" ? (b.motif === "teste_pas_bon" ? "teste_pas_bon" : "autre") : null,
          commentaire: verdict === "non" ? String(b.com ?? "").slice(0, 500) || null : null,
        };
        const { error } = await db.from("swipe_votes").upsert(ligne, { onConflict: "restaurant_id,membre_email" });
        if (error) throw error;
        return json(req, { statut: await recalculer(b.id, email) });
      }
      case "annuler": {
        if (typeof b.id !== "string") return json(req, { erreur: "requete" }, 400);
        await db.from("swipe_votes").delete().eq("restaurant_id", b.id).eq("membre_email", email);
        return json(req, { statut: await recalculer(b.id, email) });
      }
      case "profil": {
        const photo = typeof b.photo === "string" && b.photo.startsWith("data:image/") && b.photo.length <= 400000 ? b.photo : undefined;
        const prenom = typeof b.prenom === "string" ? b.prenom.trim().slice(0, 30) : undefined;
        const maj: Record<string, unknown> = { email, updated_at: new Date().toISOString() };
        if (photo !== undefined) maj.photo = photo;
        if (prenom) maj.prenom = prenom;
        const { error } = await db.from("swipe_profils").upsert(maj, { onConflict: "email" });
        if (error) throw error;
        return json(req, { ok: true });
      }
      default:
        return json(req, { erreur: "action" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json(req, { erreur: "serveur" }, 500);
  }
});
