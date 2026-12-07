// n8n Code node, "Run Once for All Items". One input item per board: { company, ats, response, existingUrls? }.
// `response` = the HTTP body (Continue On Fail error items have no body and are skipped).
// Output: one item per new Israel SWE job { title, company, url, description, location, isIsrael, source, isStudent, needsDescription }.
// Dedup: pass the URLs already in Notion Jobs as `existingUrls` on any item (or set EXISTING in the wrapper).

const ISRAEL = /israel|tel[ -]?aviv|jerusalem|haifa|herzliya|ramat[ -]gan|petah[ -]tikva|petach|netanya|raanana|ra'anana|rehovot|rishon|beer[ -]sheva|be'er|kfar[ -]saba|hod[ -]hasharon|yokneam|modi'?in|holon|bnei[ -]brak|givatayim|rosh[ -]ha'?ayin|airport city|\bIL\b/i;
// Target track: SWE. Student positions come first (isStudent); a student title alone is not enough to count as SWE.
const SWE = /software|developer|engineer|backend|back-end|frontend|front-end|full[ -]?stack|programmer|algorithm|r&d/i;
const STUDENT = /\bstudents?\b|\binterns?\b|\binternship\b|סטודנט|מתמחה/i;
const NOT_SWE = /senior|sr\.|staff|principal|lead\b|manager|director|\bvp\b|head of|architect|hardware|sales|support|devops|qa\b|test|data scientist|security researcher|mechanical|electrical|fpga|firmware|solution|physical design|verification|quantitative|cyber defen[cs]e|analog|\brtl\b|asic|\bvlsi\b|\bsoc\b|silicon|leader|expert|experienced|process management|dft|\bchip\b/i;

const stripHtml = (html) => String(html ?? '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/<(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

// Each mapper returns [{ title, url, location, description, country? }] from one board response.
const MAPPERS = {
  greenhouse: (r) => (r?.jobs ?? []).map((j) => ({ title: j.title, url: j.absolute_url, location: j.location?.name, description: stripHtml(j.content) })),
  lever: (r) => (Array.isArray(r) ? r : []).map((j) => ({ title: j.text, url: j.hostedUrl, location: j.categories?.location, country: j.country, description: j.descriptionPlain })),
  ashby: (r) => (r?.jobs ?? []).map((j) => ({
    title: j.title, url: j.jobUrl, location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].join(', '),
    country: j.address?.postalAddress?.addressCountry, description: j.descriptionPlain,
  })),
  // List endpoint has no description: the workflow fetches `ref` per job later (needsDescription).
  smartrecruiters: (r) => (r?.content ?? []).map((j) => ({
    title: j.name, url: j.ref, location: [j.location?.city, j.location?.country].filter(Boolean).join(', '), country: j.location?.country, description: '',
  })),
};

function normalizeJobs(boards, existingUrls = []) {
  const seen = new Set(existingUrls);
  const jobs = [];
  for (const { company, ats, response } of boards) {
    const map = MAPPERS[String(ats).toLowerCase()];
    if (!map || !response || response.error) continue; // unknown ATS or failed board: skipped, not fatal
    for (const j of map(response)) {
      const isIsrael = j.country?.toLowerCase() === 'il' || j.country?.toLowerCase() === 'israel' || ISRAEL.test(j.location ?? '');
      if (!j.url || !isIsrael || !SWE.test(j.title ?? '') || NOT_SWE.test(j.title ?? '') || seen.has(j.url)) continue;
      seen.add(j.url);
      jobs.push({
        title: j.title, company, url: j.url, description: j.description ?? '', location: j.location ?? '',
        isIsrael, isStudent: STUDENT.test(j.title), source: String(ats).toLowerCase(), needsDescription: !j.description,
      });
    }
  }
  return jobs;
}

// --- n8n wrapper ---
if (typeof $input !== 'undefined') {
  const boards = $input.all().map((item) => item.json);
  const existing = boards.flatMap((b) => b.existingUrls ?? []);
  return normalizeJobs(boards, existing).map((json) => ({ json }));
}
if (typeof module !== 'undefined') module.exports = { normalizeJobs, stripHtml };
