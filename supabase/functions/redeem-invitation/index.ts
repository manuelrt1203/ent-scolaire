// Crée un compte à partir d'un code d'invitation (voir table `invitations`
// et RPC `invitation_par_code`) : le rôle et le rattachement (classe pour
// un élève, élève pour un parent) viennent du code, jamais du visiteur —
// c'est ce qui empêche toute usurpation de rôle. Même pattern que
// register-etablissement/admin-create-user (clé service-role, compensation
// en cascade si une étape échoue), appelable par un visiteur anonyme.

import { createClient } from "jsr:@supabase/supabase-js@2.120.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Méthode non autorisée" }, 405);
  }

  const body = await req.json();
  const { code, nom, prenom, email } = body as {
    code?: string;
    nom?: string;
    prenom?: string;
    email?: string;
  };

  if (!code || !nom || !prenom || !email) {
    return json({ error: "code, nom, prenom et email sont requis" }, 400);
  }
  if (!EMAIL_RE.test(email)) {
    return json({ error: "Adresse email invalide" }, 400);
  }

  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: invitation, error: invitationError } = await adminClient
    .rpc("invitation_par_code", { p_code: code })
    .maybeSingle();
  if (invitationError || !invitation) {
    return json({ error: "Code d’invitation invalide, expiré ou déjà utilisé" }, 400);
  }

  const tempPassword = crypto.randomUUID();
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
  });
  if (createError || !created.user) {
    return json({ error: createError?.message ?? "Échec de création du compte" }, 400);
  }

  const { error: finalisationError } = await adminClient.rpc("finaliser_invitation", {
    p_code: code,
    p_utilisateur: created.user.id,
    p_nom: nom,
    p_prenom: prenom,
    p_email: email,
  });
  if (finalisationError) {
    const { error: suppressionError } = await adminClient.auth.admin.deleteUser(created.user.id);
    if (suppressionError) {
      console.error("Échec du nettoyage d’un compte Auth sans profil", suppressionError.code);
    }
    return json({ error: "Impossible de finaliser cette invitation. Vérifiez le code auprès de l’établissement." }, 400);
  }

  return json({ email }, 200);
});
