/**
 * A G U LIBRARY — Cloudflare Pages Function
 * Route: POST /publish-digital-book
 *
 * Required Cloudflare Pages environment variables/secrets:
 *   AGU_GITHUB_TOKEN  (secret; fine-grained token with Contents: Read and write)
 *   SUPABASE_URL
 *   SUPABASE_ANON_KEY
 *
 * The token is server-side only. Never expose it to browser code.
 */

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS
  });
}

function cleanPath(value) {
  const parts = String(value || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);

  if (!parts.length || parts.some(part =>
    part === "." || part === ".." || !/^[a-zA-Z0-9._ -]+$/.test(part)
  )) {
    throw new Error("Invalid digital book folder path.");
  }

  return parts.join("/");
}

function cleanFileName(value) {
  const name = String(value || "").replace(/\\/g, "/").split("/").pop();
  if (!name || name === "." || name === ".." || !/^[a-zA-Z0-9._ -]+$/.test(name)) {
    throw new Error("Invalid digital book file name.");
  }
  return name;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "POST, OPTIONS"
    }
  });
}

export async function onRequestPost({ request, env }) {
  try {
    const githubToken = env.AGU_GITHUB_TOKEN;
    const supabaseUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
    const supabaseAnonKey = env.SUPABASE_ANON_KEY;

    if (!githubToken) return json({ error: "Cloudflare secret AGU_GITHUB_TOKEN is not configured." }, 500);
    if (!supabaseUrl || !supabaseAnonKey) return json({ error: "Supabase environment variables are not configured in Cloudflare." }, 500);

    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      return json({ error: "Administrator authentication is required." }, 401);
    }

    const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { Authorization: authorization, apikey: supabaseAnonKey }
    });
    if (!userResponse.ok) return json({ error: "Invalid or expired login session." }, 401);

    const user = await userResponse.json();
    if (!user?.id) return json({ error: "Unable to verify the administrator." }, 401);

    const adminResponse = await fetch(
      supabaseUrl + "/rest/v1/admin_users?user_id=eq." +
      encodeURIComponent(user.id) + "&select=user_id&limit=1",
      { headers: { Authorization: authorization, apikey: supabaseAnonKey } }
    );
    if (!adminResponse.ok) return json({ error: "Administrator verification failed." }, 403);

    const admins = await adminResponse.json();
    if (!Array.isArray(admins) || admins.length === 0) {
      return json({ error: "You are not authorized to publish digital books." }, 403);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Invalid request data." }, 400);
    }

    const owner = String(payload.owner || "abbaumara391").trim();
    const repo = String(payload.repo || "A-G-U-LIBRARY").trim();
    const branch = String(env.AGU_BOOK_PUBLISH_BRANCH || "").trim();

    // Never silently publish a preview deployment to the production branch.
    if (!branch) {
      return json({ error: "AGU_BOOK_PUBLISH_BRANCH is not configured for this Cloudflare environment." }, 500);
    }
    if (!["v2-cleanup-cloudflare", "main"].includes(branch)) {
      return json({ error: "AGU_BOOK_PUBLISH_BRANCH must be set to the approved preview or production branch." }, 500);
    }
    const folder = cleanPath(payload.folder);
    const files = Array.isArray(payload.files) ? payload.files : [];

    if (owner !== "abbaumara391" || repo !== "A-G-U-LIBRARY") {
      return json({ error: "Publishing is restricted to the A G U LIBRARY repository." }, 400);
    }
    if (!files.length || files.length > 10) {
      return json({ error: "Supply between 1 and 10 digital book files." }, 400);
    }

    const normalized = files.map(file => ({
      name: cleanFileName(file?.name),
      content: String(file?.content || "")
    }));

    for (const required of ["index.html", "app.js", "data.js"]) {
      if (!normalized.some(file => file.name === required)) {
        return json({ error: "The digital book must contain " + required + "." }, 400);
      }
    }

    const names = normalized.map(file => file.name);
    if (new Set(names).size !== names.length) {
      return json({ error: "Duplicate file names were supplied." }, 400);
    }

    const githubHeaders = {
      Authorization: "Bearer " + githubToken,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    const base = "https://api.github.com/repos/" +
      encodeURIComponent(owner) + "/" + encodeURIComponent(repo) + "/contents/";
    const results = [];

    for (const file of normalized) {
      if (!file.content) throw new Error("Empty file supplied: " + file.name);

      let encoded = file.content;
      if (encoded.startsWith("data:") && encoded.includes(",")) {
        encoded = encoded.slice(encoded.indexOf(",") + 1);
      }
      // Validate that the supplied content is base64, as expected by the admin publisher.
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
        throw new Error("File content must be base64 encoded: " + file.name);
      }

      const path = folder + "/" + file.name;
      const apiUrl = base + path.split("/").map(encodeURIComponent).join("/");
      const existingResponse = await fetch(apiUrl + "?ref=" + encodeURIComponent(branch), {
        headers: githubHeaders
      });

      let sha = null;
      if (existingResponse.ok) {
        const existing = await existingResponse.json();
        sha = existing?.sha || null;
      } else if (existingResponse.status !== 404) {
        throw new Error("GitHub could not check " + file.name + ": " + await existingResponse.text());
      }

      const body = {
        message: "A G U LIBRARY: publish digital book " + file.name,
        content: encoded,
        branch
      };
      if (sha) body.sha = sha;

      const uploadResponse = await fetch(apiUrl, {
        method: "PUT",
        headers: { ...githubHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (!uploadResponse.ok) {
        throw new Error("GitHub could not publish " + file.name + ": " + await uploadResponse.text());
      }

      const uploaded = await uploadResponse.json();
      results.push({ name: file.name, path, sha: uploaded?.content?.sha || null });
    }

    return json({
      success: true,
      message: "Digital book published successfully to GitHub.",
      repository: owner + "/" + repo,
      branch,
      folder,
      files: results
    });
  } catch (error) {
    return json({
      success: false,
      error: error?.message || "Digital book publishing failed."
    }, 500);
  }
}
