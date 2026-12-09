import { useEffect, useRef, useState } from "react";
import { PortalHeader } from "../components/PortalHeader";
import { StatCard } from "../components/StatCard";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  ensureRoleSessionAsync,
  publishNoticeAsync,
  reviewApprovalAsync,
  showToast,
} from "../store/portalSlice";
import { DEFAULT_PROFILES } from "../store/seedData";

export function AdminDashboardPage() {
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.portal.session);
  const stats = useAppSelector((state) => state.portal.adminStats);
  const pendingApprovals = useAppSelector((state) => state.portal.pendingApprovals);
  const notices = useAppSelector((state) => state.portal.notices);

  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Admin Dashboard — Alumni Portal";
    void dispatch(ensureRoleSessionAsync("admin"));
  }, [dispatch]);

  const userLabel =
    session?.role === "admin" ? session.displayLabel : DEFAULT_PROFILES.admin.displayLabel;

  function focusNoticeForm() {
    titleInputRef.current?.focus();
    titleInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleNoticeSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleanTitle = noticeTitle.trim();
    const cleanMessage = noticeMessage.trim();

    if (!cleanTitle || !cleanMessage) {
      dispatch(
        showToast({
          message: "Please enter both a notice title and message.",
          variant: "error",
        })
      );
      if (!cleanTitle) titleInputRef.current?.focus();
      return;
    }

    const dateLabel = new Date().toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    });

    void dispatch(publishNoticeAsync({ title: cleanTitle, message: cleanMessage, dateLabel }));
    setNoticeTitle("");
    setNoticeMessage("");
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <PortalHeader
        roleBadge="Admin"
        userLabel={userLabel}
        primaryActionLabel="+ Post Notice"
        onPrimaryAction={focusNoticeForm}
      />

      <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-8 pt-[26px] pb-8 flex flex-col gap-[22px]">
        <div className="flex flex-col gap-[2px]">
          <h1 className="m-0 text-[20px] font-bold leading-[27px] text-gray-900">
            Admin Dashboard
          </h1>
          <p className="m-0 text-[12px] font-normal leading-4 text-gray-500">
            Approve job posts and publish college notices
          </p>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5" aria-label="Admin summary statistics">
          <StatCard
            label="Total Users"
            value={stats.totalUsers.toLocaleString("en-US")}
            caption={`${stats.alumniCount} Alumni · ${stats.studentCount} Students`}
          />
          <StatCard
            label="Pending Approvals"
            value={stats.pendingApprovals}
            caption="Waiting for review"
          />
          <StatCard label="Active Jobs" value={stats.activeJobs} caption="Published on portal" />
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,716fr)_minmax(300px,480fr)] gap-5 items-start">
          <article className="bg-white border border-gray-200 rounded-[8px] p-[22px] flex flex-col gap-[14px]">
            <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">
              Pending Approvals
            </h2>

            <div className="flex flex-col gap-[14px]">
              {pendingApprovals.length === 0 ? (
                <div className="bg-gray-50 border border-dashed border-gray-200 rounded-[6px] p-5 text-center text-[12px] text-gray-500">
                  All caught up — no pending items waiting for review.
                </div>
              ) : (
                pendingApprovals.map((item) => (
                  <div
                    key={item.id}
                    className="bg-gray-50 border border-gray-200 rounded-[6px] p-[14px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-[10px]"
                  >
                    <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                      <div className="text-[13px] font-semibold leading-[18px] text-gray-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                        {item.type} &middot; Submitted by {item.submittedBy}
                      </div>
                    </div>
                    <div className="flex items-center gap-[6px] shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void dispatch(
                            reviewApprovalAsync({
                              approvalId: item.id,
                              approvalKind: item.approvalKind,
                              typeLabel: item.type,
                              title: item.title,
                              decision: "approve",
                            })
                          )
                        }
                        className="h-[30px] px-3 rounded-[6px] bg-green-600 hover:bg-green-700 text-white text-[12px] font-semibold leading-4 cursor-pointer transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatch(
                            reviewApprovalAsync({
                              approvalId: item.id,
                              approvalKind: item.approvalKind,
                              typeLabel: item.type,
                              title: item.title,
                              decision: "reject",
                            })
                          )
                        }
                        className="h-[30px] px-3 rounded-[6px] bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold leading-4 cursor-pointer transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="bg-white border border-gray-200 rounded-[8px] p-[22px] flex flex-col gap-[14px]">
            <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">
              Post Campus Notice
            </h2>

            <form onSubmit={handleNoticeSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-[6px]">
                <label htmlFor="notice-title-input" className="text-[12px] font-semibold leading-4 text-gray-900">
                  Notice Title
                </label>
                <input
                  ref={titleInputRef}
                  id="notice-title-input"
                  type="text"
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Annual Alumni Meet Registration"
                  required
                  className="w-full h-[38px] bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
                />
              </div>

              <div className="flex flex-col gap-[6px]">
                <label htmlFor="notice-message-input" className="text-[12px] font-semibold leading-4 text-gray-900">
                  Message
                </label>
                <textarea
                  id="notice-message-input"
                  value={noticeMessage}
                  onChange={(e) => setNoticeMessage(e.target.value)}
                  placeholder="All students and alumni are invited on Dec 20 at 10:00 AM."
                  required
                  className="w-full h-[84px] bg-gray-50 border border-gray-200 rounded-[6px] p-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none resize-y transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
                />
              </div>

              <button
                type="submit"
                className="w-full h-[38px] px-4 rounded-[6px] bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold leading-4 cursor-pointer transition-colors"
              >
                Publish Notice
              </button>
            </form>

            {notices.length > 0 && (
              <div className="flex flex-col gap-3">
                <span className="text-[12px] text-gray-500">Published Notices</span>
                <div className="flex flex-col gap-3">
                  {notices.slice(0, 3).map((notice) => (
                    <div
                      key={notice.id}
                      className="bg-gray-50 border border-gray-200 rounded-[6px] p-[10px] flex flex-col gap-[2px]"
                    >
                      <div className="text-[12px] font-semibold leading-4 text-gray-900 truncate">
                        {notice.title} &middot; {notice.createdAt}
                      </div>
                      <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                        {notice.message}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}
