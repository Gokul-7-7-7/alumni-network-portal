import { useEffect, useState } from "react";
import { Modal } from "../components/Modal";
import { NoticeBanner } from "../components/NoticeBanner";
import { PortalHeader } from "../components/PortalHeader";
import { StatCard } from "../components/StatCard";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  applyToJobAsync,
  ensureRoleSessionAsync,
  requestMentorAsync,
  showToast,
  updateResumeAsync,
} from "../store/portalSlice";
import { DEFAULT_PROFILES } from "../store/seedData";

export function StudentDashboardPage() {
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.portal.session);
  const stats = useAppSelector((state) => state.portal.studentStats);
  const jobs = useAppSelector((state) => state.portal.jobs);
  const resume = useAppSelector((state) => state.portal.resume);
  const mentors = useAppSelector((state) => state.portal.mentors);
  const notices = useAppSelector((state) => state.portal.notices);

  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeInputName, setResumeInputName] = useState(resume.fileName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileLabel, setSelectedFileLabel] = useState("Choose a PDF or DOCX file");

  useEffect(() => {
    document.title = "Student Dashboard — Alumni Portal";
    void dispatch(ensureRoleSessionAsync("student"));
  }, [dispatch]);

  const userLabel =
    session?.role === "student" ? session.displayLabel : DEFAULT_PROFILES.student.displayLabel;

  function openResumeModal() {
    setResumeInputName(resume.fileName);
    setSelectedFile(null);
    setSelectedFileLabel("Choose a PDF or DOCX file");
    setResumeOpen(true);
  }

  function handleResumeSubmit(event: React.FormEvent) {
    event.preventDefault();
    const clean = resumeInputName.trim();
    if (!clean) {
      dispatch(showToast({ message: "Please provide a resume file name.", variant: "error" }));
      return;
    }
    void dispatch(updateResumeAsync({ fileName: clean, file: selectedFile }));
    setResumeOpen(false);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <PortalHeader
        roleBadge="Student"
        userLabel={userLabel}
        primaryActionLabel="Upload Resume"
        onPrimaryAction={openResumeModal}
      />

      <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-8 pt-[26px] pb-8 flex flex-col gap-[22px]">
        <div className="flex flex-col gap-[2px]">
          <h1 className="m-0 text-[20px] font-bold leading-[27px] text-gray-900">
            Student Dashboard
          </h1>
          <p className="m-0 text-[12px] font-normal leading-4 text-gray-500">
            Apply for jobs, update your resume, and request alumni mentors
          </p>
        </div>

        <NoticeBanner notices={notices} />

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5" aria-label="Student summary statistics">
          <StatCard label="Available Jobs" value={stats.availableJobs} caption="Posted by alumni" />
          <StatCard
            label="My Applications"
            value={stats.myApplications}
            caption={`${stats.shortlisted} shortlisted`}
          />
          <StatCard label="Mentors" value={stats.mentors} caption="Connected mentors" />
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,716fr)_minmax(300px,480fr)] gap-5 items-start">
          <article className="bg-white border border-gray-200 rounded-[8px] p-[22px] flex flex-col gap-[14px]">
            <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">
              Available Jobs &amp; Internships
            </h2>
            <div className="flex flex-col gap-[14px]">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-gray-50 border border-gray-200 rounded-[6px] p-[14px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-[10px]"
                >
                  <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                    <div className="text-[13px] font-semibold leading-[18px] text-gray-900 truncate">
                      {job.title}
                    </div>
                    <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                      {job.company} &middot; {job.location} &middot; {job.compensation}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={job.applied}
                    onClick={() =>
                      void dispatch(applyToJobAsync({ jobId: job.id, jobTitle: job.title }))
                    }
                    className={`h-[30px] px-[14px] rounded-[6px] text-[12px] font-semibold leading-4 shrink-0 transition-colors ${
                      job.applied
                        ? "bg-white border border-gray-200 text-gray-900 cursor-default"
                        : "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    }`}
                  >
                    {job.applied ? "Applied" : "Apply"}
                  </button>
                </div>
              ))}
            </div>
          </article>

          <div className="flex flex-col gap-4">
            <article className="bg-white border border-gray-200 rounded-[8px] p-5 flex flex-col gap-3">
              <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">My Resume</h2>
              <div className="bg-blue-50 border border-gray-200 rounded-[6px] p-[10px] flex items-center justify-between gap-[10px]">
                <span className="text-[12px] font-semibold leading-4 text-blue-700 truncate">
                  {resume.fileName}
                </span>
                <button
                  type="button"
                  onClick={openResumeModal}
                  className="h-[30px] px-3 rounded-[6px] bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 text-[12px] font-semibold leading-4 cursor-pointer shrink-0 transition-colors"
                >
                  Update
                </button>
              </div>
            </article>

            <article className="bg-white border border-gray-200 rounded-[8px] p-5 flex flex-col gap-3">
              <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">
                Alumni Mentors
              </h2>
              <div className="flex flex-col gap-3">
                {mentors.map((mentor) => (
                  <div
                    key={mentor.id}
                    className="bg-gray-50 border border-gray-200 rounded-[6px] p-[10px] flex items-center justify-between gap-[10px]"
                  >
                    <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-700 text-[12px] font-semibold leading-4 flex items-center justify-center shrink-0">
                      {mentor.initials}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                      <div className="text-[12px] font-semibold leading-4 text-gray-900 truncate">
                        {mentor.name}
                      </div>
                      <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                        {mentor.role}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={mentor.requested}
                      onClick={() =>
                        void dispatch(
                          requestMentorAsync({ mentorId: mentor.id, mentorName: mentor.name })
                        )
                      }
                      className={`h-[30px] px-3 rounded-[6px] text-[12px] font-semibold leading-4 shrink-0 transition-colors ${
                        mentor.requested
                          ? "bg-white border border-gray-200 text-gray-900 cursor-default"
                          : "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                      }`}
                    >
                      {mentor.requested ? "Requested" : "Request"}
                    </button>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </section>
      </main>

      <Modal open={resumeOpen} title="Upload Resume" onClose={() => setResumeOpen(false)}>
        <form onSubmit={handleResumeSubmit} className="flex flex-col gap-4">
          <label
            htmlFor="resume-file-input"
            className="border border-dashed border-blue-300 bg-blue-50 rounded-[6px] p-[18px] flex flex-col items-center gap-[6px] text-center cursor-pointer"
          >
            <span className="text-[13px] font-semibold text-blue-700">{selectedFileLabel}</span>
            <span className="text-[12px] text-gray-500">Supports .pdf, .doc, .docx</span>
            <input
              id="resume-file-input"
              type="file"
              accept=".pdf,.doc,.docx"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  setSelectedFile(file);
                  setSelectedFileLabel(file.name);
                  setResumeInputName(file.name);
                }
              }}
            />
          </label>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="resume-name-input" className="text-[12px] font-semibold leading-4 text-gray-900">
              Resume File Name
            </label>
            <input
              id="resume-name-input"
              type="text"
              value={resumeInputName}
              onChange={(e) => setResumeInputName(e.target.value)}
              placeholder="Karthik_Resume_v2.pdf"
              required
              autoFocus
              className="w-full h-[38px] bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 outline-none focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
            />
          </div>

          <div className="flex justify-end gap-2 mt-1">
            <button
              type="button"
              onClick={() => setResumeOpen(false)}
              className="h-9 px-[14px] rounded-[6px] bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 text-[12px] font-semibold leading-4 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-[14px] rounded-[6px] bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold leading-4 cursor-pointer"
            >
              Save Resume
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
