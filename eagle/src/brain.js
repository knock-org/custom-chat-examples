// The demo brain: scripted replies, no backend. Ported from the reference prototype (planReply, createRunner, COPY,
// the booking slots and send-once), with an SSO intent added. Only the opener mentions the eagle.

export const IDENTITY = { brandName: 'Tallyfold', agentName: 'Tally', placeholder: 'Message Tallyfold…' };
export const PEOPLE = {
  visitor: { id: 'visitor', name: 'You' },
  tally: { id: 'tally', name: 'Tally', ai: true, role: 'AI agent' },
  maya: { id: 'maya', name: 'Maya Okafor', first: 'Maya', initials: 'MO', role: 'Senior Account Executive' },
};
/** knock: the live runner adds the reps it meets in the conversation. */
export function addPerson(key, fields) { PEOPLE[key] = { id: key, ...fields }; return PEOPLE[key]; }
export const BOOKING_LINK ='https://meet.tallyfold.com/maya-okafor';

const MIN = 60e3;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
let seq = 0;
const uid = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export const fmtClock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtDayMonth = (t) => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const TZ = (() => {
  try { return new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? 'your time'; } catch { return 'your time'; }
})();
export const fmtSlotRange = (t) => `${fmtDayMonth(t)} · ${fmtClock(t)} – ${fmtClock(t + 30 * MIN)} (${TZ})`;

/** Maya's next two weekdays: day 1 at 10:00, 11:30, 14:00; day 2 at 9:30, 13:00, 15:30 (local). */
const SLOT_HOURS = [[[10, 0], [11, 30], [14, 0]], [[9, 30], [13, 0], [15, 30]]];
function buildSlots(now) {
  const days = [];
  for (let i = 1; days.length < SLOT_HOURS.length && i <= 7; i++) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    if (d.getDay() !== 0 && d.getDay() !== 6) days.push(d);
  }
  return days.map((day, di) => ({
    id: `day${di}`,
    label: day.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }),
    slots: SLOT_HOURS[di].map(([h, m], si) => {
      const start = new Date(day);
      start.setHours(h, m, 0, 0);
      return { id: `s${di}${si}`, start: start.getTime() };
    }),
  }));
}
export const SLOT_DAYS = buildSlots(Date.now());
export const slotById = (id) => SLOT_DAYS.flatMap((d) => d.slots).find((s) => s.id === id);

export const INTENT = { HUMAN: 'HUMAN', BOOK: 'BOOK', PRICING: 'PRICING', SSO: 'SSO', DEV: 'DEV', GREET: 'GREET', FALLBACK: 'FALLBACK' };
const INTENT_RULES = [
  [INTENT.HUMAN, /\b(human|person|people|someone|sales|rep|talk to|call me)\b/],
  [INTENT.BOOK, /\b(book|demo|meeting|meet|schedule|calendar|slots?|call)\b/],
  [INTENT.PRICING, /\b(price|pricing|cost|plans?|how much|quote|tiers?)\b|\$/],
  [INTENT.SSO, /\b(sso|saml|okta|oidc|scim)\b|single sign/],
  [INTENT.DEV, /\b(api|integrat\w*|docs?|events?|sdks?|webhooks?|curl)\b/],
  [INTENT.GREET, /^(hi|hey|hello|good (morning|afternoon))\b/],
];
export const detectIntent = (text) => INTENT_RULES.find(([, re]) => re.test(String(text).toLowerCase().trim()))?.[0] ?? INTENT.FALLBACK;
const TOPICS = { [INTENT.PRICING]: 'pricing', [INTENT.BOOK]: 'a demo', [INTENT.DEV]: 'the events API', [INTENT.SSO]: 'SSO' };

const chip = (label) => ({ label });
export const OPENER_CHIPS = [chip('See pricing'), chip('Book a demo'), chip('Do you support SSO?'), chip('Talk to a person')];
export const COPY = {
  opener: 'Hi, I’m Tally, Tallyfold’s AI agent. Yes, I am an eagle. Ask me about the product or pricing, or I can get you to a person.',
  pricing: [
    'Tallyfold has three plans, billed annually:\n\n- **Launch**: $490/mo, up to $1M in billed usage\n- **Scale**: $1,450/mo, up to $10M, adds revenue recognition\n- **Enterprise**: custom, adds SSO, audit logs and a dedicated CSM',
    'Every plan includes unlimited seats and a 14-day sandbox with your real data. Details on [the pricing page](https://tallyfold.com/pricing).\n\n| | Launch | Scale | Enterprise |\n|---|:-:|:-:|:-:|\n| Billed usage | $1M | $10M | Custom |\n| Revenue recognition | — | ✓ | ✓ |\n| SSO and audit logs | — | — | ✓ |',
  ],
  sso: [
    'Yes. SSO is on the **Enterprise** plan: SAML 2.0 or OIDC, tested with Okta, Microsoft Entra ID and Google Workspace.',
    'SCIM provisioning keeps seats in step with your directory, and the audit log records every sign-in. Setup takes about 20 minutes with the [SSO guide](https://tallyfold.com/docs/sso).',
  ],
  dev: [
    'Send each billable action to `POST /v1/events`. Tallyfold rates it against the customer’s plan as it arrives:\n\n```bash\ncurl https://api.tallyfold.com/v1/events \\\n  -H "Authorization: Bearer $TALLYFOLD_KEY" \\\n  -d \'{"id": "evt_1042", "customer": "cus_8421", "metric": "api_calls", "quantity": 120}\'\n```',
    'Events are idempotent on `id`, so retries are safe. The [events reference](https://tallyfold.com/docs/events) lists every field.',
  ],
  book: 'Happy to set that up. Maya Okafor runs demos for teams like yours. Here are her next open times:',
  booked: 'You’re all set. Maya will read this conversation before the call, so anything you add here helps her tailor the demo.',
  repBooked: 'Perfect, that’s on my calendar. The invite is on its way.',
  handoff: 'Of course. I’m bringing in someone from the sales team. It usually takes under 2 minutes.',
  repHello: 'Hi, I’m Maya. I look after new teams at Tallyfold.',
  repTopic: (topic) => `I can see you were asking about ${topic}. What are you billing on today: seats, API calls, or something else?`,
  repCalendar: 'Here’s my calendar, grab whatever works:',
  greet: 'Hi! I can answer questions about Tallyfold, share pricing, or find you a time with the team.',
  fallback: [
    'I don’t have a confident answer to that, and I’d rather not guess. I can share pricing, set up a demo, or bring in someone from the team.',
    'That one’s outside what I know well. Want me to get a person who does?',
  ],
};
const REP_SCRIPT = [
  { text: 'Got it, that’s a **very common setup** for us. Most teams move it over in under two weeks.' },
  { text: 'Want to see it on your own numbers? I can do 30 minutes this week.', card: true },
  { text: 'Noted. I’ll send a short recap by email after we’re done here. The [migration guide](https://tallyfold.com/docs/migrate) covers the import in the meantime.' },
  { text: 'Anything else I can answer while I have you?' },
];

const step = {
  say: (author, text) => ({ type: 'say', author, text }),
  card: (author) => ({ type: 'card', author }),
  chips: (chips) => ({ type: 'chips', chips }),
  wait: (ms) => ({ type: 'wait', ms }),
  patch: (patch) => ({ type: 'patch', patch }),
  join: (rep) => ({ type: 'join', rep }),
};
const FOLLOW_UPS = [chip('Book a demo'), chip('Talk to sales')];

export function planReply(conv, text, forcedIntent) {
  const intent = forcedIntent ?? detectIntent(text);
  if (conv.rep) return { intent, steps: planRep(conv, intent) };
  switch (intent) {
    case INTENT.HUMAN:
      return { intent, steps: [
        step.say('tally', COPY.handoff), step.patch({ handoff: 'connecting' }), step.wait(HANDOFF_JOIN_PAUSE_MS), step.join('maya'), step.wait(400),
        step.say('maya', COPY.repHello), step.say('maya', COPY.repTopic(TOPICS[conv.topic] ?? 'Tallyfold')),
      ] };
    case INTENT.BOOK: return { intent, steps: [step.say('tally', COPY.book), step.card('tally')] };
    case INTENT.PRICING: return { intent, steps: [step.say('tally', COPY.pricing[0]), step.say('tally', COPY.pricing[1]), step.chips(FOLLOW_UPS)] };
    case INTENT.SSO: return { intent, steps: [step.say('tally', COPY.sso[0]), step.say('tally', COPY.sso[1]), step.chips(FOLLOW_UPS)] };
    case INTENT.DEV: return { intent, steps: [step.say('tally', COPY.dev[0]), step.say('tally', COPY.dev[1]), step.chips(FOLLOW_UPS)] };
    case INTENT.GREET: return { intent, steps: [step.say('tally', COPY.greet), step.chips(OPENER_CHIPS)] };
    case INTENT.FALLBACK:
      return { intent, steps: [step.say('tally', COPY.fallback[conv.fallbacks % 2]), step.patch({ fallbacks: conv.fallbacks + 1 }), step.chips(OPENER_CHIPS)] };
    default: throw new Error(`Unknown intent: ${intent}`);
  }
}
function planRep(conv, intent) {
  if (intent === INTENT.BOOK) return [step.say(conv.rep, COPY.repCalendar), step.card(conv.rep)];
  const line = REP_SCRIPT[Math.min(conv.repStep, REP_SCRIPT.length - 1)];
  return [step.say(conv.rep, line.text), ...(line.card ? [step.card(conv.rep)] : []), step.patch({ repStep: conv.repStep + 1 })];
}
const typingMs = (author, text) => (PEOPLE[author].ai ? clamp(700 + 14 * text.length, 900, 2400) : clamp(1200 + 22 * text.length, 1600, 3400));
const FOLLOW_UP_MS = 500;
const CARD_DELAY_MS = 400;
const HANDOFF_JOIN_PAUSE_MS = 2000;

export const makeMessage = (fields) => ({ id: uid('m'), kind: 'text', at: Date.now(), ...fields });
export const makeConversation = () => ({
  id: uid('c'), messages: [], typing: null, chips: null, handoff: 'none', rep: null, topic: null, repStep: 0, fallbacks: 0,
});
export const isPristine = (conv) => !conv.messages.some((m) => m.author === 'visitor');

/** A button's send is once: its text, trimmed, whitespace collapsed and in any case, goes in a ledger checked at click time. */
const onceKey = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const sentOnce = new Map();
export function claimOnce(convId, text) {
  const keys = sentOnce.get(convId) ?? new Set(), k = onceKey(text);
  sentOnce.set(convId, keys);
  if (keys.has(k)) return false;
  keys.add(k);
  return true;
}

/**
 * Plays scripted replies. Each conversation has a FIFO lane, so a visitor can keep typing while a reply is pending.
 * `scale` stretches every wait (the QA strip's 0.25x speed).
 */
export function createRunner(io) {
  let token = 0;
  const timers = new Set();
  const lanes = new Map();
  const CANCELLED = Symbol('cancelled');
  const sleep = (ms, t) => new Promise((resolve, reject) => {
    const id = setTimeout(() => { timers.delete(id); if (t === token) resolve(); else reject(CANCELLED); }, ms * (io.scale?.() ?? 1));
    timers.add(id);
  });
  function enqueue(convId, job) {
    const t = token;
    const lane = (lanes.get(convId) ?? Promise.resolve())
      .then(() => (t === token ? job(t) : undefined))
      .catch((e) => { if (e !== CANCELLED) io.emit('error', { message: String(e?.message ?? e) }); });
    lanes.set(convId, lane);
  }
  async function run(convId, steps, t) {
    let lastAuthor = null;
    for (const s of steps) {
      switch (s.type) {
        case 'say':
          io.patch(convId, { typing: s.author });
          await sleep(lastAuthor === s.author ? FOLLOW_UP_MS : typingMs(s.author, s.text), t);
          io.patch(convId, { typing: null });
          io.append(convId, makeMessage({ author: s.author, text: s.text }));
          await io.settled?.(); // the theme lets a line finish typing out before the next one starts
          lastAuthor = s.author;
          break;
        case 'card':
          await sleep(CARD_DELAY_MS, t);
          io.append(convId, makeMessage({ author: s.author, kind: 'booking', booking: { state: 'picking', slotId: null, email: null } }));
          io.emit('meeting_offered', { conversationId: convId });
          break;
        case 'chips': io.patch(convId, { chips: s.chips }); break;
        case 'wait': await sleep(s.ms, t); break;
        case 'patch': io.patch(convId, s.patch); break;
        case 'join': io.join(convId, s.rep); lastAuthor = null; break;
        default: throw new Error(`Unknown step: ${s.type}`);
      }
    }
  }
  return {
    reply(convId, text, forcedIntent) {
      enqueue(convId, (t) => {
        const { intent, steps } = planReply(io.getConv(convId), text, forcedIntent);
        io.noteIntent(convId, intent);
        return run(convId, steps, t);
      });
    },
    play(convId, steps) { enqueue(convId, (t) => run(convId, steps, t)); },
    cancel() {
      token += 1;
      timers.forEach(clearTimeout);
      timers.clear();
      lanes.clear();
    },
  };
}
export { step };
