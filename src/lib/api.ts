import type {
  AnnouncementItem,
  BatchItem,
  EnrolledBatch,
  FileOrImageRef,
  HistoryEntry,
  KhazanaChapter,
  KhazanaContentRow,
  KhazanaSubject,
  KhazanaSubTopic,
  KhazanaTopic,
  LectureContentItem,
  TopicItem,
} from '../types/study';

export const BRAND_ICON = '/src/assets/images/study_brand_icon_1796049756998.jpg';
export const TELEGRAM_URL = 'https://t.me/BATCHES4CHEAP';
export const ADMIN_TELEGRAM_URL = 'https://t.me/BATCHES4CHEAP';

export function captureAnonIdFromResponse(res: Response): void {
  if (typeof window === 'undefined') return;
  try {
    const anon = res.headers.get('x-gb-anon-id');
    if (anon && anon.trim()) {
      localStorage.setItem('gb_anon_id', anon.trim());
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<T> {
  const customAnon = typeof window !== 'undefined' ? localStorage.getItem('gb_anon_id') : null;
  const headers = new Headers(init?.headers || {});
  if (customAnon && !headers.has('x-gb-anon-id')) {
    headers.set('x-gb-anon-id', customAnon);
  }
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  captureAnonIdFromResponse(res);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.message) msg = data.message;
      else if (data?.error) msg = data.error;
    } catch {
      // ignore json parse error
    }
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

export function corsFixUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://cors.testfile.eu.org/')) return trimmed;
  if (/^https?:\/\/static\.pw\.live\//i.test(trimmed)) {
    return `https://cors.testfile.eu.org/${trimmed.replace(/^https?:\/\//i, '')}`;
  }
  return trimmed;
}

function arshyaFetch<T = Record<string, unknown>>(path: string): Promise<T> {
  return apiFetch<T>(`/api/nx/arshya?path=${encodeURIComponent(path)}`);
}

export function resolveKhazanaProgramId(batch: Partial<BatchItem> | null, fallbackName?: string): string {
  if (batch?.khazanaProgramId) return batch.khazanaProgramId;
  const text = `${batch?.name || batch?.batchName || fallbackName || ''} ${batch?.class || ''} ${(batch?.exam || []).join(' ')}`.toLowerCase();
  if (text.includes('class 9') || text.includes('9th') || text.includes('neev')) return '62e541ce2d69e6001129d8bd';
  if (text.includes('class 10') || text.includes('10th') || text.includes('udaan')) return '62e6939eedf07d00114c9f06';
  if (text.includes('prayas') || text.includes('jee') || text.includes('arjuna jee') || text.includes('lakshya jee')) return '62c7bcec812cae001195d121';
  if (text.includes('arjuna') && text.includes('neet')) return '62cc8e68ae30df00118980dc';
  if (text.includes('lakshya') && text.includes('neet')) return '62cd4128972ca20018b4c092';
  if (text.includes('yakeen') || text.includes('neet')) return '62c7bd151690a10018df0307';
  return '62e6939eedf07d00114c9f06';
}

export interface BatchesResponse {
  success?: boolean;
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  data?: BatchItem[];
}

export function getAllBatches(page = 1): Promise<BatchesResponse> {
  return apiFetch<BatchesResponse>(`/api/AllBatches?page=${page}`);
}

export function searchBatches(name: string, page = 1): Promise<BatchesResponse> {
  return apiFetch<BatchesResponse>(`/api/searchBatch?name=${encodeURIComponent(name)}&page=${page}`);
}

const batchCache = new Map<string, Promise<BatchItem>>();
const topicsCache = new Map<string, Promise<TopicItem[]>>();
const scheduleCache = new Map<string, Promise<LectureContentItem | null>>();
const topicVideosCache = new Map<string, Promise<LectureContentItem[]>>();

export function getBatchDetails(batchId: string): Promise<BatchItem> {
  const existing = batchCache.get(batchId);
  if (existing) return existing;

  const p = (async () => {
    const [primary, secondary] = await Promise.allSettled([
      apiFetch<{ data?: BatchItem }>(`/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=details`),
      arshyaFetch<{ data?: BatchItem }>(`/v3/batches/${encodeURIComponent(batchId)}/details`),
    ]);

    const r = primary.status === 'fulfilled' ? primary.value?.data : null;
    const i = secondary.status === 'fulfilled' ? secondary.value?.data : null;

    if (!r && !i) {
      batchCache.delete(batchId);
      throw new Error(
        primary.status === 'rejected' && primary.reason instanceof Error
          ? primary.reason.message
          : 'Unable to load batch details'
      );
    }

    return {
      ...(i || {}),
      ...(r || {}),
      _id: r?._id || i?._id || batchId,
      batchName: r?.batchName || r?.name || i?.batchName || i?.name || 'Batch',
      khazanaProgramId: i?.khazanaProgramId || r?.khazanaProgramId || null,
      class: i?.class || r?.class,
      exam: i?.exam || r?.exam,
      subjects: r?.subjects && r.subjects.length > 0 ? r.subjects : i?.subjects || [],
    };
  })();

  batchCache.set(batchId, p);
  return p;
}

export async function getBatchAnnouncements(batchId: string, page = 1): Promise<AnnouncementItem[]> {
  try {
    const res = await apiFetch<{ data?: AnnouncementItem[] }>(
      `/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=announcement&page=${page}`
    );
    if (Array.isArray(res.data) && res.data.length > 0) return res.data;
  } catch {
    // fallback
  }
  try {
    const res = await arshyaFetch<{ data?: AnnouncementItem[] }>(
      `/v1/batches/${encodeURIComponent(batchId)}/announcement/v2?page=${page}&limit=10`
    );
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export async function getTodaysSchedule(batchId: string): Promise<LectureContentItem[]> {
  const res = await apiFetch<{ data?: LectureContentItem[] }>(`/api/todays-schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId }),
  });
  return Array.isArray(res.data) ? res.data : [];
}

export async function getBatchTests(batchId: string, isSubjective = false): Promise<LectureContentItem[]> {
  try {
    const res = await arshyaFetch<{ data?: LectureContentItem[] }>(
      `/v3/test-service/tests?batchId=${encodeURIComponent(batchId)}&isSubjective=${isSubjective}`
    );
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export function getSubjectTopics(
  batchId: string,
  subjectId: string,
  page = 1,
  subjectSlugHint?: string
): Promise<TopicItem[]> {
  const cacheKey = `${batchId}:${subjectSlugHint || subjectId}:${page}`;
  const cached = topicsCache.get(cacheKey);
  if (cached) return cached;

  const p = (async () => {
    const candidates = [subjectId, subjectSlugHint].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
    if (candidates.length < 2) {
      try {
        const batch = await getBatchDetails(batchId);
        const foundSub = (batch.subjects || []).find(
          (s) => s._id === subjectId || s.subjectId === subjectId || s.slug === subjectId
        );
        if (foundSub?._id && !candidates.includes(foundSub._id)) candidates.push(foundSub._id);
        if (foundSub?.slug && !candidates.includes(foundSub.slug)) candidates.push(foundSub.slug);
      } catch {
        // ignore
      }
    }

    for (const sParam of candidates) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await apiFetch<{ data?: TopicItem[] }>(
            `/api/SubjectInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(sParam)}&page=${page}`
          );
          if (Array.isArray(res.data) && res.data.length > 0) return res.data;
        } catch {
          // retry / fallback
        }
        if (attempt === 0) await new Promise((r) => setTimeout(r, 250));
      }
    }

    for (const sParam of candidates) {
      try {
        const res = await arshyaFetch<{ data?: TopicItem[] }>(
          `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(sParam)}/topics?page=${page}`
        );
        if (Array.isArray(res.data) && res.data.length > 0) return res.data;
      } catch {
        // fallback
      }
    }

    topicsCache.delete(cacheKey);
    return [];
  })();

  topicsCache.set(cacheKey, p);
  return p;
}

export function getLectureSchedule(
  batchId: string,
  subjectId: string,
  contentId: string,
  subjectSlug?: string
): Promise<LectureContentItem | null> {
  const key = `${batchId}:${subjectSlug || subjectId}:${contentId}`;
  const existing = scheduleCache.get(key);
  if (existing) return existing;

  const p = (async () => {
    const candidates = [subjectSlug, subjectId].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
    if (candidates.length < 2) {
      try {
        const batch = await getBatchDetails(batchId);
        const foundSub = (batch.subjects || []).find(
          (s) => s._id === subjectId || s.subjectId === subjectId || s.slug === subjectId || s.slug === subjectSlug
        );
        if (foundSub?.slug && !candidates.includes(foundSub.slug)) candidates.unshift(foundSub.slug);
        if (foundSub?._id && !candidates.includes(foundSub._id)) candidates.push(foundSub._id);
      } catch {
        // ignore
      }
    }

    for (const sParam of candidates) {
      try {
        const res = await apiFetch<{ success?: boolean; data?: LectureContentItem }>(
          `/api/Schedule?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(sParam)}&ContentId=${encodeURIComponent(contentId)}`
        );
        if (res?.data) return res.data;
      } catch {
        // try next
      }
    }
    scheduleCache.delete(key);
    return null;
  })();

  scheduleCache.set(key, p);
  return p;
}

async function resolveSlugHints(
  batchId: string,
  subjectId: string,
  topicId: string,
  subjectSlugHint?: string,
  topicSlugHint?: string,
  topicNameHint?: string
): Promise<{
  subjectSlugs: string[];
  subjectIdsFirst: string[];
  topicIdsFirst: string[];
  topicSlugsFirst: string[];
  resolvedTopicId: string;
  resolvedTopicSlug: string;
  resolvedTopicName: string;
}> {
  let rawSubId = subjectId;
  let subSlug = subjectSlugHint || '';
  let rawTopId = topicId;
  let topSlug = topicSlugHint || '';
  let topName = topicNameHint || '';

  try {
    const batch = await getBatchDetails(batchId);
    const foundSub = (batch.subjects || []).find(
      (s) => s._id === subjectId || s.subjectId === subjectId || s.slug === subjectId || s.slug === subjectSlugHint
    );
    if (foundSub?._id) rawSubId = foundSub._id;
    if (foundSub?.slug) subSlug = foundSub.slug;
  } catch {
    // ignore
  }

  if (topicId && topicId !== 'all' && (!topSlug || !topName || rawTopId === topSlug)) {
    try {
      const topics = await getSubjectTopics(batchId, rawSubId || subjectId, 1, subSlug);
      const foundTop = topics.find((t) => t._id === topicId || t.slug === topicId || t.slug === topicSlugHint);
      if (foundTop) {
        if (foundTop._id) rawTopId = foundTop._id;
        if (foundTop.slug) topSlug = foundTop.slug;
        if (foundTop.name) topName = foundTop.name;
      }
    } catch {
      // ignore
    }
  }

  const subjectSlugs = [subSlug, rawSubId, subjectId].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
  const subjectIdsFirst = [rawSubId, subjectId, subSlug].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
  const topicIdsFirst = [rawTopId, topicId, topSlug].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
  const topicSlugsFirst = [topSlug, rawTopId, topicId].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);

  return {
    subjectSlugs,
    subjectIdsFirst,
    topicIdsFirst,
    topicSlugsFirst,
    resolvedTopicId: rawTopId || topicId,
    resolvedTopicSlug: topSlug || topicSlugHint || '',
    resolvedTopicName: topName,
  };
}

function itemMatchesTopic(
  item: LectureContentItem,
  topicId: string,
  topicSlug: string,
  topicName: string
): boolean {
  if (!topicId || topicId === 'all') return true;
  if (item.chapterId && (item.chapterId === topicId || item.chapterId === topicSlug)) return true;
  if (Array.isArray(item.tagIds) && (item.tagIds.includes(topicId) || (topicSlug && item.tagIds.includes(topicSlug)))) {
    return true;
  }
  const normName = topicName.trim().toLowerCase();
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) {
      if (typeof tag === 'string') {
        if (tag === topicId || tag === topicSlug || (normName && tag.trim().toLowerCase() === normName)) return true;
      } else if (tag && typeof tag === 'object') {
        if (tag._id === topicId || (topicSlug && tag.slug === topicSlug)) return true;
        if (normName && tag.name && tag.name.trim().toLowerCase() === normName) return true;
      }
    }
  }
  return false;
}

async function fetchTopicInfoWithRetry(
  batchId: string,
  subjectParam: string,
  topicParam: string,
  contentType: string,
  page: number
): Promise<LectureContentItem[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await apiFetch<{ data?: LectureContentItem[] }>(
        `/api/TopicInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(
          subjectParam
        )}&TopicId=${encodeURIComponent(topicParam)}&ContentType=${encodeURIComponent(contentType)}&page=${page}`
      );
      if (Array.isArray(res.data) && res.data.length > 0) return res.data;
    } catch {
      // retry on next attempt
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 220));
  }
  return [];
}

async function fetchTopicVideosResolved(
  batchId: string,
  subjectId: string,
  topicId: string,
  page: number,
  subjectSlugHint?: string,
  topicSlugHint?: string,
  topicNameHint?: string
): Promise<{ items: LectureContentItem[]; preferredSubjectSlug: string }> {
  const {
    subjectSlugs,
    subjectIdsFirst,
    topicIdsFirst,
    topicSlugsFirst,
    resolvedTopicId,
    resolvedTopicSlug,
    resolvedTopicName,
  } = await resolveSlugHints(batchId, subjectId, topicId, subjectSlugHint, topicSlugHint, topicNameHint);

  // 1. Direct query order:
  //    - For TopicId=all, raw subject _id works more reliably than slug.
  //    - For specific chapters, try slug & id combinations.
  const subOrder = topicId === 'all' ? subjectIdsFirst : subjectSlugs;
  const topOrder = topicId === 'all' ? ['all'] : topicSlugsFirst;

  for (const sParam of subOrder) {
    for (const tParam of topOrder) {
      const data = await fetchTopicInfoWithRetry(batchId, sParam, tParam, 'videos', page);
      if (data.length > 0) {
        return { items: data, preferredSubjectSlug: sParam };
      }
    }
  }

  // 2. If specific chapter query returned empty (common on batches where upstream only populates TopicId=all),
  //    fetch TopicId=all across pages 1..3 and filter lectures by chapter tags!
  if (topicId !== 'all' && page === 1) {
    for (const sParam of subjectIdsFirst) {
      const matched: LectureContentItem[] = [];
      const seen = new Set<string>();
      for (let pNum = 1; pNum <= 3; pNum++) {
        const allItems = await fetchTopicInfoWithRetry(batchId, sParam, 'all', 'videos', pNum);
        if (allItems.length === 0) break;
        for (const item of allItems) {
          if (
            item?._id &&
            !seen.has(item._id) &&
            itemMatchesTopic(item, resolvedTopicId, resolvedTopicSlug, resolvedTopicName)
          ) {
            seen.add(item._id);
            matched.push(item);
          }
        }
        if (allItems.length < 18) break;
      }
      if (matched.length > 0) {
        return { items: matched, preferredSubjectSlug: sParam };
      }
    }
  }

  // 3. If user selected "All Content" (`topicId === 'all'`) and `TopicId=all` returned empty
  //    (e.g. Business Laws page 1, or Accounting page 2), aggregate chapter videos using BOTH chap._id and chap.slug!
  if (topicId === 'all' && (page === 1 || page === 2)) {
    try {
      const topics = await getSubjectTopics(batchId, subjectIdsFirst[0] || subjectId, 1, subjectSlugs[0]);
      const sorted = [...topics].sort(
        (a, b) => (b.lectureVideos ?? b.videos ?? 0) - (a.lectureVideos ?? a.videos ?? 0)
      );
      const topChapters = sorted.slice(0, 20);
      const collected: LectureContentItem[] = [];
      const seen = new Set<string>();
      const results = await Promise.allSettled(
        topChapters.map(async (chap) => {
          const chapCandidates = [chap._id, chap.slug].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
          for (const sParam of subjectSlugs) {
            for (const cParam of chapCandidates) {
              const data = await fetchTopicInfoWithRetry(batchId, sParam, cParam, 'videos', 1);
              if (data.length > 0) return data;
            }
          }
          return [];
        })
      );
      for (const r of results) {
        if (r.status === 'fulfilled') {
          for (const item of r.value) {
            if (item?._id && !seen.has(item._id)) {
              seen.add(item._id);
              collected.push(item);
            }
          }
        }
      }
      if (collected.length > 0) {
        return { items: collected, preferredSubjectSlug: subjectSlugs[0] || subjectId };
      }
    } catch {
      // ignore
    }
  }

  // 4. Secondary fallback via arshya service
  for (const sParam of subjectIdsFirst) {
    for (const tParam of topicIdsFirst) {
      try {
        const skip = Math.max(0, (page - 1) * 20);
        const res = await arshyaFetch<{ data?: LectureContentItem[] }>(
          `/batch-service/v3/batch-subject-schedules/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(
            sParam
          )}/contents?skip=${skip}&limit=20&contentType=LECTURES&contentFilter=ALL${
            tParam && tParam !== 'all' ? `&tagId=${encodeURIComponent(tParam)}` : ''
          }`
        );
        if (Array.isArray(res.data) && res.data.length > 0) {
          return { items: res.data, preferredSubjectSlug: sParam };
        }
      } catch {
        // try next
      }
    }
  }

  return { items: [], preferredSubjectSlug: subjectSlugs[0] || subjectId };
}

async function fetchTopicSchedules(
  batchId: string,
  subjectId: string,
  topicId: string,
  page: number,
  subjectSlugHint?: string,
  topicSlugHint?: string,
  topicNameHint?: string
): Promise<LectureContentItem[]> {
  const key = `${batchId}:${subjectSlugHint || subjectId}:${topicSlugHint || topicId}:${page}`;
  const cached = topicVideosCache.get(key);
  if (cached) return cached;

  const p = (async () => {
    const { items, preferredSubjectSlug } = await fetchTopicVideosResolved(
      batchId,
      subjectId,
      topicId,
      page,
      subjectSlugHint,
      topicSlugHint,
      topicNameHint
    );
    if (items.length === 0) {
      topicVideosCache.delete(key);
      return [];
    }

    // Fetch Schedule details with bounded concurrency of 3 to hydrate homeworkIds, exerciseIds, and dpp
    const hydrated: LectureContentItem[] = new Array(items.length);
    let cursor = 0;
    const worker = async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx];
        const sch = await getLectureSchedule(batchId, subjectId, item._id, preferredSubjectSlug || subjectSlugHint);
        hydrated[idx] = sch
          ? {
              ...item,
              homeworkIds: sch.homeworkIds && sch.homeworkIds.length > 0 ? sch.homeworkIds : item.homeworkIds,
              exerciseIds: sch.exerciseIds && sch.exerciseIds.length > 0 ? sch.exerciseIds : item.exerciseIds,
              dpp: sch.dpp || item.dpp,
            }
          : item;
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, items.length) }, () => worker()));
    return hydrated;
  })();

  topicVideosCache.set(key, p);
  return p;
}

export async function getTopicContent(
  batchId: string,
  subjectId: string,
  topicId: string,
  contentType: string,
  page = 1,
  hints?: { subjectSlug?: string; topicSlug?: string; topicName?: string }
): Promise<LectureContentItem[]> {
  if (contentType === 'videos') {
    const { items } = await fetchTopicVideosResolved(
      batchId,
      subjectId,
      topicId,
      page,
      hints?.subjectSlug,
      hints?.topicSlug,
      hints?.topicName
    );
    return items;
  }

  const {
    subjectSlugs,
    subjectIdsFirst,
    topicSlugsFirst,
    resolvedTopicId,
    resolvedTopicSlug,
    resolvedTopicName,
  } = await resolveSlugHints(batchId, subjectId, topicId, hints?.subjectSlug, hints?.topicSlug, hints?.topicName);

  // 1. Try TopicInfo direct endpoints across subject & topic candidates
  for (const sParam of subjectSlugs) {
    for (const tParam of topicSlugsFirst) {
      const data = await fetchTopicInfoWithRetry(batchId, sParam, tParam, contentType, page);
      if (data.length > 0) return data;
    }
  }

  // Try TopicId=all filtered by chapter tags if specific chapter returned empty
  if (topicId !== 'all' && page === 1) {
    for (const sParam of subjectIdsFirst) {
      const allData = await fetchTopicInfoWithRetry(batchId, sParam, 'all', contentType, 1);
      if (allData.length > 0) {
        const filtered = allData.filter((item) =>
          itemMatchesTopic(item, resolvedTopicId, resolvedTopicSlug, resolvedTopicName)
        );
        if (filtered.length > 0) return filtered;
      }
    }
  }

  // 2. Fallback to arshya endpoints
  if (contentType === 'exercises') {
    try {
      const chapterPart = topicId && topicId !== 'all' ? `&chapterId=${encodeURIComponent(resolvedTopicId)}` : '';
      const res = await arshyaFetch<{ data?: LectureContentItem[] }>(
        `/v3/test-service/tests/new-dpp-list?page=${page}&batchId=${encodeURIComponent(
          batchId
        )}&batchSubjectId=${encodeURIComponent(subjectIdsFirst[0] || subjectId)}${chapterPart}&dppType=ALL&limit=20`
      );
      if (Array.isArray(res.data) && res.data.length > 0) return res.data;
    } catch {
      // fallback
    }
  } else {
    try {
      const tagPart = topicId && topicId !== 'all' ? `tag=${encodeURIComponent(resolvedTopicId)}&` : '';
      const res = await arshyaFetch<{ data?: LectureContentItem[] }>(
        `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(
          subjectIdsFirst[0] || subjectId
        )}/contents?${tagPart}contentType=${encodeURIComponent(contentType)}&page=${page}`
      );
      if (Array.isArray(res.data) && res.data.length > 0) return res.data;
    } catch {
      // fallback
    }
  }

  // 3. Fallback/derive from hydrated lecture schedules (`homeworkIds` / `exerciseIds` / `dpp`)
  const lectures = await fetchTopicSchedules(
    batchId,
    subjectId,
    topicId,
    page,
    hints?.subjectSlug,
    hints?.topicSlug,
    hints?.topicName
  );
  if (lectures.length === 0) return [];

  if (contentType === 'exercises') {
    const out: LectureContentItem[] = [];
    for (const lec of lectures) {
      const exs = lec.exerciseIds || [];
      if (exs.length > 0) {
        for (const ex of exs) {
          out.push({
            _id: ex._id || lec._id,
            title: ex.title || `${lec.topic || 'DPP'} Quiz`,
            date: lec.date || lec.startTime,
            startTime: lec.startTime,
            exerciseIds: [ex],
          });
        }
      }
    }
    return out;
  }

  if (contentType === 'DppVideos') {
    const dppVids: LectureContentItem[] = [];
    for (const lec of lectures) {
      if (lec.dpp?.url) {
        dppVids.push({
          _id: lec.dpp._id || lec._id,
          topic: lec.dpp.topic || `${lec.topic || 'DPP'} Solution Video`,
          date: lec.date || lec.startTime,
          url: lec.dpp.url,
          urlType: lec.dpp.urlType || 'penpencilvdo',
          videoDetails: lec.dpp.videoDetails || {
            name: lec.dpp.topic || `${lec.topic || 'DPP'} Solution`,
            image: lec.videoDetails?.image,
            videoUrl: lec.dpp.url,
          },
        });
      }
      for (const hw of lec.homeworkIds || []) {
        if (hw.solutionVideoUrl && hw.solutionVideoType && hw.solutionVideoType !== 'none') {
          dppVids.push({
            _id: hw._id || lec._id,
            topic: hw.topic || `${lec.topic || 'DPP'} Solution Video`,
            date: lec.date || lec.startTime,
            url: hw.solutionVideoUrl,
            urlType: hw.solutionVideoType,
            videoDetails: {
              name: hw.topic || `${lec.topic || 'DPP'} Solution`,
              image: lec.videoDetails?.image,
              videoUrl: hw.solutionVideoUrl,
            },
          });
        }
      }
    }
    return dppVids;
  }

  if (contentType === 'notes' || contentType === 'DppNotes') {
    const allNoteItems: LectureContentItem[] = [];
    const dppOnlyItems: LectureContentItem[] = [];
    for (const lec of lectures) {
      const hws = [...(lec.homeworkIds || []), ...(lec.dpp?.homeworkIds || [])];
      for (const hw of hws) {
        const label = `${hw.note || ''} ${hw.topic || ''}`.toLowerCase();
        const isDppPdf = /\b(dpp|dha|daily\s*practice|daily\s*home|worksheet|sheet)\b/i.test(label);
        const row: LectureContentItem = {
          _id: `${lec._id}_${hw._id || 'hw'}`,
          topic: hw.topic || hw.note || lec.topic || 'Class Notes',
          date: lec.date || lec.startTime,
          startTime: lec.startTime,
          homeworkIds: [hw],
        };
        if (isDppPdf) {
          dppOnlyItems.push(row);
        } else {
          allNoteItems.push(row);
        }
      }
    }
    if (contentType === 'DppNotes') {
      return dppOnlyItems;
    }
    return allNoteItems.length > 0 ? allNoteItems : dppOnlyItems;
  }

  return [];
}

export async function getKhazanaSubjects(programId: string): Promise<KhazanaSubject[]> {
  const res = await arshyaFetch<{ data?: { filters?: Array<{ key: string; options?: KhazanaSubject[] }> } }>(
    `/v2/programs/${encodeURIComponent(programId)}/filters?page=1&limit=20`
  );
  const options = res.data?.filters?.find((f) => f.key === 'subjectId')?.options || [];
  return options.filter((o) => o.value && o.value !== 'all');
}

export async function getKhazanaChapters(programId: string, subjectValue: string, page = 1, limit = 25): Promise<KhazanaChapter[]> {
  const res = await arshyaFetch<{ data?: KhazanaChapter[] }>(
    `/v2/programs/${encodeURIComponent(programId)}/subjects/${encodeURIComponent(subjectValue)}/chapters/list?page=${page}&limit=${limit}`
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function getKhazanaTopics(programId: string, subjectValue: string, chapterId: string, page = 1, limit = 25): Promise<KhazanaTopic[]> {
  const res = await arshyaFetch<{ data?: KhazanaTopic[] }>(
    `/v2/programs/${encodeURIComponent(programId)}/subjects/${encodeURIComponent(subjectValue)}/chapters/${encodeURIComponent(chapterId)}/topics?page=${page}&limit=${limit}`
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function getKhazanaSubTopics(programId: string, subjectValue: string, chapterId: string, topicId: string): Promise<KhazanaSubTopic[]> {
  const res = await arshyaFetch<{ data?: KhazanaSubTopic[] }>(
    `/v2/programs/${encodeURIComponent(programId)}/subjects/${encodeURIComponent(subjectValue)}/chapters/${encodeURIComponent(chapterId)}/topics/${encodeURIComponent(topicId)}/contents/sub-topic?page=1&limit=50`
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function getKhazanaContents(
  programId: string,
  subjectValue: string,
  chapterId: string,
  topicId: string,
  subTopicId: string,
  page = 1,
  limit = 25
): Promise<KhazanaContentRow[]> {
  const res = await arshyaFetch<{ data?: KhazanaContentRow[] }>(
    `/v2/programs/${encodeURIComponent(programId)}/subjects/${encodeURIComponent(subjectValue)}/chapters/${encodeURIComponent(chapterId)}/topics/${encodeURIComponent(topicId)}/sub-topic/${encodeURIComponent(subTopicId)}/contents?page=${page}&limit=${limit}`
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function getAboutMe(): Promise<{ enrolledBatches: EnrolledBatch[] }> {
  const res = await apiFetch<{ enrolledBatches?: EnrolledBatch[] }>(`/api/AboutMe`);
  return { enrolledBatches: Array.isArray(res.enrolledBatches) ? res.enrolledBatches : [] };
}

export function enrollBatch(batchId: string, name: string) {
  return apiFetch(`/api/enrollBatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, name }),
  });
}

export function unenrollBatch(batchId: string, name: string) {
  return apiFetch(`/api/UnenrollBatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, name }),
  });
}

export function resolveFileUrl(ref: FileOrImageRef | string | null | undefined): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref.trim();
  if (ref.url && typeof ref.url === 'string' && ref.url.trim()) return ref.url.trim();
  if (ref.fileUrl && typeof ref.fileUrl === 'string' && ref.fileUrl.trim()) return ref.fileUrl.trim();
  const baseUrl = (ref.baseUrl || '').trim();
  const key = (ref.key || '').trim();
  if (!key) {
    return baseUrl && /\.(png|jpe?g|webp|gif|svg|pdf)(\?.*)?$/i.test(baseUrl) ? baseUrl : '';
  }
  if (/^https?:\/\//i.test(key)) return key;
  if (!baseUrl) return '';
  if (baseUrl.endsWith('/') && key.startsWith('/')) return baseUrl + key.slice(1);
  if (baseUrl.endsWith('/') || key.startsWith('/')) return baseUrl + key;
  return `${baseUrl}/${key}`;
}

function extractNestedPdfUrl(obj: unknown, hwId?: string, attId?: string): string {
  if (!obj || typeof obj !== 'object') return '';
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = extractNestedPdfUrl(item, hwId, attId);
      if (found) return found;
    }
    return '';
  }
  const rec = obj as Record<string, unknown>;
  const direct = resolveFileUrl(rec as FileOrImageRef) || resolveFileUrl(rec.fileId as FileOrImageRef);
  if (direct) return direct;

  const hws = Array.isArray(rec.homeworkIds) ? (rec.homeworkIds as Array<Record<string, unknown>>) : [];
  if (hws.length > 0) {
    const orderedHws = hwId ? [...hws.filter((h) => h?._id === hwId), ...hws.filter((h) => h?._id !== hwId)] : hws;
    for (const hw of orderedHws) {
      if (!hw) continue;
      const atts = [
        ...(Array.isArray(hw.attachmentIds) ? hw.attachmentIds : []),
        ...(Array.isArray(hw.attachments) ? hw.attachments : []),
        ...(hw.attachment ? [hw.attachment] : []),
      ] as Array<Record<string, unknown>>;
      const orderedAtts = attId ? [...atts.filter((a) => a?._id === attId), ...atts.filter((a) => a?._id !== attId)] : atts;
      for (const att of orderedAtts) {
        const u = resolveFileUrl(att as FileOrImageRef);
        if (u) return u;
      }
    }
  }

  const rootAtts = [
    ...(Array.isArray(rec.attachmentIds) ? rec.attachmentIds : []),
    ...(Array.isArray(rec.attachments) ? rec.attachments : []),
    ...(rec.attachment ? [rec.attachment] : []),
  ] as Array<Record<string, unknown>>;
  const orderedRootAtts = attId
    ? [...rootAtts.filter((a) => a?._id === attId), ...rootAtts.filter((a) => a?._id !== attId)]
    : rootAtts;
  for (const att of orderedRootAtts) {
    const u = resolveFileUrl(att as FileOrImageRef);
    if (u) return u;
  }

  if (rec.dpp) {
    const dppUrl = extractNestedPdfUrl(rec.dpp, hwId, attId);
    if (dppUrl) return dppUrl;
  }

  return rec.data ? extractNestedPdfUrl(rec.data, hwId, attId) : '';
}

export async function resolvePdfLink(
  batchId: string,
  subjectId: string,
  itemId: string,
  inlineAttachment?: FileOrImageRef | string | null,
  hwId?: string,
  attId?: string,
  altItemId?: string
): Promise<string> {
  const inline = resolveFileUrl(inlineAttachment);
  if (inline) return corsFixUrl(inline);

  const ids = [itemId, altItemId].filter((v, idx, arr): v is string => !!v && arr.indexOf(v) === idx);
  for (const id of ids) {
    try {
      const r = extractNestedPdfUrl(
        await arshyaFetch(`/v1/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/schedule-details/${encodeURIComponent(id)}`),
        hwId,
        attId
      );
      if (r) return corsFixUrl(r);
    } catch {
      // next fallback
    }
    try {
      const r = extractNestedPdfUrl(
        await apiFetch(`/api/Schedule?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&ContentId=${encodeURIComponent(id)}`),
        hwId,
        attId
      );
      if (r) return corsFixUrl(r);
    } catch {
      // next fallback
    }
    try {
      const r = extractNestedPdfUrl(
        await apiFetch(`/api/GetPdf?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&PdfId=${encodeURIComponent(id)}`),
        hwId,
        attId
      );
      if (r) return corsFixUrl(r);
    } catch {
      // ignore
    }
  }
  return '';
}

// StudyBeePlayerShield::v2 WebCrypto ECDH + HKDF + AES-GCM Stream Handshake
function toBase64Url(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): ArrayBuffer {
  let padded = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) padded += '=';
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

export interface ShieldSession {
  headers: Record<string, string>;
  decrypt: (payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export async function createPlayerShieldSession(batchId: string, childId: string): Promise<ShieldSession> {
  if (!window.crypto?.subtle) {
    throw new Error('Secure WebCrypto engine is required to play protected streams.');
  }
  const subtle = window.crypto.subtle;
  const bId = String(batchId || '').trim();
  const cId = String(childId || '').trim();
  const ts = String(Date.now());
  const nonceBytes = window.crypto.getRandomValues(new Uint8Array(16));
  const nonce = toBase64Url(nonceBytes);

  const keyPair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const epk = toBase64Url(new Uint8Array(await subtle.exportKey('raw', keyPair.publicKey)));

  const enc = new TextEncoder();
  const proofMsg = `StudyBeePlayerShield::v2|${bId}|${cId}|${ts}|${nonce}|${epk}`;
  const proof = toBase64Url(new Uint8Array(await subtle.digest('SHA-256', toArrayBuffer(enc.encode(proofMsg)))));

  return {
    headers: {
      'X-Player-Key': epk,
      'X-Player-Ts': ts,
      'X-Player-Nonce': nonce,
      'X-Player-Proof': proof,
    },
    decrypt: async (payload: Record<string, unknown>) => {
      if (!payload || !payload.encrypted) return payload;
      if (!payload.epk || !payload.salt || !payload.iv || !payload.payload) {
        throw new Error('Invalid encrypted stream payload');
      }
      const serverPub = await subtle.importKey(
        'raw',
        fromBase64Url(String(payload.epk)),
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      );
      const sharedBits = await subtle.deriveBits({ name: 'ECDH', public: serverPub }, keyPair.privateKey, 256);
      const serverSalt = new Uint8Array(fromBase64Url(String(payload.salt)));
      const combinedSalt = new Uint8Array(nonceBytes.length + serverSalt.length);
      combinedSalt.set(nonceBytes, 0);
      combinedSalt.set(serverSalt, nonceBytes.length);

      const info = toArrayBuffer(enc.encode(`sb-vdo-v2|${bId}|${cId}|${ts}`));
      const hkdfKey = await subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
      const aesKey = await subtle.deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: toArrayBuffer(combinedSalt), info },
        hkdfKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );
      const decrypted = await subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64Url(String(payload.iv)), additionalData: info },
        aesKey,
        fromBase64Url(String(payload.payload))
      );
      return JSON.parse(new TextDecoder().decode(decrypted)) as Record<string, unknown>;
    },
  };
}

// Local watch history
const HISTORY_KEY = 'nexus_study_history';

export function getStudyHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushStudyHistory(entry: HistoryEntry): void {
  try {
    const existing = getStudyHistory().filter((item) => item.id !== entry.id);
    const updated = [{ ...entry, visitedAt: Date.now() }, ...existing].slice(0, 40);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
}

export function clearStudyHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}

export function formatStudyDate(raw?: string): string {
  if (!raw) return 'Ongoing';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatStudyDuration(raw?: string): string {
  if (!raw) return '';
  const parts = raw.split(':').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    const [h, m] = parts;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }
  return raw;
}
