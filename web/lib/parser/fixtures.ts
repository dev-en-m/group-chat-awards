// Small made-up chats, one for each export format.
// The hidden characters are written as escapes, so you can see them:
//   \u202f  narrow no-break space (Android and iPhone put it before AM or PM)
//   \u200e  left-to-right mark (iPhone puts it before system lines, media and deleted messages)

export const android24 = [
  "12/03/2026, 21:45 - Messages and calls are end-to-end encrypted. Only people in this chat can read them.",
  "12/03/2026, 21:45 - Kabir created group \"Goa Trip Gang\"",
  "12/03/2026, 21:46 - Kabir: Who is in for Goa?",
  "12/03/2026, 21:47 - Riya 🌸: me!!",
  "and my cousin too",
  "13/03/2026, 00:15 - +91 98765 43210: <Media omitted>",
  "13/03/2026, 00:16 - Kabir: This message was deleted",
  "13/03/2026, 00:17 - Riya 🌸: see you at 9 <This message was edited>",
].join("\n");

export const android12 = [
  "3/12/26, 9:45\u202fPM - Kabir: Who is in for Goa?",
  "3/13/26, 12:05\u202fAM - Riya: me",
  "3/13/26, 12:07\u202fAM - Riya: PTT-20260313-WA0001.opus (file attached)",
].join("\n");

export const iphone = [
  "\u200e[12/03/2026, 21:45:12] Goa Trip Gang: \u200eMessages and calls are end-to-end encrypted. Only people in this chat can read them.",
  "[12/03/2026, 21:46:01] Kabir: Who is in for Goa?",
  "[12/03/2026, 21:47:30] ~\u202fRiya: me!!",
  "\u200e[13/03/2026, 00:15:00] Kabir: \u200eimage omitted",
  "\u200e[13/03/2026, 00:15:40] Kabir: \u200eaudio omitted",
  "[13/03/2026, 00:16:02] Riya: \u200eThis message was deleted.",
  "[13/03/2026, 00:17:09] Kabir: see you at 9 \u200e<This message was edited>",
].join("\r\n");

// Month first: "3/13/26" can only mean 13 March, so the whole chat is read month first.
export const iphone12 = [
  "[3/12/26, 9:45:12\u202fPM] Kabir: Who is in for Goa?",
  "[3/13/26, 1:02:00\u202fAM] Riya: me",
].join("\n");