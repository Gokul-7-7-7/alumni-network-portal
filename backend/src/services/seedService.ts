import { Connection } from "../models/Connection.ts";
import { Event } from "../models/Event.ts";
import { ForumGroup, ForumPost, Poll } from "../models/Forum.ts";
import { Job } from "../models/Job.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { buildConversationKey, Message } from "../models/Message.ts";
import { NewsContent } from "../models/NewsContent.ts";
import { User } from "../models/User.ts";
import { encryptText, hashPassword } from "../utils/crypto.ts";
import { analyzeDiscussionText, recalculateAllEngagementScores } from "./aiService.ts";

let seedPromise: Promise<boolean> | null = null;

export async function ensureSeedData(): Promise<boolean> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      return false;
    }

    const defaultPasswordHash = await hashPassword("password123");

    const [
      gokul,
      karthik,
      admin,
      faculty,
      dhanaseelan,
      deva,
      krishnan,
      vikram,
      arjun,
      meera,
      sundar,
      durai,
      praveen,
    ] = await User.create([
      {
        name: "Gokul Raj",
        email: "alumni@college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2019",
        department: "CSE",
        graduationYear: 2019,
        headline: "Software Engineer at Google | Mentor",
        bio: "Backend and distributed systems engineer mentoring students on system design and full-stack development.",
        industry: "Cloud & AI",
        location: "Bengaluru",
        currentRole: "Software Engineer",
        company: "Google",
        skills: ["Node.js", "TypeScript", "MongoDB", "Redis", "System Design", "React"],
        expertise: ["Distributed Systems", "Backend Engineering", "Career Coaching"],
        interests: ["Mentorship", "Open Source", "Cloud Infrastructure"],
        isMentorAvailable: true,
        mentorCapacity: 6,
        mentorTopics: ["Backend Interviews", "System Design", "Resume Review"],
        education: [
          {
            institution: "College of Engineering",
            degree: "B.E.",
            fieldOfStudy: "Computer Science",
            startYear: 2015,
            endYear: 2019,
          },
        ],
        experience: [
          {
            title: "Software Engineer",
            company: "Google",
            location: "Bengaluru",
            startDate: "2021-07",
            current: true,
          },
        ],
      },
      {
        name: "Karthik",
        email: "student@college.edu",
        passwordHash: defaultPasswordHash,
        role: "student",
        batch: "CSE '26",
        department: "CSE",
        graduationYear: 2026,
        headline: "Final Year CSE Student | Full-Stack Developer",
        bio: "Building scalable MERN/TypeScript web applications and preparing for software engineering internships.",
        industry: "Software Development",
        location: "Chennai",
        currentRole: "Final Year Student",
        company: "College of Engineering",
        skills: ["React", "TypeScript", "Node.js", "Express", "MongoDB", "Tailwind CSS"],
        expertise: ["Web Development", "REST APIs"],
        interests: ["Full-Stack Internships", "Backend Architecture", "Data Analytics"],
        resume: {
          fileName: "Karthik_Resume.pdf",
          originalName: "Karthik_Resume.pdf",
          mimeType: "application/pdf",
          uploadedAt: new Date(),
          visibleToRecruiters: true,
        },
        education: [
          {
            institution: "College of Engineering",
            degree: "B.E.",
            fieldOfStudy: "Computer Science",
            startYear: 2022,
            endYear: 2026,
          },
        ],
      },
      {
        name: "Placement Office",
        email: "admin@college.edu",
        passwordHash: defaultPasswordHash,
        role: "admin",
        batch: "Admin",
        department: "Placement Cell",
        headline: "Institutional Placement & Alumni Relations Office",
        industry: "Higher Education",
        location: "Chennai",
        currentRole: "Portal Administrator",
        company: "College Placement Cell",
      },
      {
        name: "Dr. Anand Rao",
        email: "faculty@college.edu",
        passwordHash: defaultPasswordHash,
        role: "faculty",
        batch: "Faculty",
        department: "CSE",
        headline: "Professor & Industry Liaison Coordinator",
        industry: "Education & Research",
        location: "Chennai",
        currentRole: "Professor",
        company: "College of Engineering",
        skills: ["Machine Learning", "Academic Research", "Curriculum Design"],
        expertise: ["AI/ML", "Industry Partnerships"],
      },
      {
        name: "Dhanaseelan",
        email: "dhanaseelan@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2018",
        department: "CSE",
        graduationYear: 2018,
        headline: "Software Engineer at Razorpay",
        industry: "FinTech",
        location: "Bengaluru",
        currentRole: "Software Engineer",
        company: "Razorpay",
        skills: ["Node.js", "React", "TypeScript", "Payments", "Redis"],
        expertise: ["FinTech Systems", "Full-Stack Web"],
        interests: ["Hiring Interns", "Startup Engineering"],
        isMentorAvailable: false,
      },
      {
        name: "Deva",
        email: "deva@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2020",
        department: "IT",
        graduationYear: 2020,
        headline: "Data Analyst at Microsoft",
        industry: "Cloud & AI",
        location: "Hyderabad",
        currentRole: "Data Analyst",
        company: "Microsoft",
        skills: ["Python", "SQL", "Power BI", "Data Analytics", "Machine Learning"],
        expertise: ["Business Intelligence", "Product Analytics"],
        interests: ["Data Science", "Mentoring"],
        isMentorAvailable: false,
      },
      {
        name: "Krishnan",
        email: "krishnan@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2017",
        department: "ECE",
        graduationYear: 2017,
        headline: "Product Manager at Zoho",
        industry: "SaaS",
        location: "Chennai",
        currentRole: "Product Manager",
        company: "Zoho",
        skills: ["Product Strategy", "UX Research", "SaaS", "React", "Analytics"],
        expertise: ["B2B SaaS", "Product Management"],
        interests: ["Product teardowns", "Campus workshops"],
        isMentorAvailable: false,
      },
      {
        name: "Vikram",
        email: "vikram@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2016",
        department: "CSE",
        graduationYear: 2016,
        headline: "Engineer at Amazon",
        industry: "Cloud & E-Commerce",
        location: "Bengaluru",
        currentRole: "Engineer",
        company: "Amazon",
        skills: ["AWS", "Java", "Distributed Systems", "Microservices", "Node.js"],
        expertise: ["Cloud Architecture", "Interview Preparation"],
        interests: ["Mentorship", "Scalability"],
        isMentorAvailable: true,
        mentorCapacity: 4,
        mentorTopics: ["Cloud Engineering", "DSA & System Design"],
      },
      {
        name: "Arjun",
        email: "arjun@student.college.edu",
        passwordHash: defaultPasswordHash,
        role: "student",
        batch: "CSE '26",
        department: "CSE",
        graduationYear: 2026,
        headline: "CSE Student exploring Backend & Cloud",
        industry: "Software Development",
        location: "Chennai",
        currentRole: "Student",
        company: "College of Engineering",
        skills: ["Node.js", "Python", "SQL"],
      },
      {
        name: "Meera",
        email: "meera@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2019",
        department: "CSE",
        graduationYear: 2019,
        headline: "Senior Frontend Engineer at Freshworks",
        industry: "SaaS",
        location: "Chennai",
        currentRole: "Senior Frontend Engineer",
        company: "Freshworks",
        skills: ["React", "TypeScript", "Design Systems", "Accessibility"],
        expertise: ["Frontend Architecture", "UI Performance"],
        interests: ["Alumni Meets", "Mentorship"],
      },
      {
        name: "Sundar",
        email: "sundar@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2015",
        department: "CSE",
        graduationYear: 2015,
        headline: "Engineering Manager at Infosys",
        industry: "IT Services",
        location: "Bengaluru",
        currentRole: "Engineering Manager",
        company: "Infosys",
        skills: ["Full-Stack", "Cloud", "Hiring"],
      },
      {
        name: "Durai",
        email: "durai@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2019",
        department: "IT",
        graduationYear: 2019,
        headline: "Staff Web Engineer",
        industry: "Software Development",
        location: "Chennai",
        currentRole: "Staff Web Engineer",
        company: "Zoho",
        skills: ["React", "Web Performance", "Workshops"],
      },
      {
        name: "Praveen",
        email: "praveen@alumni.college.edu",
        passwordHash: defaultPasswordHash,
        role: "alumni",
        batch: "2021",
        department: "ECE",
        graduationYear: 2021,
        headline: "Lead Data Analyst at TCS",
        industry: "Analytics & Consulting",
        location: "Chennai",
        currentRole: "Lead Data Analyst",
        company: "TCS",
        skills: ["SQL", "Python", "Tableau", "Data Analytics"],
      },
    ]);

    await Connection.create([
      { requesterId: gokul._id, recipientId: dhanaseelan._id, status: "accepted" },
      { requesterId: gokul._id, recipientId: meera._id, status: "accepted" },
      { requesterId: gokul._id, recipientId: arjun._id, status: "accepted" },
    ]);

    const msg1Enc = encryptText("Hi, please check my resume!");
    const msg2Enc = encryptText("Joining Saturday alumni meet?");
    await Message.create([
      {
        conversationKey: buildConversationKey(arjun._id.toString(), gokul._id.toString()),
        senderId: arjun._id,
        recipientId: gokul._id,
        encryptedBody: msg1Enc.ciphertext,
        iv: msg1Enc.iv,
        authTag: msg1Enc.authTag,
      },
      {
        conversationKey: buildConversationKey(meera._id.toString(), gokul._id.toString()),
        senderId: meera._id,
        recipientId: gokul._id,
        encryptedBody: msg2Enc.ciphertext,
        iv: msg2Enc.iv,
        authTag: msg2Enc.authTag,
      },
    ]);

    await MentorshipRequest.create({
      studentId: karthik._id,
      mentorId: vikram._id,
      topic: "Backend & Cloud Architecture",
      message: "Looking for guidance on distributed systems interviews.",
      goals: ["System Design", "Resume Review"],
      status: "accepted",
      mentorNote: "Happy to review your architecture projects every weekend.",
    });

    const [jobRazorpay, jobZoho, jobFreshworks] = await Job.create([
      {
        title: "Full-Stack Web Intern",
        company: "Razorpay",
        location: "Bengaluru",
        employmentType: "internship",
        compensation: "₹30,000/mo",
        description: "Work with the FinTech checkout web team using React, TypeScript, and Node.js.",
        skillsRequired: ["React", "TypeScript", "Node.js", "REST APIs"],
        industry: "FinTech",
        remote: false,
        postedBy: dhanaseelan._id,
        postedByLabel: "Dhanaseelan ('18)",
        status: "approved",
        moderatedBy: admin._id,
        moderatedAt: new Date(),
        applicantsCount: 0,
      },
      {
        title: "Junior React Developer",
        company: "Zoho",
        location: "Chennai",
        employmentType: "full-time",
        compensation: "₹8 LPA",
        description: "Build accessible SaaS interfaces with React and modern web standards.",
        skillsRequired: ["React", "TypeScript", "Tailwind CSS", "HTML", "CSS"],
        industry: "SaaS",
        remote: false,
        postedBy: krishnan._id,
        postedByLabel: "Krishnan ('17)",
        status: "approved",
        moderatedBy: admin._id,
        moderatedAt: new Date(),
        applicantsCount: 0,
      },
      {
        title: "Backend Node.js Intern",
        company: "Freshworks",
        location: "Chennai",
        employmentType: "internship",
        compensation: "₹25,000/mo",
        description: "Build scalable Express, MongoDB, and Redis microservices for customer support products.",
        skillsRequired: ["Node.js", "Express", "MongoDB", "Redis", "TypeScript"],
        industry: "SaaS",
        remote: true,
        postedBy: meera._id,
        postedByLabel: "Meera ('19)",
        status: "approved",
        moderatedBy: admin._id,
        moderatedAt: new Date(),
        applicantsCount: 1,
      },
      {
        title: "Full-Stack Intern",
        company: "Infosys",
        location: "Bengaluru",
        employmentType: "internship",
        compensation: "₹25,000/mo",
        description: "Join our enterprise cloud modernization internship cohort.",
        skillsRequired: ["React", "Node.js", "MongoDB"],
        industry: "IT Services",
        postedBy: sundar._id,
        postedByLabel: "Sundar ('15)",
        status: "pending",
      },
      {
        title: "Data Analyst Intern",
        company: "TCS",
        location: "Chennai",
        employmentType: "internship",
        compensation: "₹20,000/mo",
        description: "Analyze customer metrics using Python, SQL, and BI dashboards.",
        skillsRequired: ["Python", "SQL", "Data Analytics"],
        industry: "Analytics & Consulting",
        postedBy: praveen._id,
        postedByLabel: "Praveen ('21)",
        status: "pending",
      },
    ]);

    void jobRazorpay;
    void jobZoho;

    await JobApplication.create({
      jobId: jobFreshworks._id,
      applicantId: karthik._id,
      resumeFileName: "Karthik_Resume.pdf",
      coverNote: "Passionate about Node.js, MongoDB, and Redis backend development.",
      status: "shortlisted",
    });

    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const twoWeeks = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    await Event.create([
      {
        title: "Annual Alumni Tech Summit 2026",
        description: "Keynotes from alumni engineers across Google, Razorpay, and Zoho.",
        category: "reunion",
        startAt: nextWeek,
        endAt: new Date(nextWeek.getTime() + 2 * 60 * 60 * 1000),
        location: "Main Auditorium & Live Stream",
        isVirtual: true,
        meetingProvider: "zoom",
        meetingId: "84920194822",
        meetingUrl: "https://zoom.us/j/84920194822",
        organizerId: gokul._id,
        organizerLabel: "Gokul Raj ('19)",
        capacity: 250,
        status: "approved",
        moderatedBy: admin._id,
        rsvps: [
          { userId: gokul._id, status: "going", remindEmail: true, remindSms: false, rsvpedAt: new Date() },
          { userId: karthik._id, status: "going", remindEmail: true, remindSms: true, rsvpedAt: new Date() },
        ],
      },
      {
        title: "Cloud & Backend Architecture Webinar",
        description: "Hands-on walkthrough of MongoDB, Redis caching, and Socket.io scaling.",
        category: "webinar",
        startAt: twoWeeks,
        endAt: new Date(twoWeeks.getTime() + 90 * 60 * 1000),
        location: "Google Meet",
        isVirtual: true,
        meetingProvider: "google_meet",
        meetingId: "alu-mnpq-xyz",
        meetingUrl: "https://meet.google.com/alu-mnpq-xyz",
        organizerId: vikram._id,
        organizerLabel: "Vikram ('16)",
        capacity: 150,
        status: "approved",
        moderatedBy: admin._id,
        rsvps: [
          { userId: gokul._id, status: "interested", remindEmail: true, remindSms: false, rsvpedAt: new Date() },
        ],
      },
      {
        title: "Web Development Workshop",
        description: "Modern React, TypeScript, and accessibility best practices.",
        category: "workshop",
        startAt: new Date(twoWeeks.getTime() + 3 * 24 * 60 * 60 * 1000),
        endAt: new Date(twoWeeks.getTime() + 3 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000),
        location: "CSE Seminar Hall",
        isVirtual: false,
        meetingProvider: "none",
        organizerId: durai._id,
        organizerLabel: "Durai ('19)",
        capacity: 80,
        status: "pending",
      },
    ]);

    const [groupTech, groupBatch2019] = await ForumGroup.create([
      {
        name: "Software & Cloud Careers",
        slug: "software-cloud-careers",
        description: "Discuss backend engineering, cloud internships, and interview prep.",
        category: "industry",
        tag: "Cloud & AI",
        createdBy: gokul._id,
        members: [gokul._id, karthik._id, vikram._id, dhanaseelan._id],
      },
      {
        name: "Bengaluru Alumni Chapter",
        slug: "bengaluru-alumni-chapter",
        description: "Local meetups, referrals, and relocation tips in Bengaluru.",
        category: "location",
        tag: "Bengaluru",
        createdBy: dhanaseelan._id,
        members: [gokul._id, dhanaseelan._id, vikram._id],
      },
    ]);

    void groupBatch2019;

    const qText =
      "What backend projects help final-year students stand out for product company internships?";
    const rText =
      "Build a real full-stack project with JWT auth, Redis caching, clean API tests, and clear README documentation. Very helpful for interviews!";
    await ForumPost.create([
      {
        groupId: groupTech._id,
        authorId: karthik._id,
        authorLabel: "Karthik (CSE '26)",
        type: "question",
        title: "Best backend portfolio projects for product internships?",
        content: qText,
        tags: ["backend", "internships", "nodejs"],
        upvotes: [gokul._id, meera._id],
        isAnswered: true,
        sentiment: analyzeDiscussionText(qText),
        moderationStatus: "approved",
        replies: [
          {
            authorId: gokul._id,
            authorLabel: "Gokul Raj ('19)",
            content: rText,
            isAcceptedAnswer: true,
            upvotes: [karthik._id],
            sentiment: analyzeDiscussionText(rText),
            createdAt: new Date(),
          },
        ] as never,
      },
    ]);

    await Poll.create({
      groupId: groupTech._id,
      question: "Which topic should our next alumni webinar focus on?",
      options: [
        { text: "System Design & Caching with Redis", votes: [gokul._id, karthik._id] },
        { text: "AI/ML Career Roadmap", votes: [deva._id] },
        { text: "Frontend Architecture & Accessibility", votes: [meera._id] },
      ] as never,
      allowMultiple: false,
      createdBy: gokul._id,
      status: "active",
    });

    await NewsContent.create([
      {
        type: "success_story",
        title: "Batch 2019 Alumni Launch FinTech & Cloud Mentorship Track",
        summary: "Over 40 alumni engineers pledged monthly 1-on-1 mentoring hours for final-year students.",
        content:
          "Led by Gokul Raj ('19) and Meera ('19), the new structured mentorship program connects CSE, IT, and ECE students with industry practitioners for mock interviews and portfolio reviews.",
        authorId: faculty._id,
        authorLabel: "Dr. Anand Rao (Faculty)",
        featuredAlumniId: gokul._id,
        tags: ["Success Story", "Mentorship"],
        status: "published",
        pinned: true,
      },
      {
        type: "blog",
        title: "How We Scaled Real-Time Notifications with Redis & Socket.io",
        summary: "Practical architectural notes from our alumni engineering team.",
        content:
          "Using Redis caching alongside MongoDB indexes reduced alumni directory search latency under 15ms while Socket.io keeps chat and placement updates instantaneous.",
        authorId: gokul._id,
        authorLabel: "Gokul Raj ('19)",
        tags: ["Engineering", "Redis", "Socket.io"],
        status: "published",
      },
    ]);

    await recalculateAllEngagementScores();
    return true;
  })();

  try {
    return await seedPromise;
  } finally {
    seedPromise = null;
  }
}
