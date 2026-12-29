import { createHash } from "node:crypto"

export const studioPrompt = `Turn this into a professional online-store photo of the main garment, the one laid out in the middle.

Make it look freshly ironed: smooth out wrinkles, creases and folds. Show the whole garment upright, straight, centred and filling most of the frame, as if on an invisible mannequin. Show the same side as in the photo: if it shows the back, keep it the back. Remove any person, other clothes, hanger, floor, furniture and other objects. Use soft, even studio light and a plain, very light grey background with a faint natural shadow.

It must stay recognisably the same item. Keep the exact colours, fabric texture, pattern, logos, text, buttons, zips, pockets, seams, collar, sleeve length and cut. Keep its proportions: a wide, boxy or cropped garment stays wide, boxy or cropped, not slimmer or longer. Don't add, remove, restyle or tidy up any design detail. If buttons are hidden, keep them hidden. If part of the garment is hidden or a logo is unreadable, keep that part simple and don't invent details or words.`

/** Changes whenever the prompt does. */
export const studioPromptVersion = createHash("sha256")
  .update(studioPrompt)
  .digest("hex")
  .slice(0, 8)
