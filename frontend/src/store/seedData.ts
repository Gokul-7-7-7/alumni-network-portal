import type { PersistedPortalData, SessionUser, UserRole } from "./types";

export const DEFAULT_PROFILES: Record<UserRole, SessionUser> = {
  alumni: {
    name: "Gokul Raj",
    displayLabel: "Gokul Raj (Batch 2019)",
    email: "alumni@college.edu",
    role: "alumni",
  },
  student: {
    name: "Karthik",
    displayLabel: "Karthik (CSE '26)",
    email: "student@college.edu",
    role: "student",
  },
  admin: {
    name: "Placement Office",
    displayLabel: "Placement Office",
    email: "admin@college.edu",
    role: "admin",
  },
};

export function createInitialPortalData(): PersistedPortalData {
  return {
    session: null,
    registeredUsers: [],
    alumniStats: {
      connections: 48,
      jobsPosted: 3,
      events: 2,
    },
    studentStats: {
      availableJobs: 14,
      myApplications: 4,
      shortlisted: 1,
      mentors: 2,
    },
    adminStats: {
      totalUsers: 1240,
      alumniCount: 480,
      studentCount: 760,
      pendingApprovals: 5,
      activeJobs: 14,
    },
    directory: [
      {
        id: "alum-1",
        initials: "D",
        name: "Dhanaseelan",
        batch: "2018",
        role: "Software Engineer",
        company: "Razorpay",
        connected: true,
      },
      {
        id: "alum-2",
        initials: "D",
        name: "Deva",
        batch: "2020",
        role: "Data Analyst",
        company: "Microsoft",
        connected: false,
      },
      {
        id: "alum-3",
        initials: "K",
        name: "Krishnan",
        batch: "2017",
        role: "Product Manager",
        company: "Zoho",
        connected: false,
      },
    ],
    messages: [
      {
        id: "msg-1",
        initials: "A",
        sender: "Arjun (Student)",
        preview: "Hi, please check my resume!",
        replies: [],
      },
      {
        id: "msg-2",
        initials: "M",
        sender: "Meera (Batch 2019)",
        preview: "Joining Saturday alumni meet?",
        replies: [],
      },
    ],
    jobs: [
      {
        id: "job-1",
        title: "Full-Stack Web Intern",
        company: "Razorpay",
        location: "Bengaluru",
        compensation: "₹30,000/mo",
        applied: false,
      },
      {
        id: "job-2",
        title: "Junior React Developer",
        company: "Zoho",
        location: "Chennai",
        compensation: "₹8 LPA",
        applied: false,
      },
      {
        id: "job-3",
        title: "Backend Node.js Intern",
        company: "Freshworks",
        location: "Chennai",
        compensation: "₹25,000/mo",
        applied: true,
      },
    ],
    resume: {
      fileName: "Karthik_Resume.pdf",
    },
    mentors: [
      {
        id: "mentor-1",
        initials: "GR",
        name: "Gokul Raj ('19)",
        role: "Software Engineer @ Google",
        requested: false,
      },
      {
        id: "mentor-2",
        initials: "V",
        name: "Vikram ('16)",
        role: "Engineer @ Amazon",
        requested: true,
      },
    ],
    pendingApprovals: [
      {
        id: "pend-1",
        type: "Job post",
        title: "Full-Stack Intern @ Infosys",
        submittedBy: "Sundar ('15)",
        company: "Infosys",
        location: "Bengaluru",
        compensation: "₹25,000/mo",
      },
      {
        id: "pend-2",
        type: "Event",
        title: "Web Development Workshop",
        submittedBy: "Durai ('19)",
      },
      {
        id: "pend-3",
        type: "Job post",
        title: "Data Analyst Intern @ TCS",
        submittedBy: "Praveen ('21)",
        company: "TCS",
        location: "Chennai",
        compensation: "₹20,000/mo",
      },
    ],
    notices: [],
  };
}
