const SINGLETON_FIELDS = new Set([
  "phone",
  "linkedin",
  "portfolio",
  "universityName",
  "summary",
]);

function getEntityIdentityKey(diff) {
  const field = diff?.field;
  const val = diff?.suggestedValue;
  if (!field) return null;

  if (SINGLETON_FIELDS.has(field)) {
    return `singleton::${field}`;
  }

  if (field === "skills") {
    return "skills::all";
  }

  if (field === "experience" && val && typeof val === "object") {
    const title = String(val.title || "").trim().toLowerCase();
    const company = String(val.company || "").trim().toLowerCase();
    return title || company ? `experience::${title}::${company}` : null;
  }

  if (field === "projects" && val && typeof val === "object") {
    const name = String(val.name || "").trim().toLowerCase();
    return name ? `projects::${name}` : null;
  }

  if (field === "certifications" && val && typeof val === "object") {
    const name = String(val.name || "").trim().toLowerCase();
    return name ? `certifications::${name}` : null;
  }

  if (field === "languages" && val && typeof val === "object") {
    const lang = String(val.language || "").trim().toLowerCase();
    return lang ? `languages::${lang}` : null;
  }

  return `${field}::${JSON.stringify(val)}`;
}

function isAlreadyOnProfile(diff, user = {}, profile = {}) {
  const field = diff?.field;
  const val = diff?.suggestedValue;

  if (field === "summary") {
    return Boolean(profile?.summary && String(profile.summary).trim());
  }

  if (["phone", "linkedin", "portfolio"].includes(field)) {
    const current = String(user?.[field] || "").trim();
    const suggested = String(val || "").trim();
    return !suggested || current === suggested;
  }

  if (field === "universityName") {
    return Boolean(user?.universityName && String(user.universityName).trim());
  }

  if (field === "experience" && val && typeof val === "object") {
    return (profile?.experience || []).some(
      (e) =>
        String(e.company || "").trim().toLowerCase() ===
          String(val.company || "").trim().toLowerCase() &&
        String(e.title || "").trim().toLowerCase() ===
          String(val.title || "").trim().toLowerCase()
    );
  }

  if (field === "projects" && val && typeof val === "object") {
    return (profile?.projects || []).some(
      (p) =>
        String(p.name || "").trim().toLowerCase() ===
        String(val.name || "").trim().toLowerCase()
    );
  }

  if (field === "certifications" && val && typeof val === "object") {
    return (profile?.certifications || []).some(
      (c) =>
        String(c.name || "").trim().toLowerCase() ===
        String(val.name || "").trim().toLowerCase()
    );
  }

  if (field === "languages" && val && typeof val === "object") {
    return (profile?.languages || []).some(
      (l) =>
        String(l.language || "").trim().toLowerCase() ===
        String(val.language || "").trim().toLowerCase()
    );
  }

  return false;
}

function toPlain(doc) {
  if (!doc) return doc;
  return typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
}

/**
 * Merges and deduplicates pending profile diffs so each category/entity appears at most once:
 * - Singleton fields (phone, linkedin, portfolio, universityName, summary): keeps latest only.
 * - Skills: merges unique new skills (case-insensitive) into a single "Skills" recommendation.
 * - Experience/Projects/Certifications/Languages: keeps one per normalized item identity.
 */
function mergeAndDedupePendingDiffs(existingAllDiffs = [], incomingDiffs = [], user = {}, profile = {}) {
  const historyDiffs = [];
  const pendingExisting = [];

  for (const raw of existingAllDiffs) {
    const d = toPlain(raw);
    if (d?.status === "pending") {
      pendingExisting.push(d);
    } else if (d) {
      historyDiffs.push(d);
    }
  }

  const existingUserSkillsLower = new Set(
    (user?.skills || []).map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
  );

  // Order matters: existing pending first, then incoming (later overwrites/merges older)
  const combinedPending = [
    ...pendingExisting.map((d) => ({ item: d, isIncoming: false })),
    ...incomingDiffs.map((d) => ({ item: { ...toPlain(d), status: "pending" }, isIncoming: true })),
  ];

  const dedupedByKey = new Map();
  const mergedSkillsMap = new Map(); // lower -> original casing
  let latestSkillsMeta = null;
  let preservedSkillsId = null;
  let newItemsAddedCount = 0;

  for (const { item, isIncoming } of combinedPending) {
    if (!item || !item.field) continue;

    if (item.field === "skills") {
      const rawArr = Array.isArray(item.suggestedValue)
        ? item.suggestedValue
        : item.suggestedValue
        ? [item.suggestedValue]
        : [];
      let addedNewSkillThisEntry = false;
      for (const s of rawArr) {
        const clean = String(s || "").trim();
        const lower = clean.toLowerCase();
        if (!clean || existingUserSkillsLower.has(lower)) continue;
        if (!mergedSkillsMap.has(lower)) {
          mergedSkillsMap.set(lower, clean);
          if (isIncoming) addedNewSkillThisEntry = true;
        }
      }
      if (isIncoming && addedNewSkillThisEntry) {
        newItemsAddedCount += 1;
      }
      if (item._id) preservedSkillsId = item._id;
      latestSkillsMeta = item;
      continue;
    }

    if (isAlreadyOnProfile(item, user, profile)) {
      continue;
    }

    const key = getEntityIdentityKey(item);
    if (!key) continue;

    const alreadyHadKey = dedupedByKey.has(key);
    const prev = dedupedByKey.get(key);

    if (prev && isIncoming) {
      // Update existing pending entry in place if value changed, without creating a duplicate card
      const prevValStr = JSON.stringify(prev.suggestedValue);
      const nextValStr = JSON.stringify(item.suggestedValue);
      if (prevValStr !== nextValStr) {
        newItemsAddedCount += 1;
      }
      const mergedItem = {
        ...prev,
        ...item,
        status: "pending",
      };
      if (prev._id || item._id) {
        mergedItem._id = prev._id || item._id;
      }
      dedupedByKey.set(key, mergedItem);
    } else {
      if (isIncoming && !alreadyHadKey) {
        newItemsAddedCount += 1;
      }
      const nextItem = { ...item };
      if (prev?._id && !nextItem._id) {
        nextItem._id = prev._id;
      }
      dedupedByKey.set(key, nextItem);
    }
  }

  const finalPending = Array.from(dedupedByKey.values());

  if (mergedSkillsMap.size > 0 && latestSkillsMeta) {
    const mergedSkills = Array.from(mergedSkillsMap.values());
    const skillsCard = {
      ...latestSkillsMeta,
      field: "skills",
      target: "userwebapp",
      section: latestSkillsMeta.section || "skills",
      label: `Skills (${mergedSkills.length} new found)`,
      currentValue: user?.skills || [],
      suggestedValue: mergedSkills,
      status: "pending",
    };
    if (preservedSkillsId) {
      skillsCard._id = preservedSkillsId;
    }
    finalPending.unshift(skillsCard);
  }

  // Detect whether stored pending diffs changed compared to previous pendingExisting
  const serializePending = (arr) =>
    arr.map((d) => `${d.field}|${d.label}|${JSON.stringify(d.suggestedValue)}`).join("||");

  const changed =
    incomingDiffs.length > 0 ||
    serializePending(pendingExisting) !== serializePending(finalPending);

  return {
    allDiffs: [...historyDiffs, ...finalPending],
    pendingDiffs: finalPending,
    changed,
    newItemsAddedCount,
  };
}

module.exports = {
  SINGLETON_FIELDS,
  mergeAndDedupePendingDiffs,
};
