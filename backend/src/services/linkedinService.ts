import { Job } from "../models/Job.ts";
import { User, type UserDocument } from "../models/User.ts";

export interface LinkedInImportPayload {
  linkedinAccessToken?: string;
  linkedinUrl?: string;
  headline?: string;
  currentRole?: string;
  company?: string;
  industry?: string;
  location?: string;
  skills?: string[];
}

export async function importLinkedInIntoUser(
  user: UserDocument,
  payload: LinkedInImportPayload
) {
  let importedFromApi = false;
  let resolvedName = user.name;
  let resolvedHeadline = payload.headline || user.headline;
  let resolvedCompany = payload.company || user.company;
  let resolvedRole = payload.currentRole || user.currentRole;
  let resolvedIndustry = payload.industry || user.industry;
  let resolvedLocation = payload.location || user.location;
  const resolvedSkills = new Set([...user.skills, ...(payload.skills || [])]);

  if (payload.linkedinAccessToken) {
    try {
      const response = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${payload.linkedinAccessToken}` },
      });
      if (response.ok) {
        const data = (await response.json()) as {
          sub?: string;
          name?: string;
          picture?: string;
        };
        if (data.sub) {
          user.authProviders.linkedinId = data.sub;
        }
        if (data.name) resolvedName = data.name;
        if (data.picture) user.avatarUrl = data.picture;
        importedFromApi = true;
      }
    } catch {
      // Fallback to structured payload import
    }
  }

  user.name = resolvedName;
  if (payload.linkedinUrl) user.linkedinUrl = payload.linkedinUrl;
  if (resolvedHeadline) user.headline = resolvedHeadline;
  if (resolvedRole) user.currentRole = resolvedRole;
  if (resolvedCompany) user.company = resolvedCompany;
  if (resolvedIndustry) user.industry = resolvedIndustry;
  if (resolvedLocation) user.location = resolvedLocation;
  user.skills = Array.from(resolvedSkills);

  if (resolvedRole && resolvedCompany) {
    const alreadyListed = user.experience.some(
      (exp) => exp.title === resolvedRole && exp.company === resolvedCompany
    );
    if (!alreadyListed) {
      user.experience.unshift({
        title: resolvedRole,
        company: resolvedCompany,
        location: resolvedLocation,
        current: true,
        description: "Imported via LinkedIn integration",
      });
    }
  }

  await user.save();

  return {
    mode: importedFromApi ? "live-linkedin-api" : "local-adapter",
    profile: {
      name: user.name,
      headline: user.headline,
      currentRole: user.currentRole,
      company: user.company,
      industry: user.industry,
      location: user.location,
      skills: user.skills,
      linkedinUrl: user.linkedinUrl,
    },
  };
}

export async function getLinkedInJobInsights(skillQuery?: string) {
  const jobs = await Job.find({ status: "approved" }).lean();
  const alumniUsers = await User.find({ role: "alumni", status: "active" }).lean();

  const skillCounts = new Map<string, number>();
  const companyCounts = new Map<string, number>();

  for (const job of jobs) {
    companyCounts.set(job.company, (companyCounts.get(job.company) || 0) + 1);
    for (const skill of job.skillsRequired) {
      skillCounts.set(skill, (skillCounts.get(skill) || 0) + 1);
    }
  }
  for (const alum of alumniUsers) {
    if (alum.company) {
      companyCounts.set(alum.company, (companyCounts.get(alum.company) || 0) + 1);
    }
    for (const skill of alum.skills) {
      skillCounts.set(skill, (skillCounts.get(skill) || 0) + 1);
    }
  }

  const topSkills = Array.from(skillCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([skill, demandCount]) => ({ skill, demandCount }));

  const topHiringCompanies = Array.from(companyCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([company, footprint]) => ({ company, footprint }));

  const filteredJobs = skillQuery
    ? jobs.filter((job) =>
        `${job.title} ${job.company} ${job.skillsRequired.join(" ")}`
          .toLowerCase()
          .includes(skillQuery.toLowerCase())
      )
    : jobs;

  return {
    source: "linkedin-insights-adapter",
    query: skillQuery || null,
    matchingOpenings: filteredJobs.length,
    topSkills,
    topHiringCompanies,
    salaryBenchmarks: [
      { role: "Software Engineer / Full-Stack", internship: "₹25,000 - ₹40,000/mo", fullTime: "₹8 - ₹18 LPA" },
      { role: "Data Analyst / ML Engineer", internship: "₹20,000 - ₹35,000/mo", fullTime: "₹7 - ₹15 LPA" },
      { role: "Product Manager", internship: "₹30,000 - ₹45,000/mo", fullTime: "₹12 - ₹24 LPA" },
    ],
  };
}
