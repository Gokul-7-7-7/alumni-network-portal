import { Connection } from "../models/Connection.ts";
import { Event } from "../models/Event.ts";
import { ForumPost, type SentimentAnalysisResult } from "../models/Forum.ts";
import { Job, type JobDocument } from "../models/Job.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { NewsContent } from "../models/NewsContent.ts";
import { User, type UserDocument } from "../models/User.ts";

function tokenize(values: Array<string | undefined | null>): Set<string> {
  const stopWords = new Set([
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "your",
    "are",
    "was",
    "into",
    "about",
    "will",
    "can",
  ]);
  const tokens = new Set<string>();
  for (const val of values) {
    if (!val) continue;
    for (const part of val.toLowerCase().split(/[^a-z0-9+#]+/)) {
      if (part.length >= 2 && !stopWords.has(part)) {
        tokens.add(part);
      }
    }
  }
  return tokens;
}

export interface JobRecommendation {
  job: JobDocument;
  matchScore: number;
  matchReasons: string[];
}

export function recommendJobsForUser(
  user: UserDocument,
  jobs: JobDocument[]
): JobRecommendation[] {
  const userSkills = new Set(user.skills.map((s) => s.toLowerCase().trim()));
  const userTokens = tokenize([
    ...user.skills,
    ...user.expertise,
    ...user.interests,
    user.industry,
    user.department,
    user.headline,
    user.currentRole,
    user.bio,
  ]);
  const userLocation = user.location.trim().toLowerCase();

  const recommendations = jobs.map((job) => {
    const reasons: string[] = [];
    let score = 20;

    const jobSkills = job.skillsRequired.map((s) => s.toLowerCase().trim());
    const matchedSkills = jobSkills.filter(
      (skill) => userSkills.has(skill) || userTokens.has(skill)
    );
    if (matchedSkills.length > 0) {
      const skillBonus = Math.min(45, matchedSkills.length * 15);
      score += skillBonus;
      reasons.push(`Matches skills: ${matchedSkills.slice(0, 3).join(", ")}`);
    }

    const jobTokens = tokenize([
      job.title,
      job.company,
      job.description,
      job.industry,
      ...job.skillsRequired,
    ]);
    let overlapCount = 0;
    for (const token of userTokens) {
      if (jobTokens.has(token)) overlapCount += 1;
    }
    if (overlapCount > 0) {
      score += Math.min(20, overlapCount * 4);
      if (reasons.length === 0) {
        reasons.push("Matches your profile interests and domain");
      }
    }

    if (
      user.industry &&
      job.industry &&
      user.industry.toLowerCase() === job.industry.toLowerCase()
    ) {
      score += 10;
      reasons.push(`Same industry (${job.industry})`);
    }

    if (job.remote) {
      score += 5;
      reasons.push("Remote-friendly");
    } else if (userLocation && job.location.toLowerCase().includes(userLocation)) {
      score += 10;
      reasons.push(`Located in ${job.location}`);
    }

    if (user.role === "student" && job.employmentType === "internship") {
      score += 10;
      reasons.push("Tailored for student internships");
    } else if (user.role === "alumni" && job.employmentType === "full-time") {
      score += 8;
      reasons.push("Full-time alumni opportunity");
    }

    return {
      job,
      matchScore: Math.min(99, Math.max(15, Math.round(score))),
      matchReasons: reasons.length > 0 ? reasons : ["Popular active opening on campus portal"],
    };
  });

  recommendations.sort((a, b) => b.matchScore - a.matchScore);
  return recommendations;
}

export interface ConnectionRecommendation {
  user: UserDocument;
  matchScore: number;
  reasons: string[];
}

export function recommendConnectionsForUser(
  currentUser: UserDocument,
  candidates: UserDocument[],
  excludedIds: Set<string>
): ConnectionRecommendation[] {
  const currentTokens = tokenize([
    ...currentUser.skills,
    ...currentUser.expertise,
    ...currentUser.interests,
    currentUser.industry,
    currentUser.department,
    currentUser.headline,
  ]);

  const results: ConnectionRecommendation[] = [];

  for (const candidate of candidates) {
    const idStr = candidate._id.toString();
    if (idStr === currentUser._id.toString() || excludedIds.has(idStr)) continue;

    let score = 15;
    const reasons: string[] = [];

    if (
      currentUser.industry &&
      candidate.industry &&
      currentUser.industry.toLowerCase() === candidate.industry.toLowerCase()
    ) {
      score += 25;
      reasons.push(`Shared industry: ${candidate.industry}`);
    }

    const candidateTokens = tokenize([
      ...candidate.skills,
      ...candidate.expertise,
      ...candidate.interests,
      candidate.headline,
      candidate.department,
    ]);
    const shared: string[] = [];
    for (const token of currentTokens) {
      if (candidateTokens.has(token)) shared.push(token);
    }
    if (shared.length > 0) {
      score += Math.min(30, shared.length * 8);
      reasons.push(`Shared focus: ${shared.slice(0, 3).join(", ")}`);
    }

    if (
      currentUser.location &&
      candidate.location &&
      currentUser.location.toLowerCase() === candidate.location.toLowerCase()
    ) {
      score += 12;
      reasons.push(`Same city: ${candidate.location}`);
    }

    if (
      currentUser.batch &&
      candidate.batch &&
      currentUser.batch.toLowerCase() === candidate.batch.toLowerCase()
    ) {
      score += 15;
      reasons.push(`Batchmate (${candidate.batch})`);
    }

    if (currentUser.role === "student" && candidate.isMentorAvailable) {
      score += 15;
      reasons.push("Available as an alumni mentor");
    }

    score += Math.min(10, Math.round((candidate.engagementScore || 0) / 10));

    results.push({
      user: candidate,
      matchScore: Math.min(99, Math.round(score)),
      reasons: reasons.length > 0 ? reasons : ["Active alumni network member"],
    });
  }

  results.sort((a, b) => b.matchScore - a.matchScore);
  return results;
}

const POSITIVE_WORDS = new Set([
  "great",
  "helpful",
  "thanks",
  "thank",
  "awesome",
  "excellent",
  "congrats",
  "congratulations",
  "insightful",
  "amazing",
  "recommend",
  "excited",
  "opportunity",
  "mentor",
  "support",
  "welcome",
  "learn",
  "success",
  "useful",
  "appreciated",
]);

const NEGATIVE_WORDS = new Set([
  "bad",
  "terrible",
  "awful",
  "useless",
  "worst",
  "broken",
  "hate",
  "annoying",
  "fail",
  "failed",
  "poor",
  "disappointed",
  "confused",
  "struggling",
  "problem",
  "issue",
]);

const SPAM_PATTERNS: Array<{ pattern: RegExp; reason: string; weight: number }> = [
  {
    pattern: /(crypto\s*giveaway|free\s*money|guaranteed\s*income|get\s*rich|double\s*your\s*cash)/i,
    reason: "Promotional/financial scam phrasing detected",
    weight: 0.65,
  },
  {
    pattern: /(buy\s*now|click\s*here\s*now|dm\s*on\s*whatsapp|telegram\s*me\s*for\s*loan)/i,
    reason: "Unsolicited commercial solicitation pattern",
    weight: 0.55,
  },
  {
    pattern: /(viagra|casino|betting|lottery\s*winner)/i,
    reason: "Blocked spam keywords",
    weight: 0.85,
  },
  {
    pattern: /(idiot|stupid|loser|scam|fraud\s*college)/i,
    reason: "Potentially abusive or hostile language",
    weight: 0.5,
  },
];

export function analyzeDiscussionText(text: string): SentimentAnalysisResult {
  const clean = text.trim();
  const words = clean.toLowerCase().split(/[^a-z]+/).filter(Boolean);

  let pos = 0;
  let neg = 0;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const negated = i > 0 && (words[i - 1] === "not" || words[i - 1] === "never");
    if (POSITIVE_WORDS.has(word)) {
      if (negated) neg += 1;
      else pos += 1;
    } else if (NEGATIVE_WORDS.has(word)) {
      if (negated) pos += 1;
      else neg += 1;
    }
  }

  const totalSentimentHits = pos + neg;
  const rawScore = totalSentimentHits === 0 ? 0 : (pos - neg) / totalSentimentHits;
  const score = Number(rawScore.toFixed(2));
  const label: SentimentAnalysisResult["label"] =
    score > 0.15 ? "positive" : score < -0.15 ? "negative" : "neutral";

  let spamScore = 0;
  const reasons: string[] = [];

  for (const rule of SPAM_PATTERNS) {
    if (rule.pattern.test(clean)) {
      spamScore += rule.weight;
      reasons.push(rule.reason);
    }
  }

  const urlCount = (clean.match(/https?:\/\//gi) || []).length;
  if (urlCount >= 3) {
    spamScore += 0.45;
    reasons.push("Excessive external links");
  }

  const letters = clean.replace(/[^a-zA-Z]/g, "");
  const upper = clean.replace(/[^A-Z]/g, "");
  if (letters.length >= 16 && upper.length / letters.length > 0.7) {
    spamScore += 0.3;
    reasons.push("Excessive uppercase text");
  }

  if (/(.)\1{6,}/.test(clean)) {
    spamScore += 0.35;
    reasons.push("Repeated character spam");
  }

  const normalizedSpam = Number(Math.min(1, spamScore).toFixed(2));
  const flagged = normalizedSpam >= 0.5;

  return {
    score,
    label,
    spamScore: normalizedSpam,
    flagged,
    reasons,
  };
}

export async function computeEngagementForUser(userId: string) {
  const [
    connectionsCount,
    mentorshipsCount,
    jobsPostedCount,
    applicationsCount,
    eventsCount,
    forumPostsCount,
    newsCount,
  ] = await Promise.all([
    Connection.countDocuments({
      status: "accepted",
      $or: [{ requesterId: userId }, { recipientId: userId }],
    }),
    MentorshipRequest.countDocuments({
      $or: [{ studentId: userId }, { mentorId: userId }],
      status: { $in: ["pending", "accepted", "completed"] },
    }),
    Job.countDocuments({ postedBy: userId }),
    JobApplication.countDocuments({ applicantId: userId }),
    Event.countDocuments({
      $or: [{ organizerId: userId }, { "rsvps.userId": userId }],
    }),
    ForumPost.countDocuments({
      $or: [{ authorId: userId }, { "replies.authorId": userId }],
    }),
    NewsContent.countDocuments({ authorId: userId }),
  ]);

  const breakdown = {
    connections: Math.min(25, connectionsCount * 5),
    mentorship: Math.min(20, mentorshipsCount * 8),
    jobs: Math.min(20, (jobsPostedCount + applicationsCount) * 5),
    events: Math.min(15, eventsCount * 5),
    forum: Math.min(12, forumPostsCount * 4),
    content: Math.min(8, newsCount * 4),
  };

  const score = Math.min(
    100,
    10 +
      breakdown.connections +
      breakdown.mentorship +
      breakdown.jobs +
      breakdown.events +
      breakdown.forum +
      breakdown.content
  );

  const suggestions: string[] = [];
  if (connectionsCount < 3) {
    suggestions.push("Connect with 3 alumni in your industry to boost networking reach.");
  }
  if (eventsCount === 0) {
    suggestions.push("RSVP to an upcoming alumni webinar or campus workshop.");
  }
  if (forumPostsCount === 0) {
    suggestions.push("Join a topic forum and share career insights or answer a Q&A.");
  }
  if (mentorshipsCount === 0) {
    suggestions.push("Participate in the alumni mentorship program.");
  }

  await User.findByIdAndUpdate(userId, {
    engagementScore: score,
    engagementBreakdown: breakdown,
    lastActiveAt: new Date(),
  });

  return { score, breakdown, suggestions };
}

export async function recalculateAllEngagementScores(): Promise<number> {
  const users = await User.find({ status: "active" }).select("_id");
  for (const user of users) {
    await computeEngagementForUser(user._id.toString());
  }
  return users.length;
}
