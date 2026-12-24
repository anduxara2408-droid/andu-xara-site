import express from "express";
import { Resend } from "resend";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));

const allowedOrigins = new Set([
  "https://andu-xara.com",
  "https://www.andu-xara.com",
  "https://andu-xara-refonte-preview.onrender.com"
]);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS, GET");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (recent.length >= 5) { attempts.set(ip, recent); return true; }
  recent.push(now);
  attempts.set(ip, recent);
  return false;
}
const clean = (v, max) => String(v ?? "").trim().slice(0, max);
const escapeHtml = (s) => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

app.get("/health", (_req, res) => res.json({ ok: true, emailProvider: "resend", configured: Boolean(process.env.RESEND_API_KEY) }));

app.post("/api/contact", async (req, res) => {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  if (rateLimited(ip)) return res.status(429).json({ ok: false, message: "Trop de tentatives. Réessayez dans quelques minutes." });

  const { website } = req.body || {};
  if (website) return res.json({ ok: true });

  const name = clean(req.body?.name, 120);
  const email = clean(req.body?.email, 254);
  const phone = clean(req.body?.phone, 60);
  const subject = clean(req.body?.subject, 180);
  const message = clean(req.body?.message, 6000);
  if (!name || !subject || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, message: "Vérifiez les champs obligatoires et votre adresse email." });
  }
  if (!process.env.RESEND_API_KEY) {
    return res.status(503).json({ ok: false, message: "Le service email n'est pas encore configuré. Réessayez plus tard." });
  }

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const domain = (process.env.EMAIL_DOMAIN || "andu-xara.com").replace(/^@/, "");
    const from = process.env.EMAIL_FROM || `ANDU-XARA <noreply@${domain}>`;
    const { error } = await resend.emails.send({
      from,
      to: [process.env.CONTACT_TO || "contact@andu-xara.com"],
      replyTo: email,
      subject: "[ANDU-XARA] " + subject,
      text: "Nouveau message depuis le site ANDU-XARA\n\nNom : " + name + "\nEmail : " + email + "\nTéléphone : " + (phone || "Non renseigné") + "\nSujet : " + subject + "\n\nMessage :\n" + message,
      html: "<h2>Nouveau message depuis ANDU-XARA</h2><p><b>Nom :</b> " + escapeHtml(name) + "</p><p><b>Email :</b> " + escapeHtml(email) + "</p><p><b>Téléphone :</b> " + escapeHtml(phone || "Non renseigné") + "</p><p><b>Sujet :</b> " + escapeHtml(subject) + "</p><hr><p>" + escapeHtml(message).replace(/\n/g, "<br>") + "</p>"
    });
    if (error) {
      console.error("Resend send failed:", error.message || error.name || "unknown");
      return res.status(502).json({ ok: false, message: "L'envoi a échoué. Réessayez plus tard ou contactez-nous par email." });
    }
    return res.json({ ok: true, message: "Votre message a bien été envoyé. Merci de nous avoir contactés." });
  } catch (error) {
    console.error("Resend send failed:", error?.message || error);
    return res.status(502).json({ ok: false, message: "L'envoi a échoué. Réessayez plus tard ou contactez-nous par email." });
  }
});

const port = Number(process.env.PORT || 10000);
app.listen(port, "0.0.0.0", () => console.log("ANDU-XARA contact API listening on " + port));
