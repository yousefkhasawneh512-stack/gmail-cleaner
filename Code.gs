/**
 * Gmail Cleaner
 * Runs inside your own Google account. Junk goes to Trash, never straight to
 * permanent deletion, so you can restore it from there.
 */

const BATCH_SIZE = 50;
const AUTO_LIMIT_PER_GROUP = 300;
const YOUTUBE_LIKES_LIMIT = 3;

const GROUPS = {
  spam: { label: 'Spam', query: 'in:spam' },
  promotions: { label: 'Promotions', query: 'category:promotions' },
  social: { label: 'Social', query: 'category:social' },
  forums: { label: 'Forums', query: 'category:forums' },
  updates: { label: 'Updates', query: 'category:updates' }
};

const DEFAULTS = {
  groups: ['spam', 'promotions', 'social'],
  olderThanDays: 7,
  keepSenders: [],
  keepWords: [
    'invoice', 'receipt', 'your order', 'payment', 'bill', 'statement', 'bank',
    'tax', 'salary', 'password', 'security', 'verification', 'ticket',
    'booking', 'reservation', 'flight', 'visa', 'appointment', 'doctor',
    'school', 'university', 'interview',
    'فاتورة', 'دفع', 'بنك', 'حجز', 'موعد', 'تذكرة', 'جامعة', 'مدرسة'
  ],
  autoClean: false
};

/** Serves the page. */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Gmail Cleaner')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getState() {
  return {
    settings: loadSettings_(),
    groups: Object.keys(GROUPS).map(function (id) {
      return { id: id, label: GROUPS[id].label };
    })
  };
}

function loadSettings_() {
  const raw = PropertiesService.getUserProperties().getProperty('settings');
  return cleanSettings_(raw ? JSON.parse(raw) : DEFAULTS);
}

function cleanSettings_(s) {
  const days = Math.floor(Number(s.olderThanDays));
  const list = function (value) {
    const seen = {};
    return (Array.isArray(value) ? value : [])
      .map(function (v) { return String(v).trim().toLowerCase(); })
      .filter(function (v) {
        if (!v || seen['_' + v]) return false;
        seen['_' + v] = true;
        return true;
      });
  };
  return {
    groups: list(s.groups).filter(function (g) {
      return Object.prototype.hasOwnProperty.call(GROUPS, g);
    }),
    olderThanDays: days >= 0 ? days : DEFAULTS.olderThanDays,
    keepSenders: list(s.keepSenders),
    keepWords: list(s.keepWords),
    autoClean: s.autoClean === true
  };
}

/** Saves settings, and turns the daily cleanup on or off to match. */
function saveSettings(input) {
  const settings = cleanSettings_(input);
  PropertiesService.getUserProperties()
    .setProperty('settings', JSON.stringify(settings));

  const existing = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'autoClean';
  });
  if (settings.autoClean && existing.length === 0) {
    ScriptApp.newTrigger('autoClean').timeBased().everyDays(1).atHour(4).create();
  } else if (!settings.autoClean) {
    existing.forEach(function (t) { ScriptApp.deleteTrigger(t); });
  }
  return settings;
}

function buildQuery_(groupId, settings) {
  if (!Object.prototype.hasOwnProperty.call(GROUPS, groupId)) {
    throw new Error('Unknown group: ' + groupId);
  }
  let query = GROUPS[groupId].query;
  if (settings.olderThanDays > 0) {
    query += ' older_than:' + settings.olderThanDays + 'd';
  }
  return query + ' -is:starred';
}

/** "Shop <News@Shop.com>" becomes "news@shop.com". */
function address_(from) {
  const match = /<([^<>]+)>\s*$/.exec(from);
  return (match ? match[1] : from).trim().toLowerCase();
}

/** Accepts a full address, or a domain, which also covers its subdomains. */
function senderMatches_(address, rule) {
  const r = rule.replace(/^@/, '');
  if (r.indexOf('@') !== -1) return address === r;
  const domain = address.split('@').pop();
  return domain === r || domain.slice(-(r.length + 1)) === '.' + r;
}

/** Matches at the start of a word, so "bill" finds "Billing" but not "mobill". */
function wordMatches_(subject, word) {
  const text = subject.toLowerCase();
  if (/[^\x00-\x7F]/.test(word)) return text.indexOf(word) !== -1;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-z0-9])' + escaped).test(text);
}

/** Sorts YouTube mail into 'like', 'noise' or 'keep'. Anything unusual is kept. */
function youTubeKind_(subject) {
  const s = subject.toLowerCase();
  if (/^new reply\b|replied to|started a premiere|premieres? (now|soon)|is live\b|live now|just uploaded|uploaded:/.test(s)) return 'noise';
  if (/\b(loves?|loved|likes?|liked|hearted)\b.*\byour comments?\s*[.!]*$/.test(s)) return 'like';
  return 'keep';
}

function isYouTube_(messages) {
  return messages.some(function (m) {
    return senderMatches_(address_(m.getFrom()), 'youtube.com');
  });
}

let likesToKeep_ = null;

/** Keeps a few comment likes. If there are more, keeps only the latest one. */
function isLikeToKeep_(thread) {
  if (!likesToKeep_) {
    const likes = GmailApp.search('from:youtube.com subject:comment', 0, 100)
      .filter(function (t) { return youTubeKind_(t.getFirstMessageSubject() || '') === 'like'; })
      .sort(function (a, b) { return b.getLastMessageDate() - a.getLastMessageDate(); });
    likesToKeep_ = (likes.length > YOUTUBE_LIKES_LIMIT ? likes.slice(0, 1) : likes)
      .map(function (t) { return t.getId(); });
  }
  return likesToKeep_.indexOf(thread.getId()) !== -1;
}

/** The safety check. Every conversation passes through it before being moved. */
function isProtected_(thread, messages, groupId, settings, myAddresses) {
  if (thread.hasStarredMessages()) return true;

  const senders = messages.map(function (m) { return address_(m.getFrom()); });
  if (senders.some(function (a) {
    return settings.keepSenders.some(function (r) { return senderMatches_(a, r); });
  })) return true;

  // Fake invoices and bank alerts are common in spam, so the remaining
  // rules would protect the wrong things there.
  if (groupId === 'spam') return false;

  if (thread.isImportant()) return true;
  if (senders.some(function (a) { return myAddresses.indexOf(a) !== -1; })) return true;
  if (thread.getLabels().length > 0) return true;
  if (isYouTube_(messages)) {
    const kind = youTubeKind_(messages[0].getSubject() || '');
    return kind === 'keep' || (kind === 'like' && isLikeToKeep_(thread));
  }
  return messages.some(function (m) {
    const subject = m.getSubject() || '';
    return settings.keepWords.some(function (w) { return wordMatches_(subject, w); });
  });
}

function myAddresses_() {
  return [Session.getEffectiveUser().getEmail()]
    .concat(GmailApp.getAliases())
    .map(function (a) { return a.toLowerCase(); });
}

/** Lists one page of junk. Changes nothing. */
function scanBatch(groupId, offset) {
  const settings = loadSettings_();
  const threads = GmailApp.search(buildQuery_(groupId, settings), offset, BATCH_SIZE);
  const messages = threads.length ? GmailApp.getMessagesForThreads(threads) : [];
  const mine = myAddresses_();
  const items = [];
  let kept = 0;

  threads.forEach(function (thread, i) {
    if (!messages[i].length ||
        isProtected_(thread, messages[i], groupId, settings, mine)) {
      kept++;
      return;
    }
    items.push({
      id: thread.getId(),
      sender: address_(messages[i][0].getFrom()),
      subject: messages[i][0].getSubject() || '(no subject)'
    });
  });
  return {
    items: items,
    kept: kept,
    nextOffset: offset + threads.length,
    done: threads.length < BATCH_SIZE
  };
}

/** Moves the approved conversations to Trash, checking each one again first. */
function trashBatch(groupId, ids) {
  if (!Object.prototype.hasOwnProperty.call(GROUPS, groupId)) {
    throw new Error('Unknown group: ' + groupId);
  }
  if (!Array.isArray(ids) || ids.length > BATCH_SIZE) {
    throw new Error('Too many conversations in one batch.');
  }
  const settings = loadSettings_();
  const mine = myAddresses_();
  const threads = ids
    .map(function (id) { return GmailApp.getThreadById(id); })
    .filter(function (t) { return t && !t.isInTrash(); });
  if (!threads.length) return { trashed: 0 };

  const messages = GmailApp.getMessagesForThreads(threads);
  const junk = threads.filter(function (t, i) {
    return messages[i].length && !isProtected_(t, messages[i], groupId, settings, mine);
  });
  if (junk.length) GmailApp.moveThreadsToTrash(junk);
  return { trashed: junk.length };
}

/** Daily cleanup. Only runs if you switched it on. */
function autoClean() {
  const settings = loadSettings_();
  if (!settings.autoClean) return;
  settings.groups.forEach(function (groupId) {
    // Collect first and move afterwards, so moving mail can't shift the pages.
    const ids = [];
    let offset = 0;
    let done = false;
    while (!done && offset < AUTO_LIMIT_PER_GROUP) {
      const page = scanBatch(groupId, offset);
      page.items.forEach(function (item) { ids.push(item.id); });
      offset = page.nextOffset;
      done = page.done;
    }
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      trashBatch(groupId, ids.slice(i, i + BATCH_SIZE));
    }
  });
}
