const MAX_NAME_LENGTH = 40;
const MAX_MESSAGE_LENGTH = 400;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid request." });
    }
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "Invalid request." });
  }

  if (typeof body.website === "string" && body.website.trim()) {
    return res.status(200).json({ message: "Thank you for your wishes." });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const rating = body.rating === null ? null : Number(body.rating);
  const invitation = body.invitation === "Walima" ? "Walima" : "Wedding";

  if (
    name.length > MAX_NAME_LENGTH ||
    message.length > MAX_MESSAGE_LENGTH ||
    (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) ||
    (!message && rating === null)
  ) {
    return res.status(400).json({ error: "Please check your name, rating, and message." });
  }

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, RESEND_FROM, WISHES_TO_EMAIL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM || !WISHES_TO_EMAIL) {
    console.error("Wishes endpoint is missing required Resend environment configuration.");
    return res.status(503).json({ error: "Wishes are not configured yet. Please try again later." });
  }

  const record = {
    name: name || "A guest",
    rating,
    message,
    invitation,
  };
  const emailText = [
    "A new wedding invitation wish was received.",
    `Invitation: ${invitation}`,
    `From: ${record.name}`,
    `Rating: ${rating === null ? "Not provided" : `${rating}/5`}`,
    "",
    "Message:",
    message || "(No written message)",
  ].join("\n");

  let emailed;
  try {
    emailed = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [WISHES_TO_EMAIL],
        subject: "New wedding wish for Fahim & Sadaf",
        text: emailText,
      }),
    });
  } catch (error) {
    console.error("Could not send a wish notification email.", error);
    return res.status(502).json({ error: "Your wish was saved, but its email notification could not be sent." });
  }

  if (!emailed.ok) {
    console.error("Resend rejected a wish notification.", emailed.status);
    return res.status(502).json({ error: "Your wish could not be emailed. Please try again later." });
  }

  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const saved = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/wishes`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(record),
      });
      if (!saved.ok) {
        console.error("Supabase rejected a wish.", saved.status);
      }
    } catch (error) {
      console.error("Could not save a wish to Supabase; the email was sent.", error);
    }
  } else if (SUPABASE_URL || SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Supabase configuration is incomplete; the email was sent without saving the wish.");
  }

  return res.status(200).json({ message: "JazakAllah! Your wish has been sent." });
};
