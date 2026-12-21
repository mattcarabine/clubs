# Discord pictures are drawn by Browser Run, once per Session

A Session's Discord post used to be one text embed, which looked poor and buried the score. It is now a picture (CLUBS-106): the back page of a made-up tabloid, "The Bloo Print", with a giant pun, the lead Match's score, the star player and every result, over the full write-up in a folding section and a button to the Session page. Something has to draw it.

Cloudflare's Browser Run does, through the `BROWSER_RUN` binding: the scheduled handler builds the page as one HTML string (`app/discord/back-page.ts`) and asks for a screenshot of it (`app/discord/picture.ts`). The browser runs outside the Worker, so neither the 10 ms CPU limit nor the 3 MB size limit that ruled out drawing per-page preview cards applies (ADR "One static link-preview card, no per-page images", which still stands: that was about drawing on a request). The free plan allows 10 minutes of browser time a day and one screenshot every 10 seconds; we take a few seconds, at most twice, on the days we play. Only the scheduled handler draws, never a request, so no visitor can use the allowance up. The PNG is uploaded with the post and stored nowhere, so we need no image store.

The words follow ADR "LLM write-ups are generated on the Poll": the splash and the caption are two more fields of the Session recap's own call, checked and stored like the rest (`back-page` write-ups), so they cost no extra call. The code, not the model, decides which Match leads (`sessionLeadMatch`) and the score, the star player and the results. Without usable words the page carries a plain splash and the Match's headline.

**Update (CLUBS-109):** the model now chooses the Match. A pun forced onto one Match was often a weak one, so it tries two for every Match and picks the best, and the page leads on that Match, a Win on a losing night included. `sessionLeadMatch` is its tie-break, and still leads when there is no usable splash. The score, the star player and the results still come from the code.

Everything on the page and in the post may come from strangers or the model, so it is escaped for HTML and for Discord's Markdown, and the page loads nothing but its two Google Fonts.

## When it doesn't work

- **The picture can't be drawn:** it is tried again on the next Poll, then the post goes as text with the same content.
- **Discord refuses the layout (a 400):** Discord does not document whether a webhook that no app owns may post folding sections, nor whether an uploaded file may sit among components, though others report the second works. Each post therefore has plainer layouts behind it (`sessionLayouts`): no folding section, then no picture. The next one goes at once, in the same attempt.
- Other failures keep the retry rules posts already had.

## Considered options

- **Satori and resvg (WASM) in the Worker.** Rejected: over the free plan's CPU and size limits, as for preview cards.
- **Drawing on the Mac mini,** which already runs Chrome for the relay (ADR 0007). Kept in reserve: it would tie the post to a computer at home being awake, and needs a queue between the two.
- **A public page for the back page, screenshotted by address.** Rejected: Browser Run takes HTML directly, so nothing needs to be public.
- **Text only,** laid out better. It is the fallback.
