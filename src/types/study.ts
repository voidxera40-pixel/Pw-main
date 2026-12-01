export interface BatchItem {
  _id: string;
  batchId?: string;
  batchName: string;
  name?: string;
  batchPrice?: number;
  batchImage?: string;
  previewImage?: FileOrImageRef;
  iosPreviewImageUrl?: string;
  template?: string;
  BatchType?: string;
  language?: string;
  byName?: string;
  startDate?: string;
  endDate?: string;
  batchStatus?: boolean;
  slug?: string;
  khazanaProgramId?: string | null;
  class?: string;
  exam?: string[];
  subjects?: SubjectItem[];
}

export interface FileOrImageRef {
  _id?: string;
  name?: string;
  baseUrl?: string;
  key?: string;
  url?: string;
  fileUrl?: string;
}

export interface TeacherRef {
  _id?: string;
  firstName?: string;
  lastName?: string;
  imageId?: FileOrImageRef | string;
}

export interface SubjectItem {
  _id: string;
  subject: string;
  subjectId?: string;
  description?: string;
  slug?: string;
  imageId?: FileOrImageRef | null;
  fileId?: FileOrImageRef | null;
  tagCount?: number;
  lectureCount?: number;
  teacherIds?: TeacherRef[];
}

export interface TopicItem {
  _id: string;
  name: string;
  slug?: string;
  type?: string;
  displayOrder?: number;
  notes?: number;
  exercises?: number;
  videos?: number;
  lectureVideos?: number;
}

export interface HomeworkItem {
  _id?: string;
  topic?: string;
  note?: string;
  solutionVideoType?: string;
  solutionVideoUrl?: string;
  attachment?: FileOrImageRef;
  attachments?: FileOrImageRef[];
  attachmentIds?: FileOrImageRef[];
}

export interface VideoDetails {
  _id?: string;
  id?: string;
  name?: string;
  image?: string;
  videoUrl?: string;
  duration?: string;
  hls_url?: string;
  types?: string[];
  drmProtected?: boolean;
  drmVendor?: string;
}

export interface LectureTagRef {
  _id?: string;
  name?: string;
  slug?: string;
}

export interface LectureContentItem {
  _id: string;
  topic?: string;
  name?: string;
  title?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  status?: string;
  isLive?: boolean;
  lectureType?: string;
  url?: string;
  urlType?: string;
  batchSubjectId?: string;
  subjectId?: string | { _id?: string; name?: string; slug?: string };
  tags?: Array<LectureTagRef | string>;
  tagIds?: string[];
  chapterId?: string;
  teachers?: string[];
  previewImageUrl?: string;
  previewImageUrlMWeb?: string;
  videoDetails?: VideoDetails;
  hasAttachment?: boolean;
  homeworkIds?: HomeworkItem[];
  dpp?: {
    _id?: string;
    topic?: string;
    url?: string;
    urlType?: string;
    homeworkIds?: HomeworkItem[];
    videoDetails?: VideoDetails;
  };
  fileId?: FileOrImageRef;
  attachment?: FileOrImageRef;
  attachments?: FileOrImageRef[];
  attachmentIds?: FileOrImageRef[];
  exerciseIds?: Array<{
    _id?: string;
    title?: string;
    scheduleId?: string;
    content?: Array<{
      exerciseId?: string | { _id?: string };
      exerciseDetails?: {
        _id?: string;
        totalQuestions?: number;
        totalMarks?: number;
        maxDuration?: number;
      };
    }>;
  }>;
  dppQuizDetails?: {
    test?: {
      _id?: string;
      name?: string;
      totalQuestions?: number;
      totalMarks?: number;
      maxDuration?: number;
    };
  };
  data?: LectureContentItem;
}

export interface EnrolledBatch {
  batchId: string;
  name: string;
  isPurchased?: boolean;
}

export interface HistoryEntry {
  id: string;
  type: 'batch' | 'lecture';
  title: string;
  subtitle?: string;
  batchId: string;
  subjectId?: string;
  urlType?: string;
  thumbnail?: string;
  visitedAt?: number;
}

export interface AnnouncementItem {
  _id?: string;
  announcement?: string;
  message?: string;
  title?: string;
  createdAt?: string;
  date?: string;
  attachment?: FileOrImageRef;
}

export interface KhazanaSubject {
  name: string;
  value: string;
}

export interface KhazanaChapter {
  _id: string;
  name: string;
  imageId?: FileOrImageRef;
  totalLectures?: number;
}

export interface KhazanaTopic {
  _id: string;
  name: string;
}

export interface KhazanaSubTopic {
  _id: string;
  name: string;
}

export interface KhazanaContentRow {
  _id: string;
  type?: string;
  data?: LectureContentItem;
}

export interface TestOption {
  _id: string;
  texts?: { en?: string; hi?: string };
  imageIds?: { en?: FileOrImageRef | string; hi?: FileOrImageRef | string };
}

export interface TestQuestion {
  _id: string;
  questionNumber?: number;
  positiveMarks?: number;
  negativeMarks?: number;
  texts?: { en?: string; hi?: string };
  imageIds?: { en?: FileOrImageRef | string; hi?: FileOrImageRef | string };
  options?: TestOption[];
  solutions?: Array<{
    text?: string;
    texts?: { en?: string; hi?: string };
    imageIds?: { en?: FileOrImageRef | string; hi?: FileOrImageRef | string };
  }>;
  correctOptionId?: string;
  correctOptionIds?: string[];
  correctAnswer?: number | string;
}

export interface WatchLecturePayload {
  batchId: string;
  subjectId: string;
  subjectSlug?: string;
  childId: string;
  contentId?: string;
  topicId?: string;
  urlType?: string;
  videoUrl?: string;
  videoId?: string;
  title: string;
  thumbnail?: string;
}

export interface KhazanaWatchPayload {
  playQuery: string;
  title: string;
  batchId: string;
  thumbnail?: string;
}
